import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import AdmZip from 'adm-zip';
import type {
  FeatureTask,
  PlatformSettings,
  RepositoryAnalysis,
  TestSuiteMetrics,
  ValidationReport,
  ValidationStageResult,
} from '../src/types.ts';
import { getBaselineDir } from './repoEngine.ts';
import { runSafeCommand, safeResolve } from './security.ts';
import { WORKSPACE_ROOT } from './store.ts';

function parseUnittestOutput(combined: string): { total: number; passed: number; failed: number; skipped: number } {
  const ranMatch = combined.match(/Ran\s+(\d+)\s+tests?\s+in/i);
  const total = ranMatch ? Number.parseInt(ranMatch[1], 10) : 0;

  let failed = 0;
  let skipped = 0;

  const failMatch = combined.match(/failures=(\d+)/i);
  const errMatch = combined.match(/errors=(\d+)/i);
  const skipMatch = combined.match(/skipped=(\d+)/i);

  if (failMatch) failed += Number.parseInt(failMatch[1], 10);
  if (errMatch) failed += Number.parseInt(errMatch[1], 10);
  if (skipMatch) skipped += Number.parseInt(skipMatch[1], 10);

  if (total > 0 && failed === 0 && /\bOK\b/.test(combined)) {
    return { total, passed: Math.max(0, total - skipped), failed: 0, skipped };
  }

  const passed = Math.max(0, total - failed - skipped);
  return { total, passed, failed, skipped };
}

function parseNodeTestOutput(combined: string, exitCode: number): { total: number; passed: number; failed: number; skipped: number } {
  const testsMatch = combined.match(/tests\s+(\d+)/i);
  const passMatch = combined.match(/pass\s+(\d+)/i);
  const failMatch = combined.match(/fail\s+(\d+)/i);
  const skipMatch = combined.match(/skipped\s+(\d+)/i);

  if (testsMatch) {
    const total = Number.parseInt(testsMatch[1], 10);
    const passed = passMatch ? Number.parseInt(passMatch[1], 10) : 0;
    const failed = failMatch ? Number.parseInt(failMatch[1], 10) : 0;
    const skipped = skipMatch ? Number.parseInt(skipMatch[1], 10) : 0;
    return { total, passed, failed, skipped };
  }

  return {
    total: 1,
    passed: exitCode === 0 ? 1 : 0,
    failed: exitCode === 0 ? 0 : 1,
    skipped: 0,
  };
}

async function executeTestFiles(params: {
  sandboxDir: string;
  analysis: RepositoryAnalysis;
  testPaths: string[];
  timeoutMs: number;
  withCoverage?: boolean;
}): Promise<TestSuiteMetrics> {
  const isPython = params.analysis.languages.some((l) => l.name === 'Python');

  if (isPython) {
    const pythonArgs = ['-m', 'unittest', ...params.testPaths, '-v'];
    const res = await runSafeCommand('python3', pythonArgs, {
      cwd: params.sandboxDir,
      timeoutMs: params.timeoutMs,
      extraEnv: { PYTHONPATH: params.sandboxDir },
    });
    const combined = [res.stdout, res.stderr].filter(Boolean).join('\n').trim();
    const counts = parseUnittestOutput(combined);

    let coveragePercent: number | null = null;
    if (params.withCoverage && res.exitCode === 0 && params.testPaths.length > 0) {
      // Lightweight real Python line execution ratio via trace module
      const covScript = `
import trace, unittest, sys, os
tracer = trace.Trace(count=1, trace=0, ignoredirs=[sys.prefix, sys.exec_prefix])
suite = unittest.TestLoader().loadTestsFromNames([p.replace('/', '.').removesuffix('.py') for p in ${JSON.stringify(params.testPaths)}])
res = tracer.runfunc(unittest.TextTestRunner(verbosity=0).run, suite)
counts = tracer.results().counts
executed_by_file = {}
for (fname, lineno), cnt in counts.items():
    norm = os.path.abspath(fname)
    if norm.startswith(os.path.abspath('.')) and '/tests/' not in norm and cnt > 0:
        executed_by_file.setdefault(norm, set()).add(lineno)
total_exec = sum(len(v) for v in executed_by_file.values())
total_lines = 0
for fpath in executed_by_file:
    with open(fpath, 'r', encoding='utf-8', errors='ignore') as fh:
        lines = [l.strip() for l in fh if l.strip() and not l.strip().startswith('#')]
        total_lines += len(lines)
pct = round((total_exec / total_lines) * 100, 1) if total_lines > 0 else None
print('FF_COVERAGE=' + (str(min(100.0, pct)) if pct is not None else 'NONE'))
`;
      const covRes = await runSafeCommand('python3', ['-c', covScript], {
        cwd: params.sandboxDir,
        timeoutMs: params.timeoutMs,
        extraEnv: { PYTHONPATH: params.sandboxDir },
      });
      const covMatch = covRes.stdout.match(/FF_COVERAGE=([0-9.]+)/);
      if (covMatch) {
        coveragePercent = Number.parseFloat(covMatch[1]);
      }
    }

    return {
      total: counts.total,
      passed: counts.passed,
      failed: res.exitCode !== 0 && counts.failed === 0 ? Math.max(1, counts.total) : counts.failed,
      skipped: counts.skipped,
      durationMs: res.durationMs,
      coveragePercent,
      command: `python3 ${pythonArgs.join(' ')}`,
      output: combined || '(no output)',
    };
  }

  // Node.js / JavaScript / TypeScript execution
  const nodeArgs = ['--test', ...params.testPaths];
  const res = await runSafeCommand('node', nodeArgs, {
    cwd: params.sandboxDir,
    timeoutMs: params.timeoutMs,
  });
  const combined = [res.stdout, res.stderr].filter(Boolean).join('\n').trim();
  const counts = parseNodeTestOutput(combined, res.exitCode);

  return {
    total: counts.total,
    passed: counts.passed,
    failed: counts.failed,
    skipped: counts.skipped,
    durationMs: res.durationMs,
    coveragePercent: null,
    command: `node ${nodeArgs.join(' ')}`,
    output: combined || '(no output)',
  };
}

