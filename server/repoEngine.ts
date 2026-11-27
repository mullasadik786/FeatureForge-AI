import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { FileNodeInfo, GitCommitSummary, RepositoryAnalysis } from '../src/types.ts';
import { runSafeCommand, safeExtractZip, safeResolve, validateGitHubUrl } from './security.ts';
import { WORKSPACE_ROOT } from './store.ts';

const SKIP_DIRS = new Set([
  '.git',
  'node_modules',
  '__pycache__',
  '.venv',
  'venv',
  'dist',
  'build',
  '.pytest_cache',
  '.mypy_cache',
  '.ruff_cache',
  'target',
]);

const EXTENSION_LANGUAGE_MAP: Record<string, string> = {
  '.py': 'Python',
  '.ts': 'TypeScript',
  '.tsx': 'TypeScript',
  '.js': 'JavaScript',
  '.jsx': 'JavaScript',
  '.mjs': 'JavaScript',
  '.cjs': 'JavaScript',
  '.go': 'Go',
  '.rs': 'Rust',
  '.java': 'Java',
  '.rb': 'Ruby',
  '.sh': 'Shell',
  '.md': 'Markdown',
  '.json': 'JSON',
  '.toml': 'TOML',
  '.yaml': 'YAML',
  '.yml': 'YAML',
  '.sql': 'SQL',
};

export function getBaselineDir(repoId: string): string {
  return safeResolve(WORKSPACE_ROOT, path.join('repos', repoId, 'baseline'));
}

function walkFiles(baseDir: string): FileNodeInfo[] {
  const results: FileNodeInfo[] = [];

  function walk(currentDir: string): void {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      if (SKIP_DIRS.has(entry.name)) continue;
      const fullPath = path.join(currentDir, entry.name);
      const relPath = path.relative(baseDir, fullPath).replace(/\\/g, '/');

      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        const stat = fs.statSync(fullPath);
        const ext = path.extname(entry.name).toLowerCase();
        const language = EXTENSION_LANGUAGE_MAP[ext] ?? (entry.name === 'Dockerfile' ? 'Docker' : 'Other');
        const isTest =
          entry.name !== '__init__.py' &&
          (relPath.startsWith('tests/') ||
            relPath.startsWith('test/') ||
            entry.name.startsWith('test_') ||
            entry.name.endsWith('_test.py') ||
            entry.name.endsWith('.test.ts') ||
            entry.name.endsWith('.test.js') ||
            entry.name.endsWith('.test.mjs') ||
            entry.name.endsWith('.spec.ts') ||
            entry.name.endsWith('.spec.js'));

        results.push({
          path: relPath,
          size: stat.size,
          language,
          isTest,
        });
      }
    }
  }

  walk(baseDir);
  return results.sort((a, b) => a.path.localeCompare(b.path));
}

function countLinesOfCode(baseDir: string, files: FileNodeInfo[]): number {
  let total = 0;
  for (const f of files) {
    if (f.size > 512 * 1024) continue;
    try {
      const content = fs.readFileSync(safeResolve(baseDir, f.path), 'utf-8');
      total += content.split('\n').length;
    } catch {
      // ignore binary files
    }
  }
  return total;
}

