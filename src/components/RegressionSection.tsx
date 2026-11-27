import { Play, ShieldCheck } from 'lucide-react';
import type { FeatureTask, RepositoryAnalysis } from '../types';
import { StatusText } from './StatusText';

interface RegressionSectionProps {
  repo: RepositoryAnalysis | null;
  task: FeatureTask | null;
  busyAction: string | null;
  onValidateTask: (taskId: string) => Promise<void>;
}

export function RegressionSection({ repo, task, busyAction, onValidateTask }: RegressionSectionProps) {
  if (!repo || !task) {
    return (
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Select an active repository and task to inspect regression validation results.
        </p>
      </div>
    );
  }

  const report = task.validationReport;
  const regTests = task.regressionTests ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-50">Regression Validation</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Protects existing behavior in <span className="font-mono">{repo.name}</span> alongside the new feature implementation.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onValidateTask(task.taskId)}
          disabled={busyAction !== null || !task.referenceChanges?.length}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-sky-700 text-white hover:bg-sky-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Play className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{busyAction === `validate-${task.taskId}` ? 'Running Regression Suite...' : 'Run Regression Suite'}</span>
        </button>
      </div>

      {/* Regression Summary */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Regression Execution Summary</h2>
          </div>
          <StatusText
            status={
              report
                ? report.regressionTestMetrics.failed === 0
                  ? 'passed'
                  : 'failed'
                : 'not_run'
            }
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-6 gap-4 text-xs">
          <div>
            <p className="text-slate-500 dark:text-slate-400">Total Tests</p>
            <p className="text-lg font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {report?.regressionTestMetrics.total ?? 0}
            </p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Passed</p>
            <p className="text-lg font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
              {report?.regressionTestMetrics.passed ?? 0}
            </p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Failed</p>
            <p className="text-lg font-mono font-semibold tabular-nums text-rose-600 dark:text-rose-400 mt-0.5">
              {report?.regressionTestMetrics.failed ?? 0}
            </p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Skipped</p>
            <p className="text-lg font-mono font-semibold tabular-nums text-slate-600 dark:text-slate-300 mt-0.5">
              {report?.regressionTestMetrics.skipped ?? 0}
            </p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Execution Time</p>
            <p className="text-lg font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {report ? `${report.regressionTestMetrics.durationMs}ms` : '—'}
            </p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Code Coverage</p>
            <p className="text-lg font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {report?.regressionTestMetrics.coveragePercent !== null &&
              report?.regressionTestMetrics.coveragePercent !== undefined
                ? `${report.regressionTestMetrics.coveragePercent}%`
                : '—'}
            </p>
          </div>
        </div>

        {report && (
          <div className="space-y-2 pt-2">
            <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
              Command: {report.regressionTestMetrics.command}
            </p>
            <pre className="p-4 text-xs font-mono bg-slate-950 text-slate-200 rounded-lg max-h-64 overflow-auto">
              {report.regressionTestMetrics.output}
            </pre>
          </div>
        )}
      </div>

      {/* Baseline + Generated Regression Files */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Baseline Repository Test Files ({repo.existingTestFiles.length})
          </h2>
          {repo.existingTestFiles.length > 0 ? (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs font-mono text-slate-700 dark:text-slate-300">
              {repo.existingTestFiles.map((f) => (
                <li key={f} className="py-2">
                  {f}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">No baseline test files detected.</p>
          )}
        </div>

        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Generated Backward-Compatibility Tests ({regTests.length})
          </h2>
          {regTests.length > 0 ? (
            <div className="space-y-4">
              {regTests.map((rt) => (
                <div key={rt.path} className="space-y-2">
                  <p className="text-xs font-mono font-medium text-sky-700 dark:text-sky-400">{rt.path}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{rt.description}</p>
                  <pre className="p-3 text-[11px] font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-h-56 overflow-auto text-slate-800 dark:text-slate-200">
                    {rt.content}
                  </pre>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Forge implementation & tests to synthesize regression guard tests.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