function validateHarborFiles(task: FeatureTask): { valid: boolean; checkedFiles: string[]; errors: string[] } {
  const checkedFiles = [
    'task.toml',
    'instruction.md',
    'environment/Dockerfile',
    'tests/test.sh',
    'solution/solve.sh',
  ];
  const errors: string[] = [];

  if (!task.harborFiles) {
    return { valid: false, checkedFiles, errors: ['Harbor task files have not been generated yet.'] };
  }

  const h = task.harborFiles;
  if (!h.taskToml.includes('[metadata]') || !h.taskToml.includes('[verifier]') || !h.taskToml.includes('[environment]')) {
    errors.push('task.toml missing required Harbor sections ([metadata], [verifier], [environment]).');
  }
  if (!h.taskToml.includes(task.startingCommitSha)) {
    errors.push('task.toml does not pin the starting_commit_sha.');
  }
  if (!h.instructionMd.trim() || h.instructionMd.length < 40) {
    errors.push('instruction.md is empty or incomplete.');
  }
  if (!h.dockerfile.includes('FROM ') || !h.dockerfile.includes('WORKDIR /app')) {
    errors.push('environment/Dockerfile missing FROM or WORKDIR /app.');
  }
  if (!h.testSh.includes('/logs/verifier/reward.txt')) {
    errors.push('tests/test.sh must write Harbor verifier reward to /logs/verifier/reward.txt.');
  }
  if (!h.solveSh.includes('#!/bin/bash')) {
    errors.push('solution/solve.sh must start with #!/bin/bash.');
  }

  return {
    valid: errors.length === 0,
    checkedFiles,
    errors,
  };
}

