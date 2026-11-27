import { Download, Play } from 'lucide-react';
import type { FeatureTask } from '../types';
import { StatusText } from './StatusText';

interface ReportsSectionProps {
  task: FeatureTask | null;
  tasks: FeatureTask[];
  busyAction: string | null;
  onSelectTask: (taskId: string) => void;
  onValidateTask: (taskId: string) => Promise<void>;
}

export function ReportsSection({ task, tasks, busyAction, onSelectTask, onValidateTask }: ReportsSectionProps) {
  const report = task?.validationReport;

  const handleDownloadJson = () => {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${report.taskId}-validation-report.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-50">Validation Reports</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Auditable 8-stage execution telemetry, commit verification, and negative/regression test evidence.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {tasks.length > 0 && task && (
            <select
              aria-label="Select task report"
              value={task.taskId}
              onChange={(e) => onSelectTask(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            >
              {tasks.map((t) => (
                <option key={t.taskId} value={t.taskId}>
                  {t.taskId} — {t.title}
                </option>
              ))}
            </select>
          )}
          {task && task.referenceChanges && (
            <button
              type="button"
              onClick={() => onValidateTask(task.taskId)}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-sky-700 text-white hover:bg-sky-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{busyAction === `validate-${task.taskId}` ? 'Validating...' : 'Re-run Validation'}</span>
            </button>
          )}
          {report && (
            <button
              type="button"
              onClick={handleDownloadJson}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Export JSON Report</span>
            </button>
          )}
        </div>
      </div>

      {report ? (
        <>
          {/* Summary Strip */}
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  Run {report.runId} · Verified Commit {report.verifiedCommitSha.slice(0, 10)}
                </p>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-1">{task?.title}</h2>
              </div>
              <StatusText status={report.status} />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-6 gap-4 pt-4 text-xs">
              <div>
                <p className="text-slate-500">Total Tests</p>
                <p className="text-lg font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                  {report.featureTestMetrics.total + report.regressionTestMetrics.total}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Passed</p>
                <p className="text-lg font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
                  {report.featureTestMetrics.passed + report.regressionTestMetrics.passed}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Failed</p>
                <p className="text-lg font-mono font-semibold tabular-nums text-rose-600 dark:text-rose-400 mt-0.5">
                  {report.featureTestMetrics.failed + report.regressionTestMetrics.failed}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Skipped</p>
                <p className="text-lg font-mono font-semibold tabular-nums text-slate-600 dark:text-slate-300 mt-0.5">
                  {report.featureTestMetrics.skipped + report.regressionTestMetrics.skipped}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Total Duration</p>
                <p className="text-lg font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                  {report.totalDurationMs}ms
                </p>
              </div>
              <div>
                <p className="text-slate-500">Coverage</p>
                <p className="text-lg font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                  {report.regressionTestMetrics.coveragePercent !== null
                    ? `${report.regressionTestMetrics.coveragePercent}%`
                    : report.featureTestMetrics.coveragePercent !== null
                    ? `${report.featureTestMetrics.coveragePercent}%`
                    : 'N/A'}
                </p>
              </div>
            </div>
          </div>

          {/* 8-Stage Pipeline Table */}
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 pb-3 border-b border-slate-200 dark:border-slate-800">
              Pipeline Stage Audit
            </h2>
            <div className="overflow-x-auto mt-2">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-3 font-medium">Stage</th>
                    <th className="py-2.5 px-3 font-medium">Verification Step</th>
                    <th className="py-2.5 px-3 font-medium">Outcome Details</th>
                    <th className="py-2.5 px-3 font-medium text-right">Duration</th>
                    <th className="py-2.5 pl-3 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {report.stages.map((st) => (
                    <tr key={st.stage}>
                      <td className="py-3 pr-3 font-mono tabular-nums text-slate-500">0{st.stage}</td>
                      <td className="py-3 px-3 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {st.name}
                      </td>
                      <td className="py-3 px-3 text-slate-600 dark:text-slate-300">{st.details}</td>
                      <td className="py-3 px-3 font-mono tabular-nums text-right text-slate-500">{st.durationMs}ms</td>
                      <td className="py-3 pl-3 text-right">
                        <StatusText status={st.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No validation report recorded for this task yet. Run the validation pipeline to generate real execution evidence.
          </p>
        </div>
      )}
    </div>
  );
}
