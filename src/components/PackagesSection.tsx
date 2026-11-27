import { useState } from 'react';
import { CheckCircle2, Download, Package } from 'lucide-react';
import type { FeatureTask } from '../types';

interface PackagesSectionProps {
  task: FeatureTask | null;
  tasks: FeatureTask[];
  onSelectTask: (taskId: string) => void;
}

type HarborTab = 'taskToml' | 'instructionMd' | 'dockerfile' | 'testSh' | 'solveSh';

const TAB_LABELS: Array<{ key: HarborTab; label: string }> = [
  { key: 'taskToml', label: 'task.toml' },
  { key: 'instructionMd', label: 'instruction.md' },
  { key: 'dockerfile', label: 'environment/Dockerfile' },
  { key: 'testSh', label: 'tests/test.sh' },
  { key: 'solveSh', label: 'solution/solve.sh' },
];

export function PackagesSection({ task, tasks, onSelectTask }: PackagesSectionProps) {
  const [activeTab, setActiveTab] = useState<HarborTab>('taskToml');

  const packagedTasks = tasks.filter((t) => Boolean(t.harborFiles));

  if (!task || !task.harborFiles) {
    return (
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-2">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          No Harbor task package generated for the selected task yet.
        </p>
        <p className="text-xs text-slate-500">
          Generate a task and run "Forge Implementation & Tests" to build a complete Harbor task package.
        </p>
      </div>
    );
  }

  const harbor = task.harborFiles;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-50">Harbor Task Packages</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Standard Harbor task interface bundle pinned to commit{' '}
            <span className="font-mono">{task.startingCommitSha.slice(0, 10)}</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {packagedTasks.length > 1 && (
            <select
              aria-label="Select Harbor package task"
              value={task.taskId}
              onChange={(e) => onSelectTask(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            >
              {packagedTasks.map((t) => (
                <option key={t.taskId} value={t.taskId}>
                  {t.taskId} — {t.title}
                </option>
              ))}
            </select>
          )}
          <a
            href={`/api/tasks/${encodeURIComponent(task.taskId)}/download`}
            download={`${task.taskId}-harbor-package.zip`}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-sky-700 text-white hover:bg-sky-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Download Harbor Package (.zip)</span>
          </a>
        </div>
      </div>

      {/* Harbor Structural Verification */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Package className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" aria-hidden="true" />
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 font-mono">{task.taskId}/</span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
            {TAB_LABELS.map((item) => (
              <span key={item.key} className="inline-flex items-center gap-1 font-mono">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span>{item.label}</span>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Harbor File Inspector */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="flex items-center gap-1 p-2 border-b border-slate-200 dark:border-slate-800 overflow-x-auto bg-slate-50 dark:bg-slate-900/50">
          {TAB_LABELS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`px-3 py-1.5 text-xs font-mono rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tab.key
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs font-medium'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <pre className="p-5 text-xs font-mono text-slate-800 dark:text-slate-200 overflow-auto max-h-[520px] leading-relaxed">
          {harbor[activeTab]}
        </pre>
      </div>
    </div>
  );
}