export async function runTaskValidationPipeline(params: {
  analysis: RepositoryAnalysis;
  task: FeatureTask;
  settings: PlatformSettings;
}): Promise<ValidationReport> {
  const { analysis, task, settings } = params;
  const runId = `run-${crypto.randomBytes(4).toString('hex')}`;
  const startTotal = Date.now();
  const timeoutMs = settings.executionTimeoutSec * 1000;
  const baselineDir = getBaselineDir(analysis.id);

  if (!fs.existsSync(baselineDir)) {
    throw new Error(`Baseline workspace missing for repository ${analysis.name}. Re-connect the repository.`);
  }
  if (!task.referenceChanges || task.referenceChanges.length === 0) {
    throw new Error('Reference implementation has not been generated for this task.');
  }
  if (!task.featureTests || task.featureTests.length === 0) {
    throw new Error('Automated feature tests have not been generated for this task.');
  }

  const sandboxBase = safeResolve(WORKSPACE_ROOT, path.join('sandboxes', runId));
  const baselineNegDir = path.join(sandboxBase, 'baseline-negative');
  const refSandboxDir = path.join(sandboxBase, 'reference-impl');

  const stages: ValidationStageResult[] = [];

  try {
    // Stage 1: Verify Starting Repository Version
    const s1Start = Date.now();
    const headRes = await runSafeCommand('git', ['rev-parse', 'HEAD'], { cwd: baselineDir });
    const verifiedCommitSha = headRes.stdout.trim();
    const commitMatches = verifiedCommitSha === task.startingCommitSha;
    stages.push({
      stage: 1,
      name: 'Verify Starting Repository Commit',
      status: commitMatches ? 'passed' : 'failed',
      durationMs: Date.now() - s1Start,
      details: commitMatches
        ? `Verified HEAD ${verifiedCommitSha}`
        : `Commit mismatch: expected ${task.startingCommitSha}, got ${verifiedCommitSha}`,
    });

    // Stage 2: Baseline Negative Check (Feature tests MUST fail without reference implementation)
    const s2Start = Date.now();
    fs.mkdirSync(baselineNegDir, { recursive: true });
    fs.cpSync(baselineDir, baselineNegDir, { recursive: true });
    for (const ft of task.featureTests) {
      const target = safeResolve(baselineNegDir, ft.path);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, ft.content, 'utf-8');
    }

    const featureTestPaths = task.featureTests.map((t) => t.path);
    const negMetrics = await executeTestFiles({
      sandboxDir: baselineNegDir,
      analysis,
      testPaths: featureTestPaths,
      timeoutMs,
    });
    const failedAsExpected = negMetrics.failed > 0 || negMetrics.passed === 0;
    stages.push({
      stage: 2,
      name: 'Negative Baseline Check (Feature Missing)',
      status: !settings.enforceBaselineFailureCheck ? 'skipped' : failedAsExpected ? 'passed' : 'failed',
      durationMs: Date.now() - s2Start,
      details: failedAsExpected
        ? `Confirmed feature tests fail on baseline (${negMetrics.failed} failing / ${negMetrics.total} total)`
        : 'Feature tests unexpectedly passed on unmodified baseline!',
    });

    // Stage 3: Copy Clean Sandbox & Apply Reference Implementation
    const s3Start = Date.now();
    fs.mkdirSync(refSandboxDir, { recursive: true });
    fs.cpSync(baselineDir, refSandboxDir, { recursive: true });
    for (const change of task.referenceChanges) {
      const outPath = safeResolve(refSandboxDir, change.path);
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, change.content, 'utf-8');
    }
    stages.push({
      stage: 3,
      name: 'Apply Reference Implementation in Sandbox',
      status: 'passed',
      durationMs: Date.now() - s3Start,
      details: `Applied ${task.referenceChanges.length} file change(s) into isolated sandbox.`,
    });

    // Stage 4: Environment & Dependency Check
    const s4Start = Date.now();
    const isPython = analysis.languages.some((l) => l.name === 'Python');
    const runtimeCheck = isPython
      ? await runSafeCommand('python3', ['--version'], { cwd: refSandboxDir })
      : await runSafeCommand('node', ['--version'], { cwd: refSandboxDir });
    stages.push({
      stage: 4,
      name: 'Verify Isolated Runtime & Dependencies',
      status: runtimeCheck.exitCode === 0 ? 'passed' : 'failed',
      durationMs: Date.now() - s4Start,
      details: `Runtime verified: ${runtimeCheck.stdout.trim() || runtimeCheck.stderr.trim()}`,
    });

    // Stage 5: Execute Feature Tests against Reference Implementation
    for (const ft of task.featureTests) {
      const target = safeResolve(refSandboxDir, ft.path);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, ft.content, 'utf-8');
    }
    const featureTestMetrics = await executeTestFiles({
      sandboxDir: refSandboxDir,
      analysis,
      testPaths: featureTestPaths,
      timeoutMs,
      withCoverage: true,
    });
    const featurePassed = featureTestMetrics.total > 0 && featureTestMetrics.failed === 0;
    stages.push({
      stage: 5,
      name: 'Execute Automated Feature Tests',
      status: featurePassed ? 'passed' : 'failed',
      durationMs: featureTestMetrics.durationMs,
      details: `${featureTestMetrics.passed}/${featureTestMetrics.total} passed, ${featureTestMetrics.failed} failed (${featureTestMetrics.durationMs}ms)`,
    });

    // Stage 6: Execute Regression Tests (Existing Repo Tests + Generated Regression Tests)
    const generatedRegPaths: string[] = [];
    for (const rt of task.regressionTests ?? []) {
      const target = safeResolve(refSandboxDir, rt.path);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, rt.content, 'utf-8');
      generatedRegPaths.push(rt.path);
    }
    const allRegressionPaths = Array.from(new Set([...analysis.existingTestFiles, ...generatedRegPaths]));
    let regressionTestMetrics: TestSuiteMetrics;
    if (allRegressionPaths.length > 0) {
      regressionTestMetrics = await executeTestFiles({
        sandboxDir: refSandboxDir,
        analysis,
        testPaths: allRegressionPaths,
        timeoutMs,
        withCoverage: true,
      });
    } else {
      regressionTestMetrics = {
        total: 0,
        passed: 0,
        failed: 0,
        skipped: 0,
        durationMs: 0,
        coveragePercent: null,
        command: '(no existing regression tests found)',
        output: 'No existing regression test files detected in baseline repository.',
      };
    }
    const regressionPassed = regressionTestMetrics.failed === 0;
    stages.push({
      stage: 6,
      name: 'Execute Regression Validation Suite',
      status: regressionPassed ? 'passed' : 'failed',
      durationMs: regressionTestMetrics.durationMs,
      details: `${regressionTestMetrics.passed}/${regressionTestMetrics.total} passed, ${regressionTestMetrics.failed} failed`,
    });

    // Stage 7: Harbor Package Integrity Validation
    const s7Start = Date.now();
    const harborIntegrity = validateHarborFiles(task);
    stages.push({
      stage: 7,
      name: 'Validate Harbor Task Interface Package',
      status: harborIntegrity.valid ? 'passed' : 'failed',
      durationMs: Date.now() - s7Start,
      details: harborIntegrity.valid
        ? `Validated ${harborIntegrity.checkedFiles.length} Harbor package artifacts`
        : harborIntegrity.errors.join(' '),
    });

    // Stage 8: Final Report Status
    const overallPassed =
      commitMatches &&
      (!settings.enforceBaselineFailureCheck || failedAsExpected) &&
      featurePassed &&
      regressionPassed &&
      harborIntegrity.valid;

    stages.push({
      stage: 8,
      name: 'Compile Validation Evidence Report',
      status: overallPassed ? 'passed' : 'failed',
      durationMs: 2,
      details: overallPassed ? 'All validation gates passed.' : 'One or more validation gates failed.',
    });

    return {
      runId,
      taskId: task.taskId,
      repoId: analysis.id,
      status: overallPassed ? 'passed' : 'failed',
      verifiedCommitSha,
      baselineNegativeCheck: {
        executed: true,
        failedAsExpected,
        output: negMetrics.output,
        durationMs: negMetrics.durationMs,
      },
      featureTestMetrics,
      regressionTestMetrics,
      harborIntegrity,
      stages,
      totalDurationMs: Date.now() - startTotal,
      executedAt: new Date().toISOString(),
    };
  } finally {
    fs.rmSync(sandboxBase, { recursive: true, force: true });
  }
}