function detectStackAndDependencies(baseDir: string, files: FileNodeInfo[]) {
  const frameworks: string[] = [];
  const packageManagers: string[] = [];
  const dependencies: Array<{ name: string; version: string; source: string }> = [];
  let testRunner = 'Unittest';
  let existingTestCommand = 'python3 -m unittest discover -s tests -v';

  const fileSet = new Set(files.map((f) => f.path));

  if (fileSet.has('pyproject.toml')) {
    packageManagers.push('pip / pyproject');
    const raw = fs.readFileSync(safeResolve(baseDir, 'pyproject.toml'), 'utf-8');
    if (raw.includes('fastapi')) frameworks.push('FastAPI');
    if (raw.includes('flask')) frameworks.push('Flask');
    if (raw.includes('django')) frameworks.push('Django');
    if (raw.includes('pytest')) {
      testRunner = 'pytest';
      existingTestCommand = 'python3 -m pytest -v';
    }
    const depsMatch = raw.match(/dependencies\s*=\s*\[([\s\S]*?)\]/);
    if (depsMatch) {
      const items = depsMatch[1].match(/"([^"]+)"|'([^']+)'/g) ?? [];
      for (const item of items) {
        const clean = item.replace(/['"]/g, '');
        const [name, version = '*'] = clean.split(/[>=<~]+/);
        if (name.trim()) {
          dependencies.push({ name: name.trim(), version: version.trim() || '*', source: 'pyproject.toml' });
        }
      }
    }
  }

  if (fileSet.has('requirements.txt')) {
    if (!packageManagers.includes('pip / pyproject')) packageManagers.push('pip');
    const lines = fs.readFileSync(safeResolve(baseDir, 'requirements.txt'), 'utf-8').split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const [name, version = '*'] = trimmed.split(/[=<>~]+/);
      if (name.trim()) {
        dependencies.push({ name: name.trim(), version: version.trim() || '*', source: 'requirements.txt' });
      }
      if (/fastapi/i.test(trimmed)) frameworks.push('FastAPI');
      if (/pytest/i.test(trimmed)) {
        testRunner = 'pytest';
        existingTestCommand = 'python3 -m pytest -v';
      }
    }
  }

  if (fileSet.has('package.json')) {
    packageManagers.push('npm');
    try {
      const pkg = JSON.parse(fs.readFileSync(safeResolve(baseDir, 'package.json'), 'utf-8')) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
        scripts?: Record<string, string>;
      };
      for (const [name, version] of Object.entries(pkg.dependencies ?? {})) {
        dependencies.push({ name, version, source: 'package.json' });
      }
      for (const [name, version] of Object.entries(pkg.devDependencies ?? {})) {
        dependencies.push({ name, version, source: 'package.json (dev)' });
      }
      if (pkg.dependencies?.express) frameworks.push('Express');
      if (pkg.dependencies?.react) frameworks.push('React');
      if (pkg.dependencies?.next) frameworks.push('Next.js');
      if (pkg.devDependencies?.vitest || pkg.dependencies?.vitest) {
        testRunner = 'Vitest';
        existingTestCommand = 'npx vitest run';
      } else if (pkg.devDependencies?.jest || pkg.dependencies?.jest) {
        testRunner = 'Jest';
        existingTestCommand = 'npx jest';
      } else if (pkg.scripts?.test && !pkg.scripts.test.includes('no test specified')) {
        testRunner = 'Node Test Runner';
        existingTestCommand = 'npm test';
      } else {
        testRunner = 'Node Test Runner';
        existingTestCommand = 'node --test';
      }
    } catch {
      // ignore invalid package.json
    }
  }

  // Fallback inference from file languages
  const hasPython = files.some((f) => f.language === 'Python');
  const hasTsOrJs = files.some((f) => f.language === 'TypeScript' || f.language === 'JavaScript');
  if (hasPython && !hasTsOrJs) {
    if (packageManagers.length === 0) packageManagers.push('Python Standard Library');
    if (frameworks.length === 0) frameworks.push('Python Package');
  } else if (hasTsOrJs && !hasPython) {
    if (frameworks.length === 0) frameworks.push('Node.js');
  }

  if (fileSet.has('Dockerfile')) {
    frameworks.push('Docker');
  }

  return {
    frameworks: Array.from(new Set(frameworks)),
    packageManagers: Array.from(new Set(packageManagers)),
    dependencies,
    testRunner,
    existingTestCommand,
  };
}

