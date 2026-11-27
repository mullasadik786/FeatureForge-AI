import fs from 'node:fs';
import path from 'node:path';
import type { FeatureTask, PlatformSettings, RepositoryAnalysis } from '../src/types.ts';

export const WORKSPACE_ROOT = path.resolve(process.cwd(), '.featureforge-workspaces');
const STATE_FILE = path.join(WORKSPACE_ROOT, 'state.json');

export interface PersistedState {
  repositories: RepositoryAnalysis[];
  tasks: FeatureTask[];
  activeRepoId: string | null;
  activeTaskId: string | null;
  settings: PlatformSettings;
}

const DEFAULT_SETTINGS: PlatformSettings = {
  taskCountPerRun: 3,
  executionTimeoutSec: 30,
  enforceBaselineFailureCheck: true,
  defaultComplexity: 'Balanced',
  harborMemoryMb: 2048,
  harborCpus: 2,
  authorName: 'Shaik Mullasadik',
  authorEmail: 'mullasadik1947@gmail.com',
};

function ensureWorkspaceRoot(): void {
  if (!fs.existsSync(WORKSPACE_ROOT)) {
    fs.mkdirSync(WORKSPACE_ROOT, { recursive: true });
  }
}

export function loadState(): PersistedState {
  ensureWorkspaceRoot();
  if (!fs.existsSync(STATE_FILE)) {
    return {
      repositories: [],
      tasks: [],
      activeRepoId: null,
      activeTaskId: null,
      settings: { ...DEFAULT_SETTINGS },
    };
  }
  try {
    const raw = fs.readFileSync(STATE_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return {
      repositories: Array.isArray(parsed.repositories) ? parsed.repositories : [],
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      activeRepoId: parsed.activeRepoId ?? null,
      activeTaskId: parsed.activeTaskId ?? null,
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
    };
  } catch {
    return {
      repositories: [],
      tasks: [],
      activeRepoId: null,
      activeTaskId: null,
      settings: { ...DEFAULT_SETTINGS },
    };
  }
}

export function saveState(state: PersistedState): void {
  ensureWorkspaceRoot();
  const tmpFile = `${STATE_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf-8');
  fs.renameSync(tmpFile, STATE_FILE);
}
