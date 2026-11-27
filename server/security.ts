import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import AdmZip from 'adm-zip';

const execFileAsync = promisify(execFile);

const GITHUB_HTTPS_REGEX = /^https:\/\/github\.com\/([A-Za-z0-9_.-]{1,100})\/([A-Za-z0-9_.-]{1,100})(\.git)?\/?$/;

const MAX_ZIP_FILES = 1500;
const MAX_ZIP_UNCOMPRESSED_BYTES = 50 * 1024 * 1024; // 50 MB

export function validateGitHubUrl(rawUrl: string): { valid: true; normalizedUrl: string; owner: string; repo: string } | { valid: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: 'Repository URL is required.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Malformed URL.' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, error: 'Only HTTPS GitHub URLs are permitted.' };
  }
  if (parsed.hostname.toLowerCase() !== 'github.com') {
    return { valid: false, error: 'Only public github.com repositories are permitted.' };
  }
  if (parsed.username || parsed.password || parsed.port || parsed.search || parsed.hash) {
    return { valid: false, error: 'Credentials, custom ports, query parameters, and fragments are not permitted in repository URLs.' };
  }

  const match = GITHUB_HTTPS_REGEX.exec(trimmed);
  if (!match) {
    return { valid: false, error: 'URL must match https://github.com/<owner>/<repository>.' };
  }

  const owner = match[1];
  const repo = match[2].replace(/\.git$/, '');
  if (owner === '.' || owner === '..' || repo === '.' || repo === '..') {
    return { valid: false, error: 'Invalid owner or repository name.' };
  }

  return {
    valid: true,
    normalizedUrl: `https://github.com/${owner}/${repo}.git`,
    owner,
    repo,
  };
}

export function safeResolve(baseDir: string, targetPath: string): string {
  const normalizedBase = path.resolve(baseDir);
  if (path.isAbsolute(targetPath)) {
    throw new Error(`Absolute path not allowed: ${targetPath}`);
  }
  const cleanTarget = targetPath.replace(/\\/g, '/');
  if (cleanTarget.split('/').includes('..')) {
    throw new Error(`Path traversal segment detected: ${targetPath}`);
  }
  const resolved = path.resolve(normalizedBase, cleanTarget);
  if (resolved !== normalizedBase && !resolved.startsWith(normalizedBase + path.sep)) {
    throw new Error(`Resolved path escapes base directory: ${targetPath}`);
  }
  return resolved;
}

export function safeExtractZip(zipBuffer: Buffer, destDir: string): { extractedCount: number; totalBytes: number } {
  const zip = new AdmZip(zipBuffer);
  const entries = zip.getEntries();

  if (entries.length > MAX_ZIP_FILES) {
    throw new Error(`Archive exceeds maximum allowed file count (${MAX_ZIP_FILES}).`);
  }

  const normalizedDest = path.resolve(destDir);
  fs.mkdirSync(normalizedDest, { recursive: true });

  let totalBytes = 0;
  let extractedCount = 0;

  // Detect single top-level wrapper folder common in GitHub ZIP downloads
  const nonEmptyEntries = entries.filter((e) => !e.isDirectory && e.entryName && !e.entryName.startsWith('__MACOSX/'));
  for (const e of nonEmptyEntries) {
    const rawNormalized = e.entryName.replace(/\\/g, '/');
    if (rawNormalized.startsWith('/') || rawNormalized.split('/').includes('..')) {
      throw new Error(`Unsafe archive entry path: ${e.entryName}`);
    }
  }

  let commonPrefix = '';
  if (nonEmptyEntries.length > 0) {
    const firstParts = nonEmptyEntries[0].entryName.replace(/\\/g, '/').split('/');
    if (firstParts.length > 1 && firstParts[0] && firstParts[0] !== '.' && firstParts[0] !== '..') {
      const candidate = firstParts[0] + '/';
      if (nonEmptyEntries.every((e) => e.entryName.replace(/\\/g, '/').startsWith(candidate))) {
        commonPrefix = candidate;
      }
    }
  }

  for (const entry of entries) {
    if (entry.isDirectory) continue;
    if (entry.entryName.startsWith('__MACOSX/')) continue;

    // Reject symlinks via external file attributes (Unix mode S_IFLNK = 0120000)
    const unixMode = (entry.header.attr >>> 16) & 0o170000;
    if (unixMode === 0o120000) {
      throw new Error(`Symlink entries are prohibited in uploaded archives: ${entry.entryName}`);
    }

    let relativeName = entry.entryName.replace(/\\/g, '/');
    if (commonPrefix && relativeName.startsWith(commonPrefix)) {
      relativeName = relativeName.slice(commonPrefix.length);
    }
    if (!relativeName || relativeName.startsWith('/')) {
      throw new Error(`Unsafe archive entry path: ${entry.entryName}`);
    }

    const data = entry.getData();
    totalBytes += data.length;
    if (totalBytes > MAX_ZIP_UNCOMPRESSED_BYTES) {
      throw new Error(`Archive exceeds maximum uncompressed size limit (${MAX_ZIP_UNCOMPRESSED_BYTES / (1024 * 1024)} MB).`);
    }

    const outPath = safeResolve(normalizedDest, relativeName);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, data);
    extractedCount += 1;
  }

  return { extractedCount, totalBytes };
}

