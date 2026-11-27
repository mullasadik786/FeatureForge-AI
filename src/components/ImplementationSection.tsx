import { useState } from 'react';
import { FileDiff, Play } from 'lucide-react';
import type { FeatureTask } from '../types';
import { StatusText } from './StatusText';

interface ImplementationSectionProps {
  task: FeatureTask | null;
  tasks: FeatureTask[];
  busyAction: string | null;
  onSelectTask: (taskId: string) => void;
  onForgeTask: (taskId: string) => Promise<void>;
  onValidateTask: (taskId: string) => Promise<void>;
}

export function ImplementationSection({
  task,
  tasks,
  busyAction,
  onSelectTask,
  onForgeTask,
  onValidateTask,
}: ImplementationSectionProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);

  if (!task) {
    return (
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Select or generate a feature task first to inspect its reference implementation.
        </p>
      </div>
    );
  }

  const changes = task.referenceChanges ?? [];
  const activeChange = changes[selectedIndex] ?? changes[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-50">Reference Implementation</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Focused, backward-compatible reference code for <span className="font-mono">{task.taskId}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {tasks.length > 1 && (
            <select
              aria-label="Select active task"
              value={task.taskId}
              onChange={(e) => {
                setSelectedIndex(0);
                onSelectTask(e.target.value);
              }}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            >
              {tasks.map((t) => (
                <option key={t.taskId} value={t.taskId}>
                  {t.taskId} — {t.title}
                </option>
              ))}
            </select>
          )}
          {changes.length > 0 ? (
            <button
              type="button"
              onClick={() => onValidateTask(task.taskId)}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-sky-700 text-white hover:bg-sky-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {busyAction === `validate-${task.taskId}` ? 'Running Sandbox Validation...' : 'Run Validation Pipeline'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onForgeTask(task.taskId)}
              disabled={busyAction !== null}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-sky-700 text-white hover:bg-sky-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {busyAction === `forge-${task.taskId}` ? 'Forging...' : 'Generate Reference Implementation'}
            </button>
          )}
        </div>
      </div>

      {changes.length > 0 && activeChange ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800/70">
            <div className="px-4 py-3 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Modified & Created Files ({changes.length})</span>
              <StatusText status={task.validationReport?.status ?? 'not_run'} />
            </div>
            {changes.map((c, idx) => (
              <button
                key={c.path}
                type="button"
                onClick={() => setSelectedIndex(idx)}
                className={`w-full text-left p-4 transition-colors cursor-pointer ${
                  selectedIndex === idx ? 'bg-sky-50/70 dark:bg-sky-950/30' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono text-slate-900 dark:text-slate-100 truncate">{c.path}</span>
                  <span className="text-[11px] uppercase font-mono text-sky-700 dark:text-sky-400 shrink-0">
                    {c.action}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-2">{c.summary}</p>
              </button>
            ))}
          </div>

          <div className="lg:col-span-8 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col max-h-[560px]">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-xs font-mono text-slate-800 dark:text-slate-200 truncate">
                <FileDiff className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" aria-hidden="true" />
                <span className="truncate">{activeChange.path}</span>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400 capitalize shrink-0">
                {activeChange.action}
              </span>
            </div>
            <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
              {activeChange.summary}
            </div>
            <pre className="p-4 text-xs font-mono text-slate-800 dark:text-slate-200 overflow-auto leading-relaxed flex-1">
              {activeChange.content}
            </pre>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No reference implementation generated yet for <span className="font-mono">{task.taskId}</span>.
          </p>
          <button
            type="button"
            onClick={() => onForgeTask(task.taskId)}
            disabled={busyAction !== null}
            className="px-4 py-2 text-xs font-medium rounded-lg bg-sky-700 text-white hover:bg-sky-800 disabled:opacity-50 transition-colors cursor-pointer"
          >
            Forge Reference Implementation & Tests
          </button>
        </div>
      )}
    </div>
  );
}