async function ensureGitInitialized(repoDir: string, commitLabel: string): Promise<{ sha: string; branch: string; commits: GitCommitSummary[] }> {
  const gitDir = path.join(repoDir, '.git');
  if (!fs.existsSync(gitDir)) {
    await runSafeCommand('git', ['init', '-b', 'main'], { cwd: repoDir });
    await runSafeCommand('git', ['config', 'user.name', 'FeatureForge Snapshot'], { cwd: repoDir });
    await runSafeCommand('git', ['config', 'user.email', 'snapshot@featureforge.local'], { cwd: repoDir });
    await runSafeCommand('git', ['add', '-A'], { cwd: repoDir });
    await runSafeCommand('git', ['commit', '-m', commitLabel], { cwd: repoDir });
  }

  const headRes = await runSafeCommand('git', ['rev-parse', 'HEAD'], { cwd: repoDir });
  const branchRes = await runSafeCommand('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: repoDir });
  const logRes = await runSafeCommand(
    'git',
    ['log', '-n', '10', '--format=%H|%h|%an|%ai|%s'],
    { cwd: repoDir }
  );

  const commits: GitCommitSummary[] = logRes.stdout
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [sha = '', shortSha = '', author = '', date = '', ...msgParts] = line.split('|');
      return {
        sha,
        shortSha,
        author,
        date,
        message: msgParts.join('|'),
      };
    });

  return {
    sha: headRes.stdout.trim() || 'uncommitted-snapshot',
    branch: branchRes.stdout.trim() || 'main',
    commits,
  };
}

export async function ingestGitHubRepository(rawUrl: string): Promise<{ repoId: string; baselineDir: string; name: string; sourceUrl: string }> {
  const check = validateGitHubUrl(rawUrl);
  if (!check.valid) {
    throw new Error(check.error);
  }

  const repoId = `repo-${crypto.randomBytes(5).toString('hex')}`;
  const baselineDir = getBaselineDir(repoId);
  fs.mkdirSync(path.dirname(baselineDir), { recursive: true });

  const cloneRes = await runSafeCommand(
    'git',
    ['clone', '--depth', '20', '--', check.normalizedUrl, baselineDir],
    { cwd: WORKSPACE_ROOT, timeoutMs: 45_000 }
  );

  if (cloneRes.exitCode !== 0) {
    fs.rmSync(path.dirname(baselineDir), { recursive: true, force: true });
    throw new Error(`Git clone failed: ${cloneRes.stderr || 'Unable to clone public repository.'}`);
  }

  return {
    repoId,
    baselineDir,
    name: `${check.owner}/${check.repo}`,
    sourceUrl: `https://github.com/${check.owner}/${check.repo}`,
  };
}

export async function ingestZipRepository(zipBuffer: Buffer, originalFilename: string): Promise<{ repoId: string; baselineDir: string; name: string; sourceUrl: string }> {
  const repoId = `repo-${crypto.randomBytes(5).toString('hex')}`;
  const baselineDir = getBaselineDir(repoId);
  const cleanName = path.basename(originalFilename, path.extname(originalFilename)).replace(/[^A-Za-z0-9._-]/g, '-') || 'uploaded-repo';

  try {
    safeExtractZip(zipBuffer, baselineDir);
  } catch (err) {
    fs.rmSync(path.dirname(baselineDir), { recursive: true, force: true });
    throw err;
  }

  return {
    repoId,
    baselineDir,
    name: cleanName,
    sourceUrl: `zip://${cleanName}.zip`,
  };
}

export async function ingestSampleRepository(): Promise<{ repoId: string; baselineDir: string; name: string; sourceUrl: string }> {
  const sampleSrc = path.resolve(process.cwd(), 'sample-repos', 'ledger-kit');
  if (!fs.existsSync(sampleSrc)) {
    throw new Error('Bundled sample repository ledger-kit was not found.');
  }

  const repoId = `repo-sample-ledgerkit`;
  const baselineDir = getBaselineDir(repoId);
  fs.rmSync(path.dirname(baselineDir), { recursive: true, force: true });
  fs.mkdirSync(baselineDir, { recursive: true });
  fs.cpSync(sampleSrc, baselineDir, { recursive: true });

  // Create two deterministic initial commits so git history is authentic
  await runSafeCommand('git', ['init', '-b', 'main'], { cwd: baselineDir });
  await runSafeCommand('git', ['config', 'user.name', 'Shaik Mullasadik'], { cwd: baselineDir });
  await runSafeCommand('git', ['config', 'user.email', 'mullasadik1947@gmail.com'], { cwd: baselineDir });
  await runSafeCommand('git', ['add', 'pyproject.toml', 'README.md', 'ledger_kit/core.py', 'ledger_kit/__init__.py'], { cwd: baselineDir });
  await runSafeCommand('git', ['commit', '-m', 'feat(core): initialize double-entry Ledger and Posting primitives'], { cwd: baselineDir });
  await runSafeCommand('git', ['add', '-A'], { cwd: baselineDir });
  await runSafeCommand('git', ['commit', '-m', 'feat(invoice): add invoice reconciliation helpers and unit tests'], { cwd: baselineDir });

  return {
    repoId,
    baselineDir,
    name: 'bharat-innovation/ledger-kit',
    sourceUrl: 'local://sample-repos/ledger-kit',
  };
}