export function buildIsolatedEnv(extraEnv?: Record<string, string>): NodeJS.ProcessEnv {
  return {
    PATH: process.env.PATH ?? '/usr/local/bin:/usr/bin:/bin',
    HOME: process.env.HOME ?? '/tmp',
    LANG: 'C.UTF-8',
    LC_ALL: 'C.UTF-8',
    PYTHONDONTWRITEBYTECODE: '1',
    PYTHONUNBUFFERED: '1',
    GIT_TERMINAL_PROMPT: '0',
    ...extraEnv,
  };
}

export async function runSafeCommand(
  command: string,
  args: string[],
  options: {
    cwd: string;
    timeoutMs?: number;
    maxBufferBytes?: number;
    extraEnv?: Record<string, string>;
  }
): Promise<{ exitCode: number; stdout: string; stderr: string; durationMs: number }> {
  const start = Date.now();
  const timeoutMs = options.timeoutMs ?? 30_000;
  const maxBufferBytes = options.maxBufferBytes ?? 2 * 1024 * 1024;

  try {
    const { stdout, stderr } = await execFileAsync(command, args, {
      cwd: options.cwd,
      env: buildIsolatedEnv(options.extraEnv),
      timeout: timeoutMs,
      maxBuffer: maxBufferBytes,
      shell: false,
    });
    return {
      exitCode: 0,
      stdout: redactSecrets(stdout ?? ''),
      stderr: redactSecrets(stderr ?? ''),
      durationMs: Date.now() - start,
    };
  } catch (err: unknown) {
    const e = err as { code?: number | string; stdout?: string; stderr?: string; message?: string; killed?: boolean };
    const exitCode = typeof e.code === 'number' ? e.code : 1;
    const timeoutNote = e.killed ? `\n[Execution terminated after ${timeoutMs}ms timeout]` : '';
    return {
      exitCode,
      stdout: redactSecrets(e.stdout ?? ''),
      stderr: redactSecrets((e.stderr ?? e.message ?? 'Command failed') + timeoutNote),
      durationMs: Date.now() - start,
    };
  }
}

export function redactSecrets(input: string): string {
  return input
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_API_KEY]')
    .replace(/ghp_[0-9A-Za-z]{20,}/g, '[REDACTED_TOKEN]')
    .replace(/github_pat_[0-9A-Za-z_]{20,}/g, '[REDACTED_TOKEN]')
    .replace(/sk-[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]');
}

export function sanitizeIdentifier(id: string): string {
  if (!/^[A-Za-z0-9_-]{3,80}$/.test(id)) {
    throw new Error('Invalid identifier format.');
  }
  return id;
}
