import { useState } from 'react';
import {
  ArrowRight,
  Clock,
  FolderOpen,
  FolderPlus,
  HardDrive,
  ShieldCheck,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { Logo } from '@/components/ui/Logo';
import { Modal } from '@/components/ui/Modal';
import { isTauriRuntime, pickFolderDialog } from '@/lib/platform';
import { formatRelativeTime } from '@/lib/utils';
import { useOffly } from '@/store/useOfflyStore';
import { APP_VERSION } from '@/types/offly';

export function WelcomeScreen() {
  const {
    settings,
    recentWorkspaces,
    openWorkspace,
    createWorkspace,
    removeRecentWorkspace,
    openSettingsTab,
  } = useOffly();

  const [createOpen, setCreateOpen] = useState(false);
  const [openFolderModal, setOpenFolderModal] = useState(false);
  const [wsName, setWsName] = useState('OFFLY_Workspace');
  const [parentDir, setParentDir] = useState(
    isTauriRuntime() ? '' : 'C:\\Users\\Documents',
  );
  const [existingPath, setExistingPath] = useState('C:\\Users\\Documents\\My Projects');
  const [includeStarters, setIncludeStarters] = useState(true);
  const [busy, setBusy] = useState(false);

  const lastWorkspace = settings.lastWorkspacePath
    ? recentWorkspaces.find((r) => r.path === settings.lastWorkspacePath) ?? {
        id: 'last',
        name: settings.lastWorkspacePath.replace(/\\/g, '/').split('/').pop() ?? 'Workspace',
        path: settings.lastWorkspacePath,
        lastOpenedAt: '',
      }
    : null;

  const handleOpenExisting = async () => {
    if (isTauriRuntime()) {
      const selected = await pickFolderDialog('Select Existing Workspace Folder');
      if (selected) {
        setBusy(true);
        await openWorkspace(selected);
        setBusy(false);
      }
      return;
    }
    setOpenFolderModal(true);
  };

  const handleConfirmOpenExisting = async () => {
    if (!existingPath.trim()) return;
    setBusy(true);
    await openWorkspace(existingPath.trim());
    setBusy(false);
    setOpenFolderModal(false);
  };

  const handlePickParent = async () => {
    const selected = await pickFolderDialog('Select Parent Directory for New Workspace');
    if (selected) setParentDir(selected);
  };

  const handleCreate = async () => {
    if (!wsName.trim() || !parentDir.trim()) return;
    setBusy(true);
    await createWorkspace(parentDir.trim(), wsName.trim(), includeStarters);
    setBusy(false);
    setCreateOpen(false);
  };

  return (
    <div className="flex h-full w-full flex-col bg-bg-primary text-text-primary">
      {/* Minimal top strip */}
      <div className="flex h-11 items-center justify-between border-b border-border px-5">
        <div className="flex items-center gap-2.5">
          <Logo size={20} showWordmark />
          <span className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-text-muted">
            v{APP_VERSION}
          </span>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-text-secondary">
          <span className="inline-flex items-center gap-1.5">
            <WifiOff className="h-3.5 w-3.5" />
            Offline-First
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5" />
            Local Only
          </span>
          <button
            type="button"
            onClick={() => openSettingsTab('appearance')}
            className="rounded border border-border px-2.5 py-1 text-[11px] text-text-secondary transition hover:bg-bg-secondary hover:text-text-primary"
          >
            Settings
          </button>
        </div>
      </div>

      {/* Main centered workspace launcher */}
      <div className="flex flex-1 items-center justify-center overflow-y-auto p-6">
        <div className="animate-offly-in grid w-full max-w-4xl grid-cols-1 gap-8 md:grid-cols-12">
          {/* Left hero & actions */}
          <div className="flex flex-col justify-center md:col-span-6">
            <Logo size={48} className="mb-5" />
            <h1 className="text-4xl font-semibold tracking-tight text-text-primary">OFFLY</h1>
            <p className="mt-1.5 text-base text-text-secondary">Less noise. More work.</p>
            <p className="mt-4 max-w-sm text-[13px] leading-relaxed text-text-muted">
              Your private, offline-first desktop workspace for documents, spreadsheets, and PDFs.
              Everything stays directly inside folders on your computer.
            </p>

            <div className="mt-7 flex flex-col gap-2.5">
              {lastWorkspace && (
                <button
                  type="button"
                  onClick={() => openWorkspace(lastWorkspace.path)}
                  className="group flex w-full items-center justify-between rounded-md bg-accent px-4 py-3 text-left text-accent-fg transition hover:opacity-90"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">Resume Previous Workspace</div>
                    <div className="truncate text-[11px] opacity-75">{lastWorkspace.path}</div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
                </button>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={() => setCreateOpen(true)}
                className="flex w-full items-center gap-3 rounded-md border border-border bg-bg-card px-4 py-3 text-left transition hover:border-border-strong hover:bg-bg-elevated"
              >
                <FolderPlus className="h-4 w-4 text-text-primary" />
                <div className="flex-1">
                  <div className="text-xs font-semibold text-text-primary">
                    Create New Workspace
                  </div>
                  <div className="text-[11px] text-text-secondary">
                    Initialize Documents, Templates, Attachments &amp; Backups
                  </div>
                </div>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={handleOpenExisting}
                className="flex w-full items-center gap-3 rounded-md border border-border bg-bg-card px-4 py-3 text-left transition hover:border-border-strong hover:bg-bg-elevated"
              >
                <FolderOpen className="h-4 w-4 text-text-primary" />
                <div className="flex-1">
                  <div className="text-xs font-semibold text-text-primary">
                    Open Existing Folder
                  </div>
                  <div className="text-[11px] text-text-secondary">
                    Use any local folder without reorganizing your files
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* Right recent workspaces */}
          <div className="flex flex-col rounded-lg border border-border bg-bg-secondary/50 p-5 md:col-span-6">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
                <Clock className="h-3.5 w-3.5 text-text-secondary" />
                Recent Workspaces
              </div>
              <span className="font-mono text-[10px] text-text-muted">
                {recentWorkspaces.length}
              </span>
            </div>

            {recentWorkspaces.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center rounded-md border border-dashed border-border p-8 text-center">
                <HardDrive className="mb-2.5 h-7 w-7 text-text-muted" />
                <div className="text-xs font-medium text-text-primary">No recent workspaces</div>
                <p className="mt-1 max-w-xs text-[11px] text-text-muted">
                  Create a new OFFLY workspace or open an existing folder to get started.
                </p>
              </div>
            ) : (
              <ul className="flex max-h-80 flex-col gap-1.5 overflow-y-auto pr-1">
                {recentWorkspaces.map((ws) => (
                  <li
                    key={ws.path}
                    className="group flex items-center justify-between rounded-md border border-transparent bg-bg-card px-3 py-2.5 transition hover:border-border hover:bg-bg-elevated"
                  >
                    <button
                      type="button"
                      onClick={() => openWorkspace(ws.path)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="truncate text-xs font-medium text-text-primary">
                        {ws.name}
                      </div>
                      <div className="truncate font-mono text-[10px] text-text-muted">
                        {ws.path}
                      </div>
                    </button>
                    <div className="ml-2 flex items-center gap-2">
                      <span className="text-[10px] text-text-muted">
                        {formatRelativeTime(ws.lastOpenedAt)}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeRecentWorkspace(ws.path)}
                        title="Remove from recent list (keeps folder on disk)"
                        className="rounded p-1 text-text-muted opacity-0 transition hover:bg-bg-primary hover:text-text-primary group-hover:opacity-100"
                        aria-label={`Remove ${ws.name} from recents`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Create Workspace Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create New Workspace"
        description="Creates a dedicated folder with Documents, Templates, Attachments, Backups, and local SQLite indexing."
        footer={
          <>
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-md border border-border px-3 py-1.5 text-xs text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!wsName.trim() || !parentDir.trim() || busy}
              onClick={handleCreate}
              className="rounded-md bg-accent px-3.5 py-1.5 text-xs font-medium text-accent-fg transition hover:opacity-90 disabled:opacity-40"
            >
              Create Workspace
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-text-secondary">Workspace Name</span>
            <input
              type="text"
              value={wsName}
              onChange={(e) => setWsName(e.target.value)}
              placeholder="e.g. Work_Workspace"
              className="rounded-md border border-border bg-bg-primary px-3 py-2 text-xs text-text-primary outline-none focus:border-text-primary"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-text-secondary">Parent Directory</span>
            <div className="flex gap-2">
              <input
                type="text"
                value={parentDir}
                onChange={(e) => setParentDir(e.target.value)}
                placeholder="Choose parent directory..."
                className="flex-1 rounded-md border border-border bg-bg-primary px-3 py-2 font-mono text-xs text-text-primary outline-none focus:border-text-primary"
              />
              {isTauriRuntime() && (
                <button
                  type="button"
                  onClick={handlePickParent}
                  className="rounded-md border border-border px-3 py-2 text-xs text-text-primary hover:bg-bg-elevated"
                >
                  Browse
                </button>
              )}
            </div>
          </label>
          <label className="flex items-center gap-2 text-xs text-text-secondary">
            <input
              type="checkbox"
              checked={includeStarters}
              onChange={(e) => setIncludeStarters(e.target.checked)}
              className="accent-white"
            />
            Include starter templates (Welcome Doc, Report, Invoice, Budget Sheet, Product Brief PDF)
          </label>
          <div className="rounded-md border border-border bg-bg-secondary p-3 font-mono text-[10px] text-text-muted">
            Destination: {parentDir.replace(/[\\/]+$/, '')}\\{wsName.trim() || 'Workspace'}
          </div>
        </div>
      </Modal>

      {/* Open Existing Folder Modal (browser fallback when native OS picker is unavailable) */}
      <Modal
        open={openFolderModal}
        onClose={() => setOpenFolderModal(false)}
        title="Open Existing Folder"
        description="Enter a folder path to mount as your workspace root. Existing files will not be reorganized."
        footer={
          <>
            <button
              type="button"
              onClick={() => setOpenFolderModal(false)}
              className="rounded-md border border-border px-3 py-1.5 text-xs text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!existingPath.trim() || busy}
              onClick={handleConfirmOpenExisting}
              className="rounded-md bg-accent px-3.5 py-1.5 text-xs font-medium text-accent-fg transition hover:opacity-90 disabled:opacity-40"
            >
              Open Folder
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <input
            type="text"
            value={existingPath}
            onChange={(e) => setExistingPath(e.target.value)}
            placeholder="C:\Users\Documents\MyFolder"
            className="rounded-md border border-border bg-bg-primary px-3 py-2 font-mono text-xs text-text-primary outline-none focus:border-text-primary"
          />
          <p className="text-[11px] text-text-muted">
            In the installed Windows desktop app (Tauri 2), this opens the native Windows folder
            picker dialog.
          </p>
        </div>
      </Modal>
    </div>
  );
}
