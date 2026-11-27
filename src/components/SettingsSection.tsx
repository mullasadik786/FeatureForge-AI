import { useState, type FormEvent } from 'react';
import { Check } from 'lucide-react';
import type { PlatformSettings } from '../types';

interface SettingsSectionProps {
  settings: PlatformSettings;
  theme: 'light' | 'dark';
  busyAction: string | null;
  onToggleTheme: (next: 'light' | 'dark') => void;
  onSaveSettings: (next: PlatformSettings) => Promise<void>;
}

export function SettingsSection({
  settings,
  theme,
  busyAction,
  onToggleTheme,
  onSaveSettings,
}: SettingsSectionProps) {
  const [form, setForm] = useState<PlatformSettings>(settings);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onSaveSettings(form);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-50">Platform Settings</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Configure task synthesis defaults, sandbox resource limits, and Harbor task package metadata.
        </p>
      </div>

      {/* Appearance */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Interface Theme</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Switch between high-clarity light mode and dark engineering console mode.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg shrink-0">
          <button
            type="button"
            onClick={() => onToggleTheme('light')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              theme === 'light'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            Light
          </button>
          <button
            type="button"
            onClick={() => onToggleTheme('dark')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              theme === 'dark'
                ? 'bg-slate-900 text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-200'
            }`}
          >
            Dark
          </button>
        </div>
      </div>

      {/* Persistent Config Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label htmlFor="author-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Harbor Author Name
            </label>
            <input
              id="author-name"
              type="text"
              value={form.authorName}
              onChange={(e) => setForm({ ...form, authorName: e.target.value })}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="author-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Harbor Author Email
            </label>
            <input
              id="author-email"
              type="email"
              value={form.authorEmail}
              onChange={(e) => setForm({ ...form, authorEmail: e.target.value })}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="default-count" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Default Tasks per Run
            </label>
            <input
              id="default-count"
              type="number"
              min={1}
              max={6}
              value={form.taskCountPerRun}
              onChange={(e) => setForm({ ...form, taskCountPerRun: Number(e.target.value) })}
              className="w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="complexity-pref" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Default Complexity Profile
            </label>
            <select
              id="complexity-pref"
              value={form.defaultComplexity}
              onChange={(e) =>
                setForm({ ...form, defaultComplexity: e.target.value as PlatformSettings['defaultComplexity'] })
              }
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            >
              <option value="Balanced">Balanced</option>
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
            </select>
          </div>

          <div>
            <label htmlFor="timeout-sec" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Sandbox Execution Timeout (seconds)
            </label>
            <input
              id="timeout-sec"
              type="number"
              min={5}
              max={120}
              value={form.executionTimeoutSec}
              onChange={(e) => setForm({ ...form, executionTimeoutSec: Number(e.target.value) })}
              className="w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="harbor-mem" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Harbor Container Memory (MB)
            </label>
            <input
              id="harbor-mem"
              type="number"
              min={512}
              max={16384}
              step={256}
              value={form.harborMemoryMb}
              onChange={(e) => setForm({ ...form, harborMemoryMb: Number(e.target.value) })}
              className="w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <label className="flex items-start gap-3 pt-2 cursor-pointer">
          <input
            type="checkbox"
            checked={form.enforceBaselineFailureCheck}
            onChange={(e) => setForm({ ...form, enforceBaselineFailureCheck: e.target.checked })}
            className="mt-1 rounded border-slate-300 dark:border-slate-700 text-sky-700 focus:ring-sky-600"
          />
          <span className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
            Require Baseline Negative Check: fail validation if generated feature tests pass on the unmodified starting repository commit.
          </span>
        </label>

        <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-slate-800">
          <div className="text-xs text-emerald-600 dark:text-emerald-400">
            {savedNotice && (
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Settings saved to workspace state</span>
              </span>
            )}
          </div>
          <button
            type="submit"
            disabled={busyAction !== null}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-sky-700 text-white hover:bg-sky-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {busyAction === 'settings' ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
