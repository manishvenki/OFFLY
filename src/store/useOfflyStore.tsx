import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { backend } from '@/lib/backend';
import { normalizeError } from '@/lib/errors';
import { checkForUpdates } from '@/lib/platform';
import { baseName, classifyFileKind } from '@/lib/utils';
import { seedStarterTemplates } from '@/lib/workspaceSeed';
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type DocumentTab,
  type FileEntry,
  type OfflyErrorPayload,
  type RecentFile,
  type RecentWorkspace,
  type RecoveryCheckpoint,
  type SaveStatus,
  type SidebarSection,
  type ToastItem,
  type UpdateState,
  type WorkspaceInfo,
} from '@/types/offly';

export interface OfflyContextValue {
  // Boot & Theme
  booting: boolean;
  resolvedTheme: 'dark' | 'light';
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;

  // Workspace
  workspace: WorkspaceInfo | null;
  recentWorkspaces: RecentWorkspace[];
  openWorkspace: (path: string) => Promise<void>;
  createWorkspace: (parentDir: string, name: string, includeStarters?: boolean) => Promise<void>;
  closeWorkspace: () => Promise<void>;
  removeRecentWorkspace: (path: string) => Promise<void>;
  scaffoldWorkspace: () => Promise<void>;

  // Files & Navigation
  sidebarSection: SidebarSection;
  setSidebarSection: (section: SidebarSection) => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (v: boolean) => void;
  sidebarWidth: number;
  setSidebarWidth: (w: number) => void;
  explorerTree: FileEntry[];
  recentFiles: RecentFile[];
  refreshWorkspaceFiles: () => Promise<void>;

  // Tabs
  tabs: DocumentTab[];
  activeTabId: string | null;
  activeTab: DocumentTab | null;
  openFileInTab: (relativePath: string) => Promise<void>;
  openDashboardTab: () => void;
  setActiveTab: (id: string) => void;
  closeTab: (id: string) => void;
  updateTabState: (id: string, patch: Partial<DocumentTab>) => void;
  renameOpenTab: (oldPath: string, newPath: string) => void;

  // Quick Create
  createNewWordDoc: (folder?: string, name?: string) => Promise<void>;
  createNewSheetDoc: (folder?: string, name?: string) => Promise<void>;
  createNewPdfDoc: (folder?: string, name?: string) => Promise<void>;

  // Recovery & Errors & Toasts
  recoveryCheckpoints: RecoveryCheckpoint[];
  refreshRecovery: () => Promise<void>;
  activeError: OfflyErrorPayload | null;
  showError: (err: unknown) => void;
  clearError: () => void;
  toasts: ToastItem[];
  toast: (title: string, message?: string, variant?: ToastItem['variant']) => void;
  dismissToast: (id: string) => void;

  // Modals & UI modes
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  settingsTab: string;
  openSettingsTab: (tab: string) => void;
  recoveryModalOpen: boolean;
  setRecoveryModalOpen: (open: boolean) => void;
  updateModalOpen: boolean;
  setUpdateModalOpen: (open: boolean) => void;
  fullscreenEditing: boolean;
  setFullscreenEditing: (v: boolean) => void;
  isOffline: boolean;

  // Updater
  updateState: UpdateState;
  setUpdateState: React.Dispatch<React.SetStateAction<UpdateState>>;
  triggerUpdateCheck: (silent?: boolean) => Promise<void>;

  // Global status bar helper
  globalSaveStatus: SaveStatus;
  saveTriggerCounter: number;
  requestSaveActive: () => void;
}

const OfflyContext = createContext<OfflyContextValue | null>(null);

const DASHBOARD_TAB: DocumentTab = {
  id: '__dashboard__',
  relativePath: '',
  title: 'Dashboard',
  kind: 'dashboard',
  dirty: false,
  saveStatus: 'idle',
};

