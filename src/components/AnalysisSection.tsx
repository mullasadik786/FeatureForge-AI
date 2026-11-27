import { useEffect, useState } from 'react';
import { FileCode2, GitCommitHorizontal, Search } from 'lucide-react';
import type { RepositoryAnalysis } from '../types';

interface AnalysisSectionProps {
  repo: RepositoryAnalysis | null;
  onGenerateTasksClick: () => void;
}

export function AnalysisSection({ repo, onGenerateTasksClick }: AnalysisSectionProps) {
  const [fileFilter, setFileFilter] = useState('');
  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null);
  const [fileContent, setFileContent] = useState<string>('');
  const [loadingFile, setLoadingFile] = useState(false);

  useEffect(() => {
    if (!repo) {
      setSelectedFilePath(null);
      setFileContent('');
      return;
    }
    const defaultFile = repo.directoryTree.find((f) => !f.isTest && f.language !== 'Other') ?? repo.directoryTree[0];
    if (defaultFile) {
      setSelectedFilePath(defaultFile.path);
    }
  }, [repo?.id]);

  useEffect(() => {
    if (!repo || !selectedFilePath) return;
    let cancelled = false;
    setLoadingFile(true);
    fetch(`/api/repos/${encodeURIComponent(repo.id)}/file?path=${encodeURIComponent(selectedFilePath)}`)
      .then((r) => r.json())
      .then((data: { content?: string; error?: string }) => {
        if (!cancelled) {
          setFileContent(data.content ?? data.error ?? '');
        }
      })
      .catch(() => {
        if (!cancelled) setFileContent('Unable to load file preview.');
      })
      .finally(() => {
        if (!cancelled) setLoadingFile(false);
      });
    return () => {
      cancelled = true;
    };
  }, [repo?.id, selectedFilePath]);

  if (!repo) {
    return (
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Connect or load a repository first to inspect its static analysis, Git history, and file architecture.
        </p>
      </div>
    );
  }

  const filteredFiles = repo.directoryTree.filter((f) =>
    f.path.toLowerCase().includes(fileFilter.trim().toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-50">Repository Analysis</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-1">
            {repo.name} · Branch {repo.branch} · Commit {repo.startingCommitSha}
          </p>
        </div>
        <button
          type="button"
          onClick={onGenerateTasksClick}
          className="px-4 py-2 text-xs font-medium rounded-lg bg-sky-700 text-white hover:bg-sky-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Proceed to Task Generation
        </button>
      </div>

      {/* Architecture Summary & Opportunities */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Architecture & Stack</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{repo.architectureSummary}</p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs">
            <div>
              <p className="text-slate-500 dark:text-slate-400">Package Manager</p>
              <p className="font-medium text-slate-900 dark:text-slate-100 mt-1">
                {repo.packageManagers.join(', ') || 'Standard'}
              </p>
            </div>
            <div>
              <p className="text-slate-500 dark:text-slate-400">Frameworks</p>
              <p className="font-medium text-slate-900 dark:text-slate-100 mt-1">
                {repo.frameworks.join(', ') || 'None'}
              </p>
            </div>
            <div>
              <p className="text-slate-500 dark:text-slate-400">Test Runner</p>
              <p className="font-medium text-slate-900 dark:text-slate-100 mt-1">{repo.testRunner}</p>
            </div>
            <div>
              <p className="text-slate-500 dark:text-slate-400">Lines of Code</p>
              <p className="font-medium font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                {repo.totalLinesOfCode}
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
            <h3 className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2.5">Language Composition</h3>
            <div className="space-y-2">
              {repo.languages.slice(0, 5).map((lang) => (
                <div key={lang.name} className="flex items-center gap-3 text-xs">
                  <span className="w-24 text-slate-700 dark:text-slate-300 truncate">{lang.name}</span>
                  <div className="flex-1 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-sky-600 dark:bg-sky-500"
                      style={{ width: `${Math.max(4, lang.percentage)}%` }}
                    />
                  </div>
                  <span className="w-16 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    {lang.percentage}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Detected Feature Opportunities</h2>
          {repo.featureOpportunities.length > 0 ? (
            <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
              {repo.featureOpportunities.map((opp, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="font-mono text-xs text-sky-700 dark:text-sky-400 mt-0.5 tabular-nums">
                    {String(idx + 1).padStart(2, '0')}.
                  </span>
                  <span className="leading-relaxed">{opp}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Proceed to Generate Tasks to synthesize grounded feature specifications.
            </p>
          )}
        </div>
      </div>

      {/* File Tree + Source Viewer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col max-h-[440px]">
          <div className="relative mb-3">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="text"
              value={fileFilter}
              onChange={(e) => setFileFilter(e.target.value)}
              placeholder="Filter repository files..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600"
            />
          </div>
          <div className="overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60">
            {filteredFiles.map((f) => {
              const active = selectedFilePath === f.path;
              return (
                <button
                  key={f.path}
                  type="button"
                  onClick={() => setSelectedFilePath(f.path)}
                  className={`w-full text-left px-2.5 py-2 flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                    active
                      ? 'bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 font-medium'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <span className="truncate font-mono">{f.path}</span>
                  <span className="text-[11px] text-slate-400 font-mono tabular-nums shrink-0">{f.size}B</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-8 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col max-h-[440px]">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-xs font-mono text-slate-700 dark:text-slate-300 truncate">
              <FileCode2 className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
              <span className="truncate">{selectedFilePath ?? 'Select a file'}</span>
            </div>
            <span className="text-xs text-slate-400 shrink-0">Read-Only Baseline</span>
          </div>
          <pre className="p-4 text-xs font-mono text-slate-800 dark:text-slate-200 overflow-auto leading-relaxed flex-1">
            {loadingFile ? 'Loading file...' : fileContent}
          </pre>
        </div>
      </div>

      {/* Git History & Dependencies */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 pb-3 border-b border-slate-200 dark:border-slate-800">
            Git Commit History
          </h2>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800/60 mt-2">
            {repo.commitHistory.map((c) => (
              <li key={c.sha} className="py-2.5 flex items-start justify-between gap-4 text-xs">
                <div className="flex items-start gap-2 min-w-0">
                  <GitCommitHorizontal className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="font-medium text-slate-800 dark:text-slate-200 truncate">{c.message}</p>
                    <p className="text-slate-500 dark:text-slate-400 mt-0.5">{c.author}</p>
                  </div>
                </div>
                <span className="font-mono tabular-nums text-sky-700 dark:text-sky-400 shrink-0">{c.shortSha}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 pb-3 border-b border-slate-200 dark:border-slate-800">
            Detected Dependencies
          </h2>
          {repo.dependencies.length > 0 ? (
            <div className="overflow-x-auto mt-2">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3 font-medium">Package</th>
                    <th className="py-2 px-3 font-medium">Constraint</th>
                    <th className="py-2 pl-3 font-medium text-right">Manifest</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {repo.dependencies.map((d, i) => (
                    <tr key={`${d.name}-${i}`}>
                      <td className="py-2 pr-3 font-mono text-slate-800 dark:text-slate-200">{d.name}</td>
                      <td className="py-2 px-3 font-mono text-slate-600 dark:text-slate-400">{d.version}</td>
                      <td className="py-2 pl-3 text-right text-slate-500">{d.source}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="py-6 text-xs text-slate-500 dark:text-slate-400">
              Zero external dependencies — relies solely on the {repo.languages[0]?.name ?? 'language'} standard library.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
