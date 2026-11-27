import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import type { Request, Response } from 'express';
import {
  buildHarborTaskFiles,
  enrichAnalysisWithGemini,
  generateFeatureTasks,
  generateImplementationAndTests,
} from './server/geminiService.ts';
import {
  analyzeBaselineRepository,
  buildRepositoryContextSnippet,
  getBaselineDir,
  ingestGitHubRepository,
  ingestSampleRepository,
  ingestZipRepository,
} from './server/repoEngine.ts';
import { safeResolve, sanitizeIdentifier } from './server/security.ts';
import { loadState, saveState, WORKSPACE_ROOT } from './server/store.ts';
import { buildHarborZipBuffer, runTaskValidationPipeline } from './server/validationEngine.ts';
import type { PlatformSettings } from './src/types.ts';

const PORT = 3000;
const app = express();

app.use(express.json({ limit: '2mb' }));

// Security headers suitable for iframe preview & API protection
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024, // 25 MB archive limit
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!file.originalname.toLowerCase().endsWith('.zip')) {
      cb(new Error('Only .zip repository archives are accepted.'));
      return;
    }
    cb(null, true);
  },
});

function hasConfiguredGeminiKey(): boolean {
  const k = process.env.GEMINI_API_KEY;
  return Boolean(k && k !== 'MY_GEMINI_API_KEY' && k.trim().length > 10);
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', hasGeminiKey: hasConfiguredGeminiKey() });
});

app.get('/api/state', (_req: Request, res: Response) => {
  const state = loadState();
  res.json({
    ...state,
    hasGeminiKey: hasConfiguredGeminiKey(),
  });
});

app.post('/api/repos/sample', async (_req: Request, res: Response) => {
  try {
    const ingested = await ingestSampleRepository();
    let analysis = await analyzeBaselineRepository({
      ...ingested,
      sourceType: 'sample',
      architectureSummary:
        'Python double-entry accounting package (ledger_kit) exposing immutable Posting records, balanced JournalEntry validation in Ledger, invoice reconciliation helpers, and a unittest regression suite.',
      featureOpportunities: [
        'Add multi-currency exchange rate conversion and FX gain/loss posting support to Ledger',
        'Implement CSV and JSON audit trail export with balance checksum verification',
        'Support partial invoice payments and aging bucket reporting in ledger_kit.invoice',
        'Add reversing journal entries and accounting period close locks',
      ],
    });

    if (hasConfiguredGeminiKey()) {
      try {
        const snippet = buildRepositoryContextSnippet(ingested.baselineDir, analysis);
        const enriched = await enrichAnalysisWithGemini(snippet);
        analysis = {
          ...analysis,
          architectureSummary: enriched.architectureSummary,
          featureOpportunities:
            enriched.featureOpportunities.length > 0 ? enriched.featureOpportunities : analysis.featureOpportunities,
        };
      } catch {
        // Keep deterministic analysis summary if AI enrichment fails transiently
      }
    }

    const state = loadState();
    const filteredRepos = state.repositories.filter((r) => r.id !== analysis.id);
    state.repositories = [analysis, ...filteredRepos];
    state.activeRepoId = analysis.id;
    saveState(state);

    res.json({ repository: analysis });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to load sample repository.' });
  }
});

app.post('/api/repos/github', async (req: Request, res: Response) => {
  try {
    const url = typeof req.body?.url === 'string' ? req.body.url : '';
    const ingested = await ingestGitHubRepository(url);
    let analysis = await analyzeBaselineRepository({
      ...ingested,
      sourceType: 'github',
    });

    if (hasConfiguredGeminiKey()) {
      const snippet = buildRepositoryContextSnippet(ingested.baselineDir, analysis);
      const enriched = await enrichAnalysisWithGemini(snippet);
      analysis = {
        ...analysis,
        architectureSummary: enriched.architectureSummary,
        featureOpportunities: enriched.featureOpportunities,
      };
    }

    const state = loadState();
    state.repositories = [analysis, ...state.repositories];
    state.activeRepoId = analysis.id;
    saveState(state);

    res.json({ repository: analysis });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to analyze GitHub repository.' });
  }
});

app.post('/api/repos/upload', upload.single('archive'), async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'Please attach a .zip archive file.' });
      return;
    }
    const ingested = await ingestZipRepository(req.file.buffer, req.file.originalname);
    let analysis = await analyzeBaselineRepository({
      ...ingested,
      sourceType: 'zip',
    });

    if (hasConfiguredGeminiKey()) {
      try {
        const snippet = buildRepositoryContextSnippet(ingested.baselineDir, analysis);
        const enriched = await enrichAnalysisWithGemini(snippet);
        analysis = {
          ...analysis,
          architectureSummary: enriched.architectureSummary,
          featureOpportunities: enriched.featureOpportunities,
        };
      } catch {
        // Proceed with static analysis if AI enrichment encounters a rate limit
      }
    }

    const state = loadState();
    state.repositories = [analysis, ...state.repositories];
    state.activeRepoId = analysis.id;
    saveState(state);

    res.json({ repository: analysis });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to extract uploaded repository.' });
  }
});

