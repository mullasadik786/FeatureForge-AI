import { useState, type ChangeEvent, type FormEvent } from 'react';
import { FolderGit2, Globe, Play, Trash2, Upload } from 'lucide-react';
import type { RepositoryAnalysis } from '../types';

interface ConnectSectionProps {
  repositories: RepositoryAnalysis[];
  activeRepoId: string | null;
  busyAction: string | null;
  onConnectGitHub: (url: string) => Promise<void>;
  onUploadZip: (file: File) => Promise<void>;
  onLoadSample: () => Promise<void>;
  onSelectRepo: (repoId: string) => Promise<void>;
  onDeleteRepo: (repoId: string) => Promise<void>;
}

export function ConnectSection({
  repositories,
  activeRepoId,
  busyAction,
  onConnectGitHub,
  onUploadZip,
  onLoadSample,
  onSelectRepo,
  onDeleteRepo,
}: ConnectSectionProps) {
  const [githubUrl, setGithubUrl] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const handleGitHubSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!githubUrl.trim()) return;
    await onConnectGitHub(githubUrl.trim());
    setGithubUrl('');
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setSelectedFile(file);
  };

  const handleZipSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedFile) return;
    await onUploadZip(selectedFile);
    setSelectedFile(null);
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-50">Connect Repository</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Clone a public HTTPS GitHub repository, upload a ZIP archive, or load the bundled working Python repository.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Public GitHub URL */}
        <form
          onSubmit={handleGitHubSubmit}
          className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center gap-2.5">
            <Globe className="w-5 h-5 text-sky-700 dark:text-sky-400 shrink-0" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Public GitHub Repository</h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Strictly validated HTTPS GitHub URLs only. Cloned shallowly into an isolated read-only baseline with exact HEAD commit capture.
          </p>
          <div>
            <label htmlFor="github-url" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Repository URL
            </label>
            <input
              id="github-url"
              type="url"
              required
              value={githubUrl}
              onChange={(e) => setGithubUrl(e.target.value)}
              placeholder="https://github.com/owner/repository"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-600"
            />
          </div>
          <button
            type="submit"
            disabled={busyAction !== null || !githubUrl.trim()}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-sky-700 text-white hover:bg-sky-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {busyAction === 'github' ? 'Cloning & Analyzing...' : 'Clone & Analyze'}
          </button>
        </form>

        {/* ZIP Archive Upload */}
        <form
          onSubmit={handleZipSubmit}
          className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center gap-2.5">
            <Upload className="w-5 h-5 text-sky-700 dark:text-sky-400 shrink-0" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Upload Repository ZIP</h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Safe archive extraction enforces path traversal confinement, blocks symlinks, and caps uncompressed size at 50 MB.
          </p>
          <div>
            <label htmlFor="repo-zip" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Archive File (.zip, max 25 MB)
            </label>
            <input
              id="repo-zip"
              type="file"
              accept=".zip"
              onChange={handleFileChange}
              className="block w-full text-xs text-slate-600 dark:text-slate-300 file:mr-4 file:py-2 file:px-3.5 file:rounded-lg file:border file:border-slate-300 dark:file:border-slate-700 file:text-xs file:font-medium file:bg-slate-50 dark:file:bg-slate-800 file:text-slate-700 dark:file:text-slate-200 hover:file:bg-slate-100"
            />
          </div>
          <button
            type="submit"
            disabled={busyAction !== null || !selectedFile}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-50 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
          >
            {busyAction === 'upload' ? 'Extracting & Analyzing...' : 'Extract & Analyze ZIP'}
          </button>
        </form>
      </div>

      {/* Bundled Reference Repository */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <FolderGit2 className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Bundled Working Repository: bharat-innovation/ledger-kit
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Python 3.11 double-entry accounting & invoice reconciliation library with Git commit history and an active unittest suite.
          </p>
        </div>
        <button
          type="button"
          onClick={onLoadSample}
          disabled={busyAction !== null}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Play className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{busyAction === 'sample' ? 'Loading...' : 'Load ledger-kit Baseline'}</span>
        </button>
      </div>

      {/* Connected Repositories Table */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 pb-4 border-b border-slate-200 dark:border-slate-800">
          Connected Workspaces
        </h2>
        {repositories.length > 0 ? (
          <div className="overflow-x-auto mt-2">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">Repository</th>
                  <th className="py-2.5 px-3 font-medium">Source</th>
                  <th className="py-2.5 px-3 font-medium">Starting Commit</th>
                  <th className="py-2.5 px-3 font-medium text-right">Files</th>
                  <th className="py-2.5 pl-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
                {repositories.map((repo) => {
                  const isActive = repo.id === activeRepoId;
                  return (
                    <tr key={repo.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 pr-4">
                        <p className="font-medium text-slate-900 dark:text-slate-100">{repo.name}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {repo.languages[0]?.name ?? 'Unknown'} · {repo.testRunner}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-300 capitalize">
                        {repo.sourceType}
                      </td>
                      <td className="py-3 px-3 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {repo.startingCommitSha.slice(0, 10)}
                      </td>
                      <td className="py-3 px-3 text-xs font-mono tabular-nums text-right text-slate-700 dark:text-slate-300">
                        {repo.totalFiles}
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectRepo(repo.id)}
                            disabled={isActive}
                            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                              isActive
                                ? 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 cursor-default'
                                : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            {isActive ? 'Active' : 'Select'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteRepo(repo.id)}
                            aria-label={`Remove ${repo.name}`}
                            className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-md cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No repositories connected yet.
          </p>
        )}
      </div>
    </div>
  );
}
