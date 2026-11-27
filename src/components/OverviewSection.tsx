import { ArrowRight, CheckCircle2, FolderGit2, PackageCheck, Play, Sparkles } from 'lucide-react';
import type { DashboardSection, FeatureTask, RepositoryAnalysis } from '../types';
import { StatusText } from './StatusText';

interface OverviewSectionProps {
  repositories: RepositoryAnalysis[];
  activeRepo: RepositoryAnalysis | null;
  tasks: FeatureTask[];
  activeTask: FeatureTask | null;
  busyAction: string | null;
  onNavigate: (section: DashboardSection) => void;
  onLoadSample: () => void;
  onSelectTask: (taskId: string) => void;
}

export function OverviewSection({
  repositories,
  activeRepo,
  tasks,
  activeTask,
  busyAction,
  onNavigate,
  onLoadSample,
  onSelectTask,
}: OverviewSectionProps) {
  const repoTasks = activeRepo ? tasks.filter((t) => t.repoId === activeRepo.id) : tasks;
  const validatedTasks = repoTasks.filter((t) => t.validationReport?.status === 'passed');
  const forgedTasks = repoTasks.filter((t) => Boolean(t.referenceChanges?.length));

  const totalTestsExecuted = repoTasks.reduce((acc, t) => {
    if (!t.validationReport) return acc;
    return acc + t.validationReport.featureTestMetrics.total + t.validationReport.regressionTestMetrics.total;
  }, 0);

  return (
    <div className="space-y-8">
      {/* Primary Hero / Workspace Summary */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 lg:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-medium text-sky-700 dark:text-sky-400">
              Benchmark Authoring Workspace · Harbor Task Specification
            </p>
            <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 text-balance">
              Generate reproducible, test-verified feature engineering tasks
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Ingest any working Git repository, extract exact commit baselines, synthesize grounded feature specifications with reference implementations, and execute isolated baseline-negative and regression validation suites.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onLoadSample}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-sky-700 text-white hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{busyAction === 'sample' ? 'Loading Sample...' : 'Load Sample Repo (ledger-kit)'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('connect')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderGit2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Connect GitHub / ZIP</span>
            </button>
          </div>
        </div>

        {/* 4-column summary strip separated by hairline borders */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 mt-8 pt-6 border-t border-slate-200 dark:border-slate-800">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Repositories Analyzed</p>
            <p className="text-2xl font-semibold text-slate-900 dark:text-slate-50 font-mono tabular-nums mt-1">
              {repositories.length}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Tasks Generated</p>
            <p className="text-2xl font-semibold text-slate-900 dark:text-slate-50 font-mono tabular-nums mt-1">
              {repoTasks.length}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Validated Harbor Packages</p>
            <p className="text-2xl font-semibold text-slate-900 dark:text-slate-50 font-mono tabular-nums mt-1">
              {validatedTasks.length} <span className="text-sm font-normal text-slate-500">/ {forgedTasks.length} forged</span>
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Real Test Cases Executed</p>
            <p className="text-2xl font-semibold text-slate-900 dark:text-slate-50 font-mono tabular-nums mt-1">
              {totalTestsExecuted}
            </p>
          </div>
        </div>
      </div>

      {/* Active Repository & Pipeline Progression */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Active Repository Context</h2>
            {activeRepo && (
              <button
                type="button"
                onClick={() => onNavigate('analysis')}
                className="text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Inspect Analysis
              </button>
            )}
          </div>

          {activeRepo ? (
            <div className="mt-4 space-y-4">
              <div>
                <p className="text-base font-semibold text-slate-900 dark:text-slate-100">{activeRepo.name}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                  {activeRepo.branch} · {activeRepo.startingCommitSha.slice(0, 12)} · {activeRepo.totalFiles} files · {activeRepo.totalLinesOfCode} LOC
                </p>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {activeRepo.architectureSummary}
              </p>
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Runner: {activeRepo.testRunner}</span>
                <span>{activeRepo.existingTestFiles.length} baseline test file(s)</span>
              </div>
              <div className="pt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('tasks')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Generate Feature Tasks</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                No repository connected yet. Load the bundled <span className="font-mono">ledger-kit</span> sample or connect a public GitHub repository to begin.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('connect')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-sky-700 text-white hover:bg-sky-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Connect Repository</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {/* Task Benchmark Matrix */}
        <div className="lg:col-span-7 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Generated Benchmark Tasks</h2>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Manage Tasks
            </button>
          </div>

          {repoTasks.length > 0 ? (
            <div className="overflow-x-auto mt-2">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-4 font-medium">Task</th>
                    <th className="py-2.5 px-3 font-medium">Complexity</th>
                    <th className="py-2.5 px-3 font-medium">Artifacts</th>
                    <th className="py-2.5 pl-3 font-medium text-right">Validation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
                  {repoTasks.map((task) => {
                    const isSelected = activeTask?.taskId === task.taskId;
                    const hasArtifacts = Boolean(task.referenceChanges?.length && task.featureTests?.length);
                    return (
                      <tr
                        key={task.taskId}
                        onClick={() => {
                          onSelectTask(task.taskId);
                          onNavigate(hasArtifacts ? 'reports' : 'tasks');
                        }}
                        className={`cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                          isSelected ? 'bg-sky-50/60 dark:bg-sky-950/20' : ''
                        }`}
                      >
                        <td className="py-3 pr-4">
                          <p className="font-medium text-slate-900 dark:text-slate-100 line-clamp-1">{task.title}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                            {task.taskId} · {task.startingCommitSha.slice(0, 7)}
                          </p>
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {task.estimatedComplexity}
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {hasArtifacts ? (
                            <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200">
                              <PackageCheck className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                              <span>Forged</span>
                            </span>
                          ) : (
                            <span className="text-slate-400">Spec Only</span>
                          )}
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <StatusText status={task.validationReport?.status ?? 'not_run'} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                No tasks generated for the active repository yet.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-500">
                Use the Generate Tasks workspace to synthesize grounded feature benchmarks.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Pipeline Guarantees */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
          Verified Pipeline Guarantees
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              <span>Immutable Baseline Preservation</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Original repositories are never mutated. All test executions run inside isolated ephemeral sandbox copies pinned to the exact starting Git SHA.
            </p>
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              <span>Dual-Gate Negative & Regression Checks</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Feature tests are executed twice: first against the unmodified baseline to prove failure without the feature, then with the reference implementation and full regression suite.
            </p>
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              <span>Harbor Framework Packaging</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Exports ready-to-run task archives containing task.toml, instruction.md, environment/Dockerfile, tests/test.sh, and solution/solve.sh.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