export function OfflyProvider({ children }: { children: React.ReactNode }) {
  const [booting, setBooting] = useState(true);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [recentWorkspaces, setRecentWorkspaces] = useState<RecentWorkspace[]>([]);
  const [workspace, setWorkspace] = useState<WorkspaceInfo | null>(null);
  const [sidebarSection, setSidebarSection] = useState<SidebarSection>('explorer');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(256);
  const [explorerTree, setExplorerTree] = useState<FileEntry[]>([]);
  const [recentFiles, setRecentFiles] = useState<RecentFile[]>([]);
  const [tabs, setTabs] = useState<DocumentTab[]>([DASHBOARD_TAB]);
  const [activeTabId, setActiveTabId] = useState<string | null>('__dashboard__');
  const [recoveryCheckpoints, setRecoveryCheckpoints] = useState<RecoveryCheckpoint[]>([]);
  const [activeError, setActiveError] = useState<OfflyErrorPayload | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState('appearance');
  const [recoveryModalOpen, setRecoveryModalOpen] = useState(false);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [fullscreenEditing, setFullscreenEditing] = useState(false);
  const [saveTriggerCounter, setSaveTriggerCounter] = useState(0);
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );
  const [updateState, setUpdateState] = useState<UpdateState>({
    checking: false,
    available: false,
    downloading: false,
    progressPercent: 0,
  });

  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : true,
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (title: string, message?: string, variant: ToastItem['variant'] = 'default') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-4), { id, title, message, variant, durationMs: 3600 }]);
      setTimeout(() => dismissToast(id), 3600);
    },
    [dismissToast],
  );

  const showError = useCallback(
    (err: unknown) => {
      const payload = normalizeError(err);
      setActiveError(payload);
      toast(payload.code.replace(/_/g, ' '), payload.message, 'error');
    },
    [toast],
  );

  const clearError = useCallback(() => setActiveError(null), []);

  // Theme resolution
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const resolvedTheme: 'dark' | 'light' =
    settings.theme === 'system' ? (systemDark ? 'dark' : 'light') : settings.theme;

  useEffect(() => {
    const html = document.documentElement;
    html.classList.remove('dark', 'light');
    html.classList.add(resolvedTheme);
  }, [resolvedTheme]);

  // Network awareness
  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Initial boot
  const bootedRef = useRef(false);
  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;
    (async () => {
      try {
        const state = await backend.getAppState();
        setSettings(state.settings);
        setRecentWorkspaces(state.recentWorkspaces);
      } catch (err) {
        console.error('Failed to load initial app state:', err);
      } finally {
        setTimeout(() => setBooting(false), 620);
      }
    })();
  }, []);

  const refreshWorkspaceFiles = useCallback(async () => {
    try {
      const [tree, recents] = await Promise.all([
        backend.getWorkspaceTree(),
        backend.listRecentFiles(),
      ]);
      setExplorerTree(tree);
      setRecentFiles(recents);
    } catch (err) {
      showError(err);
    }
  }, [showError]);

  const refreshRecovery = useCallback(async () => {
    try {
      const items = await backend.listRecoveryCheckpoints();
      setRecoveryCheckpoints(items);
    } catch {
      // ignore if workspace closed
    }
  }, []);

  const updateSettings = useCallback(
    async (patch: Partial<AppSettings>) => {
      const next = { ...settings, ...patch };
      setSettings(next);
      try {
        const persisted = await backend.saveAppSettings(next);
        setRecentWorkspaces(persisted.recentWorkspaces);
      } catch (err) {
        showError(err);
      }
    },
    [settings, showError],
  );

  const openWorkspace = useCallback(
    async (path: string) => {
      try {
        const info = await backend.openWorkspace(path);
        const state = await backend.getAppState();
        setRecentWorkspaces(state.recentWorkspaces);
        setSettings(state.settings);
        setWorkspace(info);
        setTabs([DASHBOARD_TAB]);
        setActiveTabId('__dashboard__');
        setSidebarSection('explorer');
        const [tree, recents, checkpoints] = await Promise.all([
          backend.getWorkspaceTree(),
          backend.listRecentFiles(),
          backend.listRecoveryCheckpoints(),
        ]);
        setExplorerTree(tree);
        setRecentFiles(recents);
        setRecoveryCheckpoints(checkpoints);
        toast('Workspace opened', info.name, 'success');
        if (checkpoints.length > 0) {
          toast(
            'Recovery available',
            `${checkpoints.length} unsaved checkpoint(s) found.`,
            'warning',
          );
        }
      } catch (err) {
        showError(err);
      }
    },
    [showError, toast],
  );

  const createWorkspace = useCallback(
    async (parentDir: string, name: string, includeStarters = true) => {
      try {
        const info = await backend.createWorkspace(parentDir, name);
        if (includeStarters) {
          await seedStarterTemplates();
        }
        const state = await backend.getAppState();
        setRecentWorkspaces(state.recentWorkspaces);
        setSettings(state.settings);
        setWorkspace(info);
        setTabs([DASHBOARD_TAB]);
        setActiveTabId('__dashboard__');
        setSidebarSection('explorer');
        const [tree, recents] = await Promise.all([
          backend.getWorkspaceTree(),
          backend.listRecentFiles(),
        ]);
        setExplorerTree(tree);
        setRecentFiles(recents);
        setRecoveryCheckpoints([]);
        toast('Workspace created', info.rootPath, 'success');
      } catch (err) {
        showError(err);
      }
    },
    [showError, toast],
  );

  const closeWorkspace = useCallback(async () => {
    await backend.closeWorkspace();
    setWorkspace(null);
    setTabs([DASHBOARD_TAB]);
    setActiveTabId('__dashboard__');
    setExplorerTree([]);
    setRecentFiles([]);
    setRecoveryCheckpoints([]);
    setFullscreenEditing(false);
  }, []);

  const removeRecentWorkspace = useCallback(
    async (path: string) => {
      try {
        const state = await backend.removeRecentWorkspace(path);
        setRecentWorkspaces(state.recentWorkspaces);
        setSettings(state.settings);
        toast('Removed from recents', 'Original folder was kept on disk.');
      } catch (err) {
        showError(err);
      }
    },
    [showError, toast],
  );

  const scaffoldWorkspace = useCallback(async () => {
    try {
      const info = await backend.scaffoldWorkspaceFolders();
      setWorkspace(info);
      await refreshWorkspaceFiles();
      toast('Folders initialized', 'Documents, Templates, Attachments, and Backups ready.', 'success');
    } catch (err) {
      showError(err);
    }
  }, [refreshWorkspaceFiles, showError, toast]);

  const openFileInTab = useCallback(
    async (relativePath: string) => {
      const existing = tabs.find((t) => t.relativePath === relativePath);
      if (existing) {
        setActiveTabId(existing.id);
        return;
      }
      const kind = classifyFileKind(relativePath);
      if (kind !== 'word' && kind !== 'sheet' && kind !== 'pdf') {
        toast('Unsupported preview', `Cannot open "${baseName(relativePath)}" inside a studio.`, 'warning');
        return;
      }
      const id = `tab-${relativePath}`;
      const newTab: DocumentTab = {
        id,
        relativePath,
        title: baseName(relativePath),
        kind,
        dirty: false,
        saveStatus: 'saved',
      };
      setTabs((prev) => [...prev, newTab]);
      setActiveTabId(id);
      try {
        await backend.recordRecentFile(relativePath, baseName(relativePath), kind);
        const recents = await backend.listRecentFiles();
        setRecentFiles(recents);
      } catch {
        // non-fatal
      }
    },
    [tabs, toast],
  );

  const openDashboardTab = useCallback(() => {
    setTabs((prev) => (prev.some((t) => t.id === '__dashboard__') ? prev : [DASHBOARD_TAB, ...prev]));
    setActiveTabId('__dashboard__');
  }, []);

  const closeTab = useCallback(
    (id: string) => {
      setTabs((prev) => {
        const next = prev.filter((t) => t.id !== id);
        if (next.length === 0) {
          setActiveTabId('__dashboard__');
          return [DASHBOARD_TAB];
        }
        if (activeTabId === id) {
          setActiveTabId(next[next.length - 1]!.id);
        }
        return next;
      });
    },
    [activeTabId],
  );

  const updateTabState = useCallback((id: string, patch: Partial<DocumentTab>) => {
    setTabs((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }, []);

  const renameOpenTab = useCallback((oldPath: string, newPath: string) => {
    setTabs((prev) =>
      prev.map((t) =>
        t.relativePath === oldPath
          ? { ...t, relativePath: newPath, title: baseName(newPath) }
          : t,
      ),
    );
  }, []);

  const uniqueFileName = useCallback(
    (folder: string, stem: string, ext: string) => {
      const taken = new Set(explorerTree.map((e) => e.relativePath.toLowerCase()));
      for (let i = 0; i < 500; i++) {
        const name = i === 0 ? `${stem}.${ext}` : `${stem} ${i + 1}.${ext}`;
        const rel = folder ? `${folder}/${name}` : name;
        if (!taken.has(rel.toLowerCase())) return { rel, name };
      }
      return { rel: `${folder}/${stem}-${Date.now()}.${ext}`, name: `${stem}.${ext}` };
    },
    [explorerTree],
  );

  const createNewWordDoc = useCallback(
    async (folder = 'Documents/Word', customName?: string) => {
      try {
        const target = customName
          ? { rel: `${folder}/${customName.endsWith('.html') ? customName : `${customName}.html`}` }
          : uniqueFileName(folder, 'Untitled Document', 'html');
        await backend.createFile(target.rel, '<h1>Untitled Document</h1><p></p>');
        await refreshWorkspaceFiles();
        await openFileInTab(target.rel);
        toast('Document created', baseName(target.rel), 'success');
      } catch (err) {
        showError(err);
      }
    },
    [openFileInTab, refreshWorkspaceFiles, showError, toast, uniqueFileName],
  );

  const createNewSheetDoc = useCallback(
    async (folder = 'Documents/Sheets', customName?: string) => {
      try {
        const target = customName
          ? {
              rel: `${folder}/${customName.endsWith('.offlysheet') ? customName : `${customName}.offlysheet`}`,
            }
          : uniqueFileName(folder, 'Untitled Workbook', 'offlysheet');
        const wb = {
          id: `wb-${Date.now()}`,
          name: baseName(target.rel).replace(/\.offlysheet$/i, ''),
          sheets: [{ name: 'Sheet1', rows: {} }],
        };
        await backend.createFile(target.rel, JSON.stringify(wb, null, 2));
        await refreshWorkspaceFiles();
        await openFileInTab(target.rel);
        toast('Workbook created', baseName(target.rel), 'success');
      } catch (err) {
        showError(err);
      }
    },
    [openFileInTab, refreshWorkspaceFiles, showError, toast, uniqueFileName],
  );

  const createNewPdfDoc = useCallback(
    async (folder = 'Documents/PDF', customName?: string) => {
      try {
        const { createPdfFromText } = await import('@/lib/pdfCodec');
        const { bytesToBase64 } = await import('@/lib/utils');
        const target = customName
          ? { rel: `${folder}/${customName.endsWith('.pdf') ? customName : `${customName}.pdf`}` }
          : uniqueFileName(folder, 'New PDF Document', 'pdf');
        const title = baseName(target.rel).replace(/\.pdf$/i, '');
        const bytes = await createPdfFromText(title, [
          'Created locally with OFFLY PDF Studio.',
          'Use the toolbar to rotate pages, extract pages, split, merge, annotate, search, or print.',
        ]);
        await backend.writeBinaryFileAtomic(target.rel, bytesToBase64(bytes), null);
        await refreshWorkspaceFiles();
        await openFileInTab(target.rel);
        toast('PDF created', baseName(target.rel), 'success');
      } catch (err) {
        showError(err);
      }
    },
    [openFileInTab, refreshWorkspaceFiles, showError, toast, uniqueFileName],
  );

  const openSettingsTab = useCallback((tab: string) => {
    setSettingsTab(tab);
    setSettingsOpen(true);
  }, []);

  const triggerUpdateCheck = useCallback(
    async (silent = false) => {
      setUpdateState((prev) => ({ ...prev, checking: true, error: undefined }));
      const next = await checkForUpdates();
      setUpdateState(next);
      if (!silent) {
        setUpdateModalOpen(true);
      } else if (next.available) {
        toast('Update available', `OFFLY v${next.version} is ready to review.`, 'default');
      }
    },
    [toast],
  );

  const requestSaveActive = useCallback(() => {
    setSaveTriggerCounter((c) => c + 1);
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && !e.shiftKey) {
        e.preventDefault();
        requestSaveActive();
      } else if ((e.ctrlKey || e.metaKey) && e.key === ',') {
        e.preventDefault();
        setSettingsOpen((o) => !o);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setSidebarCollapsed((c) => !c);
      } else if (e.key === 'F11') {
        e.preventDefault();
        setFullscreenEditing((f) => !f);
      } else if (e.key === 'Escape' && fullscreenEditing) {
        setFullscreenEditing(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fullscreenEditing, requestSaveActive]);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? tabs[0] ?? null,
    [tabs, activeTabId],
  );

  const globalSaveStatus: SaveStatus = useMemo(() => {
    if (tabs.some((t) => t.saveStatus === 'conflict')) return 'conflict';
    if (tabs.some((t) => t.saveStatus === 'failed')) return 'failed';
    if (tabs.some((t) => t.saveStatus === 'saving')) return 'saving';
    if (tabs.some((t) => t.saveStatus === 'editing')) return 'editing';
    if (recoveryCheckpoints.length > 0) return 'recovery';
    if (activeTab?.kind !== 'dashboard') return activeTab?.saveStatus ?? 'saved';
    return 'idle';
  }, [activeTab, recoveryCheckpoints.length, tabs]);

  const value: OfflyContextValue = {
    booting,
    resolvedTheme,
    settings,
    updateSettings,
    workspace,
    recentWorkspaces,
    openWorkspace,
    createWorkspace,
    closeWorkspace,
    removeRecentWorkspace,
    scaffoldWorkspace,
    sidebarSection,
    setSidebarSection,
    sidebarCollapsed,
    setSidebarCollapsed,
    sidebarWidth,
    setSidebarWidth,
    explorerTree,
    recentFiles,
    refreshWorkspaceFiles,
    tabs,
    activeTabId,
    activeTab,
    openFileInTab,
    openDashboardTab,
    setActiveTab: setActiveTabId,
    closeTab,
    updateTabState,
    renameOpenTab,
    createNewWordDoc,
    createNewSheetDoc,
    createNewPdfDoc,
    recoveryCheckpoints,
    refreshRecovery,
    activeError,
    showError,
    clearError,
    toasts,
    toast,
    dismissToast,
    settingsOpen,
    setSettingsOpen,
    settingsTab,
    openSettingsTab,
    recoveryModalOpen,
    setRecoveryModalOpen,
    updateModalOpen,
    setUpdateModalOpen,
    fullscreenEditing,
    setFullscreenEditing,
    isOffline,
    updateState,
    setUpdateState,
    triggerUpdateCheck,
    globalSaveStatus,
    saveTriggerCounter,
    requestSaveActive,
  };

  return <OfflyContext.Provider value={value}>{children}</OfflyContext.Provider>;
}

export function useOffly(): OfflyContextValue {
  const ctx = useContext(OfflyContext);
  if (!ctx) throw new Error('useOffly must be used inside OfflyProvider');
  return ctx;
}
