import { useState, type FormEvent } from 'react';
import { Hammer, Sparkles } from 'lucide-react';
import type { FeatureTask, RepositoryAnalysis } from '../types';
import { StatusText } from './StatusText';

interface TasksSectionProps {
  repo: RepositoryAnalysis | null;
  tasks: FeatureTask[];
  activeTask: FeatureTask | null;
  defaultCount: number;
  busyAction: string | null;
  onGenerateTasks: (count: number, focusArea: string) => Promise<void>;
  onSelectTask: (taskId: string) => void;
  onForgeTask: (taskId: string) => Promise<void>;
}

export function TasksSection({
  repo,
  tasks,
  activeTask,
  defaultCount,
  busyAction,
  onGenerateTasks,
  onSelectTask,
  onForgeTask,
}: TasksSectionProps) {
  const [count, setCount] = useState(defaultCount);
  const [focusArea, setFocusArea] = useState('');

  if (!repo) {
    return (
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Connect and analyze a repository before generating feature engineering tasks.
        </p>
      </div>
    );
  }

  const repoTasks = tasks.filter((t) => t.repoId === repo.id);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onGenerateTasks(count, focusArea);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-50">Intelligent Task Generation</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Synthesize practical, verifiable feature-development specifications pinned to commit{' '}
          <span className="font-mono text-slate-800 dark:text-slate-200">{repo.startingCommitSha.slice(0, 10)}</span>.
        </p>
      </div>

      {/* Generation Controls */}
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col md:flex-row md:items-end gap-4"
      >
        <div className="w-full md:w-36">
          <label htmlFor="task-count" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Task Count
          </label>
          <select
            id="task-count"
            value={count}
            onChange={(e) => setCount(Number(e.target.value))}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? 'task' : 'tasks'}
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1">
          <label htmlFor="focus-area" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Optional Engineering Focus
          </label>
          <input
            id="focus-area"
            type="text"
            value={focusArea}
            onChange={(e) => setFocusArea(e.target.value)}
            placeholder="e.g., multi-currency conversion, CSV audit export, input validation edge cases"
            className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
          />
        </div>

        <button
          type="submit"
          disabled={busyAction !== null}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-sky-700 text-white hover:bg-sky-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{busyAction === 'generate-tasks' ? 'Generating Tasks...' : 'Generate Feature Tasks'}</span>
        </button>
      </form>

      {/* Master-Detail Task Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800/70">
          <div className="px-4 py-3 text-xs font-medium text-slate-500 dark:text-slate-400">
            Task Backlog ({repoTasks.length})
          </div>
          {repoTasks.length > 0 ? (
            repoTasks.map((t) => {
              const selected = activeTask?.taskId === t.taskId;
              return (
                <button
                  key={t.taskId}
                  type="button"
                  onClick={() => onSelectTask(t.taskId)}
                  className={`w-full text-left p-4 transition-colors cursor-pointer ${
                    selected ? 'bg-sky-50/70 dark:bg-sky-950/30' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono">
                    <span>{t.taskId}</span>
                    <span>{t.estimatedComplexity}</span>
                  </div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 mt-1 line-clamp-2">{t.title}</p>
                  <div className="mt-2">
                    <StatusText status={t.validationReport?.status ?? 'not_run'} />
                  </div>
                </button>
              );
            })
          ) : (
            <p className="p-6 text-xs text-slate-500 dark:text-slate-400">
              Click "Generate Feature Tasks" above to analyze the codebase and synthesize candidate tasks.
            </p>
          )}
        </div>

        <div className="lg:col-span-8 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          {activeTask ? (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {activeTask.taskId} · Complexity: {activeTask.estimatedComplexity} · Commit {activeTask.startingCommitSha.slice(0, 10)}
                  </p>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50 mt-1">{activeTask.title}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onForgeTask(activeTask.taskId)}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-sky-700 text-white hover:bg-sky-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Hammer className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {busyAction === `forge-${activeTask.taskId}`
                      ? 'Forging Implementation & Tests...'
                      : activeTask.referenceChanges
                      ? 'Regenerate Implementation & Tests'
                      : 'Forge Implementation & Tests'}
                  </span>
                </button>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">Problem Statement</h3>
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{activeTask.problemStatement}</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">Feature Requirements</h3>
                  <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                    {activeTask.featureRequirements.map((req, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="font-mono text-xs text-sky-700 dark:text-sky-400 mt-0.5">{idx + 1}.</span>
                        <span>{req}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">Acceptance Criteria</h3>
                  <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                    {activeTask.acceptanceCriteria.map((crit, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="font-mono text-xs text-emerald-600 dark:text-emerald-400 mt-0.5">✓</span>
                        <span>{crit}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">Edge Cases</h3>
                  <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                    {activeTask.edgeCases.map((edge, idx) => (
                      <li key={idx}>• {edge}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">Technical Constraints</h3>
                  <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                    {activeTask.technicalConstraints.map((c, idx) => (
                      <li key={idx}>• {c}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">Expected Input / Output & Behavior</h3>
                <p className="text-xs font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                  {activeTask.expectedInputOutput}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400">{activeTask.expectedBehavior}</p>
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  Target files: {activeTask.targetFiles.join(', ')}
                </p>
              </div>
            </div>
          ) : (
            <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              Select a task from the backlog to inspect its full benchmark specification.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