export async function analyzeBaselineRepository(params: {
  repoId: string;
  baselineDir: string;
  name: string;
  sourceType: 'github' | 'zip' | 'sample';
  sourceUrl: string;
  architectureSummary?: string;
  featureOpportunities?: string[];
}): Promise<RepositoryAnalysis> {
  const gitInfo = await ensureGitInitialized(params.baselineDir, `chore: baseline snapshot of ${params.name}`);
  const files = walkFiles(params.baselineDir);
  const totalLinesOfCode = countLinesOfCode(params.baselineDir, files);
  const stack = detectStackAndDependencies(params.baselineDir, files);

  const langBytes = new Map<string, { files: number; bytes: number }>();
  let totalCodeBytes = 0;
  for (const f of files) {
    const entry = langBytes.get(f.language) ?? { files: 0, bytes: 0 };
    entry.files += 1;
    entry.bytes += f.size;
    langBytes.set(f.language, entry);
    totalCodeBytes += f.size;
  }

  const languages = Array.from(langBytes.entries())
    .map(([name, stats]) => ({
      name,
      files: stats.files,
      bytes: stats.bytes,
      percentage: totalCodeBytes > 0 ? Math.round((stats.bytes / totalCodeBytes) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.bytes - a.bytes);

  const existingTestFiles = files.filter((f) => f.isTest).map((f) => f.path);

  return {
    id: params.repoId,
    name: params.name,
    sourceType: params.sourceType,
    sourceUrl: params.sourceUrl,
    branch: gitInfo.branch,
    startingCommitSha: gitInfo.sha,
    commitHistory: gitInfo.commits,
    languages,
    frameworks: stack.frameworks,
    packageManagers: stack.packageManagers,
    dependencies: stack.dependencies,
    testRunner: stack.testRunner,
    existingTestCommand: stack.existingTestCommand,
    existingTestFiles,
    totalFiles: files.length,
    totalLinesOfCode,
    directoryTree: files,
    architectureSummary: params.architectureSummary ?? 'Analyzed repository structure and test harness.',
    featureOpportunities: params.featureOpportunities ?? [],
    analyzedAt: new Date().toISOString(),
  };
}

export function buildRepositoryContextSnippet(baselineDir: string, analysis: RepositoryAnalysis): string {
  const priorityFiles = analysis.directoryTree
    .filter((f) => f.size < 25_000 && !f.path.endsWith('.lock') && f.language !== 'Other')
    .slice(0, 18);

  const fileContents = priorityFiles
    .map((f) => {
      try {
        const text = fs.readFileSync(safeResolve(baselineDir, f.path), 'utf-8');
        const truncated = text.length > 4000 ? text.slice(0, 4000) + '\n# ... [truncated]' : text;
        return `--- FILE: ${f.path} ---\n${truncated}`;
      } catch {
        return '';
      }
    })
    .filter(Boolean)
    .join('\n\n');

  return [
    `Repository: ${analysis.name}`,
    `Branch: ${analysis.branch} | Commit: ${analysis.startingCommitSha}`,
    `Languages: ${analysis.languages.map((l) => `${l.name} (${l.percentage}%)`).join(', ')}`,
    `Frameworks: ${analysis.frameworks.join(', ') || 'Standard Library'}`,
    `Test Runner: ${analysis.testRunner} (${analysis.existingTestCommand})`,
    `Existing Tests: ${analysis.existingTestFiles.join(', ') || 'None detected'}`,
    `File Tree:\n${analysis.directoryTree.map((f) => `- ${f.path} (${f.size}B)`).join('\n')}`,
    `\nSource Context:\n${fileContents}`,
  ].join('\n');
}