export function buildHarborZipBuffer(task: FeatureTask, analysis: RepositoryAnalysis): Buffer {
  if (!task.harborFiles) {
    throw new Error('Harbor package files are not generated for this task.');
  }

  const zip = new AdmZip();
  const root = task.taskId;

  zip.addFile(`${root}/task.toml`, Buffer.from(task.harborFiles.taskToml, 'utf-8'));
  zip.addFile(`${root}/instruction.md`, Buffer.from(task.harborFiles.instructionMd, 'utf-8'));
  zip.addFile(`${root}/environment/Dockerfile`, Buffer.from(task.harborFiles.dockerfile, 'utf-8'));
  zip.addFile(`${root}/solution/solve.sh`, Buffer.from(task.harborFiles.solveSh, 'utf-8'), '', 0o755);
  zip.addFile(`${root}/tests/test.sh`, Buffer.from(task.harborFiles.testSh, 'utf-8'), '', 0o755);

  for (const ft of task.featureTests ?? []) {
    zip.addFile(`${root}/tests/${path.basename(ft.path)}`, Buffer.from(ft.content, 'utf-8'));
  }
  for (const rt of task.regressionTests ?? []) {
    zip.addFile(`${root}/tests/${path.basename(rt.path)}`, Buffer.from(rt.content, 'utf-8'));
  }
  for (const rc of task.referenceChanges ?? []) {
    zip.addFile(`${root}/reference_implementation/${rc.path}`, Buffer.from(rc.content, 'utf-8'));
  }

  if (task.validationReport) {
    zip.addFile(`${root}/validation_report.json`, Buffer.from(JSON.stringify(task.validationReport, null, 2), 'utf-8'));
  }

  const readme = `# Harbor Benchmark Task: ${task.title}

- **Task ID:** ${task.taskId}
- **Repository:** ${analysis.name}
- **Starting Commit SHA:** ${task.startingCommitSha}
- **Validation Status:** ${task.validationReport?.status ?? 'not_run'}

## Reproducing with Harbor

\`\`\`bash
harbor run --path ./${task.taskId} --agent oracle
\`\`\`
`;
  zip.addFile(`${root}/README.md`, Buffer.from(readme, 'utf-8'));

  return zip.toBuffer();
}