app.post('/api/repos/select', (req: Request, res: Response) => {
  try {
    const repoId = sanitizeIdentifier(String(req.body?.repoId ?? ''));
    const state = loadState();
    const exists = state.repositories.some((r) => r.id === repoId);
    if (!exists) {
      res.status(404).json({ error: 'Repository not found.' });
      return;
    }
    state.activeRepoId = repoId;
    const firstRepoTask = state.tasks.find((t) => t.repoId === repoId);
    state.activeTaskId = firstRepoTask?.taskId ?? null;
    saveState(state);
    res.json({ activeRepoId: state.activeRepoId, activeTaskId: state.activeTaskId });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid repository ID.' });
  }
});

app.delete('/api/repos/:repoId', (req: Request, res: Response) => {
  try {
    const repoId = sanitizeIdentifier(String(req.params.repoId));
    const state = loadState();
    state.repositories = state.repositories.filter((r) => r.id !== repoId);
    state.tasks = state.tasks.filter((t) => t.repoId !== repoId);
    if (state.activeRepoId === repoId) {
      state.activeRepoId = state.repositories[0]?.id ?? null;
      state.activeTaskId = state.tasks.find((t) => t.repoId === state.activeRepoId)?.taskId ?? null;
    }
    saveState(state);

    const repoRoot = safeResolve(WORKSPACE_ROOT, path.join('repos', repoId));
    fs.rmSync(repoRoot, { recursive: true, force: true });

    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete repository.' });
  }
});

app.get('/api/repos/:repoId/file', (req: Request, res: Response) => {
  try {
    const repoId = sanitizeIdentifier(String(req.params.repoId));
    const filePath = typeof req.query.path === 'string' ? req.query.path : '';
    if (!filePath) {
      res.status(400).json({ error: 'Missing file path parameter.' });
      return;
    }
    const baselineDir = getBaselineDir(repoId);
    const resolved = safeResolve(baselineDir, filePath);
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      res.status(404).json({ error: 'File not found in repository baseline.' });
      return;
    }
    const content = fs.readFileSync(resolved, 'utf-8');
    res.json({ path: filePath, content: content.slice(0, 60_000) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to read repository file.' });
  }
});

app.post('/api/tasks/generate', async (req: Request, res: Response) => {
  try {
    const repoId = sanitizeIdentifier(String(req.body?.repoId ?? ''));
    const countRaw = Number(req.body?.count ?? 3);
    const count = Number.isFinite(countRaw) ? Math.min(6, Math.max(1, Math.round(countRaw))) : 3;
    const focusArea = typeof req.body?.focusArea === 'string' ? req.body.focusArea.trim().slice(0, 200) : '';

    const state = loadState();
    const analysis = state.repositories.find((r) => r.id === repoId);
    if (!analysis) {
      res.status(404).json({ error: 'Analyzed repository not found.' });
      return;
    }

    const baselineDir = getBaselineDir(repoId);
    if (!fs.existsSync(baselineDir)) {
      res.status(400).json({ error: 'Repository baseline snapshot is missing on disk. Please re-connect.' });
      return;
    }

    const contextSnippet = buildRepositoryContextSnippet(baselineDir, analysis);
    const newTasks = await generateFeatureTasks({
      analysis,
      contextSnippet,
      count,
      complexityPreference: state.settings.defaultComplexity,
      focusArea,
    });

    state.tasks = [...newTasks, ...state.tasks];
    if (newTasks[0]) {
      state.activeTaskId = newTasks[0].taskId;
    }
    saveState(state);

    res.json({ tasks: newTasks });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Task generation failed.' });
  }
});

app.post('/api/tasks/:taskId/select', (req: Request, res: Response) => {
  try {
    const taskId = sanitizeIdentifier(String(req.params.taskId));
    const state = loadState();
    const task = state.tasks.find((t) => t.taskId === taskId);
    if (!task) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    state.activeTaskId = task.taskId;
    state.activeRepoId = task.repoId;
    saveState(state);
    res.json({ activeTaskId: task.taskId });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid task ID.' });
  }
});

app.post('/api/tasks/:taskId/forge', async (req: Request, res: Response) => {
  try {
    const taskId = sanitizeIdentifier(String(req.params.taskId));
    const state = loadState();
    const taskIdx = state.tasks.findIndex((t) => t.taskId === taskId);
    if (taskIdx === -1) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }

    const task = state.tasks[taskIdx];
    const analysis = state.repositories.find((r) => r.id === task.repoId);
    if (!analysis) {
      res.status(404).json({ error: 'Associated repository not found.' });
      return;
    }

    const baselineDir = getBaselineDir(analysis.id);
    const contextSnippet = buildRepositoryContextSnippet(baselineDir, analysis);

    const forged = await generateImplementationAndTests({
      analysis,
      contextSnippet,
      task,
      settings: state.settings,
    });

    const updatedTask = {
      ...task,
      referenceChanges: forged.referenceChanges,
      featureTests: forged.featureTests,
      regressionTests: forged.regressionTests,
      harborFiles: forged.harborFiles,
      validationReport: undefined,
    };

    state.tasks[taskIdx] = updatedTask;
    state.activeTaskId = updatedTask.taskId;
    saveState(state);

    res.json({ task: updatedTask });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to generate implementation and tests.' });
  }
});

