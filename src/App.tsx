import { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Code2,
  FileSearch,
  FlaskConical,
  FolderGit2,
  LayoutDashboard,
  Menu,
  Moon,
  Package,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { AnalysisSection } from './components/AnalysisSection';
import { ConnectSection } from './components/ConnectSection';
import { ImplementationSection } from './components/ImplementationSection';
import { OverviewSection } from './components/OverviewSection';
import { PackagesSection } from './components/PackagesSection';
import { RegressionSection } from './components/RegressionSection';
import { ReportsSection } from './components/ReportsSection';
import { SettingsSection } from './components/SettingsSection';
import { TasksSection } from './components/TasksSection';
import { TestingSection } from './components/TestingSection';
import type { DashboardSection, FeatureTask, PlatformSettings, RepositoryAnalysis } from './types';

const NAV_ITEMS: Array<{ id: DashboardSection; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'connect', label: 'Connect Repository', icon: FolderGit2 },
  { id: 'analysis', label: 'Repository Analysis', icon: FileSearch },
  { id: 'tasks', label: 'Generate Tasks', icon: Sparkles },
  { id: 'implementation', label: 'Reference Implementation', icon: Code2 },
  { id: 'testing', label: 'Automated Testing', icon: FlaskConical },
  { id: 'regression', label: 'Regression Validation', icon: ShieldCheck },
  { id: 'packages', label: 'Task Packages', icon: Package },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const DEFAULT_SETTINGS: PlatformSettings = {
  taskCountPerRun: 3,
  executionTimeoutSec: 30,
  enforceBaselineFailureCheck: true,
  defaultComplexity: 'Balanced',
  harborMemoryMb: 2048,
  harborCpus: 2,
  authorName: 'Shaik Mullasadik',
  authorEmail: 'mullasadik1947@gmail.com',
};

const AVATAR_SRC = '/src/assets/images/owner_architect_avatar_1795797544176.jpg';

export default function App() {
  const [section, setSection] = useState<DashboardSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('ff-theme');
      if (saved === 'dark' || saved === 'light') return saved;
    }
    return 'light';
  });

  const [repositories, setRepositories] = useState<RepositoryAnalysis[]>([]);
  const [tasks, setTasks] = useState<FeatureTask[]>([]);
  const [activeRepoId, setActiveRepoId] = useState<string | null>(null);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [settings, setSettings] = useState<PlatformSettings>(DEFAULT_SETTINGS);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem('ff-theme', theme);
  }, [theme]);

  const refreshState = async () => {
    const res = await fetch('/api/state');
    if (!res.ok) throw new Error('Failed to load workspace state.');
    const data = (await res.json()) as {
      repositories: RepositoryAnalysis[];
      tasks: FeatureTask[];
      activeRepoId: string | null;
      activeTaskId: string | null;
      settings: PlatformSettings;
    };
    setRepositories(data.repositories);
    setTasks(data.tasks);
    setActiveRepoId(data.activeRepoId);
    setActiveTaskId(data.activeTaskId);
    setSettings(data.settings);
  };

  useEffect(() => {
    refreshState()
      .catch((err) => setErrorMessage(err instanceof Error ? err.message : 'Unable to connect to backend.'))
      .finally(() => setLoadingInitial(false));
  }, []);

  const activeRepo = repositories.find((r) => r.id === activeRepoId) ?? repositories[0] ?? null;
  const repoTasks = activeRepo ? tasks.filter((t) => t.repoId === activeRepo.id) : tasks;
  const activeTask = repoTasks.find((t) => t.taskId === activeTaskId) ?? repoTasks[0] ?? null;

  const handleLoadSample = async () => {
    setErrorMessage(null);
    setBusyAction('sample');
    try {
      const res = await fetch('/api/repos/sample', { method: 'POST' });
      const data = (await res.json()) as { repository?: RepositoryAnalysis; error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Failed to load sample repository.');
      await refreshState();
      setSection('analysis');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Sample ingestion failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleConnectGitHub = async (url: string) => {
    setErrorMessage(null);
    setBusyAction('github');
    try {
      const res = await fetch('/api/repos/github', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });
      const data = (await res.json()) as { repository?: RepositoryAnalysis; error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Failed to clone repository.');
      await refreshState();
      setSection('analysis');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'GitHub clone failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleUploadZip = async (file: File) => {
    setErrorMessage(null);
    setBusyAction('upload');
    try {
      const formData = new FormData();
      formData.append('archive', file);
      const res = await fetch('/api/repos/upload', {
        method: 'POST',
        body: formData,
      });
      const data = (await res.json()) as { repository?: RepositoryAnalysis; error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Failed to extract archive.');
      await refreshState();
      setSection('analysis');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Archive extraction failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSelectRepo = async (repoId: string) => {
    setErrorMessage(null);
    const res = await fetch('/api/repos/select', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ repoId }),
    });
    if (res.ok) {
      await refreshState();
    }
  };

  const handleDeleteRepo = async (repoId: string) => {
    setErrorMessage(null);
    const res = await fetch(`/api/repos/${encodeURIComponent(repoId)}`, { method: 'DELETE' });
    if (res.ok) {
      await refreshState();
    }
  };

  const handleGenerateTasks = async (count: number, focusArea: string) => {
    if (!activeRepo) return;
    setErrorMessage(null);
    setBusyAction('generate-tasks');
    try {
      const res = await fetch('/api/tasks/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repoId: activeRepo.id, count, focusArea }),
      });
      const data = (await res.json()) as { tasks?: FeatureTask[]; error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Task generation failed.');
      await refreshState();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Task generation failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSelectTask = (taskId: string) => {
    setActiveTaskId(taskId);
    fetch(`/api/tasks/${encodeURIComponent(taskId)}/select`, { method: 'POST' }).catch(() => {});
  };

  const handleForgeTask = async (taskId: string) => {
    setErrorMessage(null);
    setBusyAction(`forge-${taskId}`);
    try {
      const res = await fetch(`/api/tasks/${encodeURIComponent(taskId)}/forge`, { method: 'POST' });
      const data = (await res.json()) as { task?: FeatureTask; error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Failed to forge implementation and tests.');
      await refreshState();
      setSection('implementation');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Forging failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleValidateTask = async (taskId: string) => {
    setErrorMessage(null);
    setBusyAction(`validate-${taskId}`);
    try {
      const res = await fetch(`/api/tasks/${encodeURIComponent(taskId)}/validate`, { method: 'POST' });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Validation pipeline failed.');
      await refreshState();
      setSection('reports');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Validation failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveSettings = async (next: PlatformSettings) => {
    setErrorMessage(null);
    setBusyAction('settings');
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      });
      const data = (await res.json()) as { settings?: PlatformSettings; error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Failed to save settings.');
      await refreshState();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Settings update failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const activeNav = NAV_ITEMS.find((n) => n.id === section) ?? NAV_ITEMS[0];

  const navigateTo = (next: DashboardSection) => {
    setSection(next);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-[264px] shrink-0 bg-white dark:bg-[#0F1522] border-r border-slate-200 dark:border-slate-800 flex flex-col transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-14 px-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigateTo('overview')}
            className="text-base font-display font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            FeatureForge AI
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Active Repo Selector Summary */}
        {activeRepo && (
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Active Workspace</p>
            <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate mt-0.5">{activeRepo.name}</p>
            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {activeRepo.startingCommitSha.slice(0, 8)} · {activeRepo.languages[0]?.name ?? 'Repo'}
            </p>
          </div>
        )}

        <nav aria-label="Dashboard sections" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item, idx) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {String(idx + 1).padStart(2, '0')}. {item.label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Project Owner & Team Footer Profile */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-3">
          {!avatarFailed ? (
            <img
              src={AVATAR_SRC}
              alt="Shaik Mullasadik"
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
              className="w-9 h-9 rounded-lg object-cover shrink-0 border border-slate-200 dark:border-slate-700"
            />
          ) : (
            <div className="w-9 h-9 rounded-lg bg-sky-700 text-white text-xs font-semibold flex items-center justify-center shrink-0">
              SM
            </div>
          )}
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">Shaik Mullasadik</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">Bharat Innovation</p>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 h-14 px-4 lg:px-8 bg-white/95 dark:bg-[#0F1522]/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
              aria-label="Open navigation menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 truncate">
              <span className="hidden sm:inline font-medium text-slate-700 dark:text-slate-300">FeatureForge AI</span>
              <span className="hidden sm:inline" aria-hidden="true">/</span>
              <span className="font-medium text-slate-900 dark:text-slate-100 truncate">{activeNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => navigateTo('connect')}
              className="px-3.5 py-2 text-xs font-medium rounded-lg bg-sky-700 text-white hover:bg-sky-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              New Workspace
            </button>
          </div>
        </header>

        {/* Active Operation Progress / Error Banners */}
        <main className="flex-1 px-4 lg:px-8 py-6 lg:py-8 max-w-7xl w-full mx-auto space-y-6">
          {busyAction && (
            <div
              role="status"
              className="bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 rounded-lg px-4 py-3 flex items-center gap-3 text-xs text-sky-900 dark:text-sky-200"
            >
              <Activity className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0 animate-spin" aria-hidden="true" />
              <span>
                {busyAction === 'sample' && 'Initializing ledger-kit Git baseline and running static analysis...'}
                {busyAction === 'github' && 'Cloning public GitHub repository into isolated baseline and inspecting Git history...'}
                {busyAction === 'upload' && 'Validating and extracting ZIP archive into isolated workspace...'}
                {busyAction === 'generate-tasks' && 'Synthesizing grounded feature-development tasks from repository context...'}
                {busyAction.startsWith('forge-') && 'Generating reference implementation, feature tests, regression suite, and Harbor package...'}
                {busyAction.startsWith('validate-') && 'Executing 8-stage isolated sandbox validation pipeline (commit, negative check, feature tests, regression tests)...'}
                {busyAction === 'settings' && 'Saving workspace configuration...'}
              </span>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg px-4 py-3 flex items-center justify-between gap-4 text-xs text-rose-800 dark:text-rose-200"
            >
              <span>{errorMessage}</span>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                className="font-medium underline shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {loadingInitial ? (
            <div className="space-y-4">
              <div className="h-44 rounded-xl bg-slate-200/70 dark:bg-slate-800/50 animate-pulse" />
              <div className="h-64 rounded-xl bg-slate-200/70 dark:bg-slate-800/50 animate-pulse" />
            </div>
          ) : (
            <>
              {section === 'overview' && (
                <OverviewSection
                  repositories={repositories}
                  activeRepo={activeRepo}
                  tasks={tasks}
                  activeTask={activeTask}
                  busyAction={busyAction}
                  onNavigate={navigateTo}
                  onLoadSample={handleLoadSample}
                  onSelectTask={handleSelectTask}
                />
              )}
              {section === 'connect' && (
                <ConnectSection
                  repositories={repositories}
                  activeRepoId={activeRepo?.id ?? null}
                  busyAction={busyAction}
                  onConnectGitHub={handleConnectGitHub}
                  onUploadZip={handleUploadZip}
                  onLoadSample={handleLoadSample}
                  onSelectRepo={handleSelectRepo}
                  onDeleteRepo={handleDeleteRepo}
                />
              )}
              {section === 'analysis' && (
                <AnalysisSection repo={activeRepo} onGenerateTasksClick={() => navigateTo('tasks')} />
              )}
              {section === 'tasks' && (
                <TasksSection
                  repo={activeRepo}
                  tasks={tasks}
                  activeTask={activeTask}
                  defaultCount={settings.taskCountPerRun}
                  busyAction={busyAction}
                  onGenerateTasks={handleGenerateTasks}
                  onSelectTask={handleSelectTask}
                  onForgeTask={handleForgeTask}
                />
              )}
              {section === 'implementation' && (
                <ImplementationSection
                  task={activeTask}
                  tasks={repoTasks}
                  busyAction={busyAction}
                  onSelectTask={handleSelectTask}
                  onForgeTask={handleForgeTask}
                  onValidateTask={handleValidateTask}
                />
              )}
              {section === 'testing' && (
                <TestingSection
                  task={activeTask}
                  busyAction={busyAction}
                  onForgeTask={handleForgeTask}
                  onValidateTask={handleValidateTask}
                />
              )}
              {section === 'regression' && (
                <RegressionSection
                  repo={activeRepo}
                  task={activeTask}
                  busyAction={busyAction}
                  onValidateTask={handleValidateTask}
                />
              )}
              {section === 'packages' && (
                <PackagesSection task={activeTask} tasks={repoTasks} onSelectTask={handleSelectTask} />
              )}
              {section === 'reports' && (
                <ReportsSection
                  task={activeTask}
                  tasks={repoTasks}
                  busyAction={busyAction}
                  onSelectTask={handleSelectTask}
                  onValidateTask={handleValidateTask}
                />
              )}
              {section === 'settings' && (
                <SettingsSection
                  settings={settings}
                  theme={theme}
                  busyAction={busyAction}
                  onToggleTheme={setTheme}
                  onSaveSettings={handleSaveSettings}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
