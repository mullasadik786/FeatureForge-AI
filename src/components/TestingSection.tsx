import { useState } from 'react';
import { FlaskConical, Play } from 'lucide-react';
import type { FeatureTask } from '../types';
import { StatusText } from './StatusText';

interface TestingSectionProps {
  task: FeatureTask | null;
  busyAction: string | null;
  onForgeTask: (taskId: string) => Promise<void>;
  onValidateTask: (taskId: string) => Promise<void>;
}

export function TestingSection({ task, busyAction, onForgeTask, onValidateTask }: TestingSectionProps) {
  const [selectedTestIdx, setSelectedTestIdx] = useState(0);

  if (!task) {
    return (
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Select a task to inspect automated feature tests and baseline-negative verification evidence.
        </p>
      </div>
    );
  }

  const featureTests = task.featureTests ?? [];
  const activeTest = featureTests[selectedTestIdx] ?? featureTests[0];
  const report = task.validationReport;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-50">Automated Feature Testing</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Dual-gate verification: fails on unmodified baseline, passes against reference implementation.
          </p>
        </div>

        {featureTests.length > 0 ? (
          <button
            type="button"
            onClick={() => onValidateTask(task.taskId)}
            disabled={busyAction !== null}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-sky-700 text-white hover:bg-sky-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{busyAction === `validate-${task.taskId}` ? 'Executing Tests...' : 'Execute Feature & Negative Tests'}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onForgeTask(task.taskId)}
            disabled={busyAction !== null}
            className="px-4 py-2 text-xs font-medium rounded-lg bg-sky-700 text-white hover:bg-sky-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Generate Feature Tests
          </button>
        )}
      </div>

      {/* Real Execution Metrics */}
      {report && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Gate 1: Baseline Negative Check (Feature Missing)
              </h2>
              <StatusText
                status={report.baselineNegativeCheck.failedAsExpected ? 'passed' : 'failed'}
                label={report.baselineNegativeCheck.failedAsExpected ? 'Failed as Expected' : 'Unexpected Pass'}
              />
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Proves the generated tests catch missing/incomplete implementations on commit{' '}
              <span className="font-mono">{report.verifiedCommitSha.slice(0, 8)}</span> in{' '}
              <span className="font-mono tabular-nums">{report.baselineNegativeCheck.durationMs}ms</span>.
            </p>
            <pre className="p-3 text-[11px] font-mono bg-slate-950 text-slate-200 rounded-lg max-h-44 overflow-auto">
              {report.baselineNegativeCheck.output}
            </pre>
          </div>

          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Gate 2: Reference Implementation Execution
              </h2>
              <StatusText
                status={
                  report.featureTestMetrics.total > 0 && report.featureTestMetrics.failed === 0 ? 'passed' : 'failed'
                }
              />
            </div>
            <div className="grid grid-cols-5 gap-2 text-xs pt-1">
              <div>
                <p className="text-slate-500">Total</p>
                <p className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {report.featureTestMetrics.total}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Passed</p>
                <p className="font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {report.featureTestMetrics.passed}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Failed</p>
                <p className="font-mono font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                  {report.featureTestMetrics.failed}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Time</p>
                <p className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {report.featureTestMetrics.durationMs}ms
                </p>
              </div>
              <div>
                <p className="text-slate-500">Coverage</p>
                <p className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {report.featureTestMetrics.coveragePercent !== null
                    ? `${report.featureTestMetrics.coveragePercent}%`
                    : 'N/A'}
                </p>
              </div>
            </div>
            <pre className="p-3 text-[11px] font-mono bg-slate-950 text-slate-200 rounded-lg max-h-44 overflow-auto">
              {report.featureTestMetrics.output}
            </pre>
          </div>
        </div>
      )}

      {/* Test Source Inspector */}
      {featureTests.length > 0 && activeTest ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
            <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400">Generated Feature Test Suites</h2>
            <div className="space-y-2">
              {featureTests.map((t, idx) => (
                <button
                  key={t.path}
                  type="button"
                  onClick={() => setSelectedTestIdx(idx)}
                  className={`w-full text-left p-3 rounded-lg border text-xs transition-colors cursor-pointer ${
                    selectedTestIdx === idx
                      ? 'border-sky-600 bg-sky-50/70 dark:bg-sky-950/30'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <p className="font-mono font-medium text-slate-900 dark:text-slate-100 truncate">{t.path}</p>
                  <p className="text-slate-500 dark:text-slate-400 mt-1">{t.description}</p>
                </button>
              ))}
            </div>
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">Covered Test Cases</h3>
              <ul className="space-y-1 text-xs font-mono text-slate-700 dark:text-slate-300">
                {activeTest.testCases.map((tc, idx) => (
                  <li key={idx} className="truncate">
                    • {tc}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="lg:col-span-8 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col max-h-[500px]">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 text-xs font-mono text-slate-800 dark:text-slate-200">
              <FlaskConical className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" aria-hidden="true" />
              <span>{activeTest.path}</span>
            </div>
            <pre className="p-4 text-xs font-mono text-slate-800 dark:text-slate-200 overflow-auto leading-relaxed flex-1">
              {activeTest.content}
            </pre>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No feature tests forged yet for this task.
          </p>
        </div>
      )}
    </div>
  );
}