app.post('/api/tasks/:taskId/validate', async (req: Request, res: Response) => {
  try {
    const taskId = sanitizeIdentifier(String(req.params.taskId));
    const state = loadState();
    const taskIdx = state.tasks.findIndex((t) => t.taskId === taskId);
    if (taskIdx === -1) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }

    const task = state.tasks[taskIdx];
    const analysis = state.repositories.find((r) => r.id === task.repoId);
    if (!analysis) {
      res.status(404).json({ error: 'Associated repository not found.' });
      return;
    }

    const report = await runTaskValidationPipeline({
      analysis,
      task,
      settings: state.settings,
    });

    const updatedTask = {
      ...task,
      validationReport: report,
    };
    state.tasks[taskIdx] = updatedTask;
    saveState(state);

    res.json({ task: updatedTask, report });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Validation pipeline failed.' });
  }
});

app.get('/api/tasks/:taskId/download', (req: Request, res: Response) => {
  try {
    const taskId = sanitizeIdentifier(String(req.params.taskId));
    const state = loadState();
    const task = state.tasks.find((t) => t.taskId === taskId);
    if (!task) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    const analysis = state.repositories.find((r) => r.id === task.repoId);
    if (!analysis) {
      res.status(404).json({ error: 'Repository not found.' });
      return;
    }

    if (!task.harborFiles && task.referenceChanges && task.featureTests) {
      task.harborFiles = buildHarborTaskFiles({
        analysis,
        task,
        referenceChanges: task.referenceChanges,
        featureTests: task.featureTests,
        regressionTests: task.regressionTests ?? [],
        settings: state.settings,
      });
    }

    const zipBuffer = buildHarborZipBuffer(task, analysis);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${task.taskId}-harbor-package.zip"`);
    res.send(zipBuffer);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to package Harbor archive.' });
  }
});

app.put('/api/settings', (req: Request, res: Response) => {
  try {
    const body = (req.body ?? {}) as Partial<PlatformSettings>;
    const state = loadState();

    const next: PlatformSettings = {
      taskCountPerRun: Math.min(6, Math.max(1, Number(body.taskCountPerRun ?? state.settings.taskCountPerRun) || 3)),
      executionTimeoutSec: Math.min(120, Math.max(5, Number(body.executionTimeoutSec ?? state.settings.executionTimeoutSec) || 30)),
      enforceBaselineFailureCheck:
        typeof body.enforceBaselineFailureCheck === 'boolean'
          ? body.enforceBaselineFailureCheck
          : state.settings.enforceBaselineFailureCheck,
      defaultComplexity:
        body.defaultComplexity === 'Low' ||
        body.defaultComplexity === 'Medium' ||
        body.defaultComplexity === 'High' ||
        body.defaultComplexity === 'Balanced'
          ? body.defaultComplexity
          : state.settings.defaultComplexity,
      harborMemoryMb: Math.min(16384, Math.max(512, Number(body.harborMemoryMb ?? state.settings.harborMemoryMb) || 2048)),
      harborCpus: Math.min(16, Math.max(1, Number(body.harborCpus ?? state.settings.harborCpus) || 2)),
      authorName: typeof body.authorName === 'string' && body.authorName.trim() ? body.authorName.trim().slice(0, 80) : state.settings.authorName,
      authorEmail: typeof body.authorEmail === 'string' && body.authorEmail.trim() ? body.authorEmail.trim().slice(0, 120) : state.settings.authorEmail,
    };

    state.settings = next;

    // Refresh Harbor files for existing tasks to reflect updated resource/author settings
    state.tasks = state.tasks.map((task) => {
      if (!task.referenceChanges || !task.featureTests) return task;
      const analysis = state.repositories.find((r) => r.id === task.repoId);
      if (!analysis) return task;
      return {
        ...task,
        harborFiles: buildHarborTaskFiles({
          analysis,
          task,
          referenceChanges: task.referenceChanges,
          featureTests: task.featureTests,
          regressionTests: task.regressionTests ?? [],
          settings: next,
        }),
      };
    });

    saveState(state);
    res.json({ settings: next });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update settings.' });
  }
});

// Express error handler (including multer upload validation errors)
app.use((err: unknown, _req: Request, res: Response, _next: express.NextFunction) => {
  const message = err instanceof Error ? err.message : 'Internal server error';
  res.status(400).json({ error: message });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FeatureForge AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
