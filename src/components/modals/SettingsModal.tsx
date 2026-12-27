import { useEffect, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  FolderCog,
  Info,
  Keyboard,
  Palette,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { backend } from '@/lib/backend';
import { formatBytes, formatDateTime } from '@/lib/utils';
import { useOffly } from '@/store/useOfflyStore';
import {
  APP_VERSION,
  GITHUB_RELEASES_URL,
  GITHUB_REPO_URL,
  type BackupRecord,
  type DiagnosticLogEntry,
  type IntegrityReport,
  type ThemeMode,
} from '@/types/offly';

const TABS = [
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'autosave', label: 'Auto Save', icon: Save },
  { id: 'workspace', label: 'Workspace', icon: FolderCog },
  { id: 'backup', label: 'Storage & Backup', icon: Archive },
  { id: 'shortcuts', label: 'Keyboard Shortcuts', icon: Keyboard },
  { id: 'about', label: 'About', icon: Info },
];

export function SettingsModal() {
  const {
    settingsOpen,
    setSettingsOpen,
    settingsTab,
    openSettingsTab,
    settings,
    updateSettings,
    workspace,
    recentWorkspaces,
    removeRecentWorkspace,
    triggerUpdateCheck,
    showError,
    toast,
  } = useOffly();

  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [integrity, setIntegrity] = useState<IntegrityReport | null>(null);
  const [logs, setLogs] = useState<DiagnosticLogEntry[]>([]);
  const [backupLabel, setBackupLabel] = useState('Manual backup');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!settingsOpen || settingsTab !== 'backup') return;
    (async () => {
      try {
        if (workspace) {
          const [b, l] = await Promise.all([
            backend.listBackups(),
            backend.getDiagnosticLogs(),
          ]);
          setBackups(b);
          setLogs(l.slice(0, 12));
        }
      } catch {
        // ignore if no workspace open
      }
    })();
  }, [settingsOpen, settingsTab, workspace]);

  const handleCreateBackup = async () => {
    if (!workspace) return;
    setBusy(true);
    try {
      const record = await backend.createBackup(settings.backupDirectory, backupLabel);
      setBackups((prev) => [record, ...prev]);
      toast('Backup created', `${record.fileCount} file(s) archived & verified.`, 'success');
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyBackup = async (record: BackupRecord) => {
    try {
      const res = await backend.verifyBackup(record.archivePath, record.sha256);
      toast(
        res.valid ? 'Integrity verified' : 'Checksum mismatch',
        res.message,
        res.valid ? 'success' : 'error',
      );
    } catch (err) {
      showError(err);
    }
  };

  const handleRestoreBackup = async (record: BackupRecord) => {
    if (!workspace) return;
    try {
      const count = await backend.restoreBackup(record.archivePath, workspace.rootPath, true);
      toast('Backup restored', `Restored ${count} file(s).`, 'success');
    } catch (err) {
      showError(err);
    }
  };

  const handleIntegrityCheck = async () => {
    if (!workspace) return;
    try {
      const report = await backend.checkDatabaseIntegrity();
      setIntegrity(report);
      toast('Database healthy', report.message, 'success');
    } catch (err) {
      showError(err);
    }
  };

  return (
    <Modal
      open={settingsOpen}
      onClose={() => setSettingsOpen(false)}
      title="Settings"
      description="Minimal local preferences for OFFLY."
      widthClass="max-w-3xl"
    >
      <div className="flex min-h-[380px] flex-col gap-5 sm:flex-row">
        {/* Left Tabs */}
        <nav className="flex shrink-0 flex-row gap-1 overflow-x-auto sm:w-44 sm:flex-col">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => openSettingsTab(id)}
              className={`flex items-center gap-2 rounded-md px-3 py-2 text-left text-xs transition ${
                settingsTab === id
                  ? 'bg-accent font-medium text-accent-fg'
                  : 'text-text-secondary hover:bg-bg-elevated hover:text-text-primary'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </nav>

        {/* Right Panel */}
        <div className="flex-1 border-t border-border pt-4 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-5">
          {settingsTab === 'appearance' && (
            <div className="flex flex-col gap-4">
              <h3 className="text-sm font-semibold text-text-primary">Appearance</h3>
              <p className="text-xs text-text-secondary">
                Choose OFFLY&apos;s strict monochrome theme.
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(['dark', 'light', 'system'] as ThemeMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => void updateSettings({ theme: mode })}
                    className={`rounded-md border px-3 py-3 text-center text-xs font-medium capitalize transition ${
                      settings.theme === mode
                        ? 'border-text-primary bg-accent text-accent-fg'
                        : 'border-border bg-bg-primary text-text-secondary hover:bg-bg-elevated hover:text-text-primary'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
          )}

          {settingsTab === 'autosave' && (
            <div className="flex flex-col gap-4">
              <h3 className="text-sm font-semibold text-text-primary">Auto Save</h3>
              <label className="flex items-center justify-between rounded-md border border-border bg-bg-primary px-3.5 py-3">
                <div>
                  <div className="text-xs font-medium text-text-primary">Enable Auto Save</div>
                  <div className="text-[11px] text-text-muted">
                    Debounced atomic writes + recovery checkpoints
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.autoSaveEnabled}
                  onChange={(e) => void updateSettings({ autoSaveEnabled: e.target.checked })}
                  className="h-4 w-4 accent-white"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-text-secondary">Save Interval</span>
                <select
                  value={settings.autoSaveIntervalMs}
                  onChange={(e) =>
                    void updateSettings({ autoSaveIntervalMs: Number(e.target.value) })
                  }
                  className="rounded-md border border-border bg-bg-primary px-3 py-2 text-xs text-text-primary outline-none"
                >
                  <option value={800}>Fast (0.8 seconds)</option>
                  <option value={1500}>Balanced (1.5 seconds)</option>
                  <option value={3000}>Relaxed (3 seconds)</option>
                  <option value={10000}>Interval (10 seconds)</option>
                </select>
              </label>
            </div>
          )}

          {settingsTab === 'workspace' && (
            <div className="flex flex-col gap-4">
              <h3 className="text-sm font-semibold text-text-primary">Workspace</h3>
              <label className="flex items-center justify-between rounded-md border border-border bg-bg-primary px-3.5 py-3">
                <div>
                  <div className="text-xs font-medium text-text-primary">
                    Offer to Resume Last Workspace
                  </div>
                  <div className="text-[11px] text-text-muted">
                    Show your previous folder prominently on the welcome screen
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.resumeLastWorkspace}
                  onChange={(e) =>
                    void updateSettings({ resumeLastWorkspace: e.target.checked })
                  }
                  className="h-4 w-4 accent-white"
                />
              </label>

              <div>
                <div className="mb-2 text-xs font-medium text-text-secondary">
                  Recent History ({recentWorkspaces.length})
                </div>
                {recentWorkspaces.length === 0 ? (
                  <p className="text-xs text-text-muted">No recent workspaces saved.</p>
                ) : (
                  <ul className="flex max-h-40 flex-col gap-1.5 overflow-y-auto">
                    {recentWorkspaces.map((w) => (
                      <li
                        key={w.path}
                        className="flex items-center justify-between rounded border border-border bg-bg-primary px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium text-text-primary">{w.name}</div>
                          <div className="truncate font-mono text-[10px] text-text-muted">
                            {w.path}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void removeRecentWorkspace(w.path)}
                          className="ml-2 text-[11px] text-text-muted hover:text-text-primary"
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {settingsTab === 'backup' && (
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-text-primary">Storage &amp; Backup</h3>
                {workspace && (
                  <button
                    type="button"
                    onClick={() => void handleIntegrityCheck()}
                    className="inline-flex items-center gap-1.5 rounded border border-border px-2.5 py-1 text-[11px] text-text-primary hover:bg-bg-elevated"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Check SQLite Integrity
                  </button>
                )}
              </div>

              {integrity && (
                <div className="flex items-center gap-2 rounded border border-border bg-bg-primary px-3 py-2 text-xs text-text-primary">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>
                    {integrity.message} (Schema v{integrity.schemaVersion})
                  </span>
                </div>
              )}

              {workspace ? (
                <>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={backupLabel}
                      onChange={(e) => setBackupLabel(e.target.value)}
                      placeholder="Backup label..."
                      className="flex-1 rounded border border-border bg-bg-primary px-2.5 py-1.5 text-xs text-text-primary outline-none"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleCreateBackup()}
                      className="rounded bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg hover:opacity-90 disabled:opacity-40"
                    >
                      Create Backup
                    </button>
                  </div>

                  <div className="flex max-h-40 flex-col gap-1.5 overflow-y-auto">
                    {backups.length === 0 ? (
                      <p className="py-3 text-xs text-text-muted">No backups created yet.</p>
                    ) : (
                      backups.map((b) => (
                        <div
                          key={b.id}
                          className="flex items-center justify-between rounded border border-border bg-bg-primary px-3 py-2 text-[11px]"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-medium text-text-primary">{b.label}</div>
                            <div className="font-mono text-[10px] text-text-muted">
                              {b.fileCount} files · {formatBytes(b.sizeBytes)} ·{' '}
                              {formatDateTime(b.createdAt)}
                            </div>
                          </div>
                          <div className="ml-2 flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleVerifyBackup(b)}
                              className="rounded border border-border px-2 py-0.5 text-[10px] text-text-secondary hover:text-text-primary"
                            >
                              Verify
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleRestoreBackup(b)}
                              className="rounded border border-border px-2 py-0.5 text-[10px] text-text-primary hover:bg-bg-elevated"
                            >
                              Restore
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {logs.length > 0 && (
                    <div>
                      <div className="mb-1 text-[10px] font-semibold tracking-wider text-text-muted uppercase">
                        Recent Diagnostic Logs (No document content logged)
                      </div>
                      <div className="max-h-24 overflow-y-auto rounded border border-border bg-bg-primary p-2 font-mono text-[10px] text-text-muted">
                        {logs.map((l, i) => (
                          <div key={i} className="truncate">
                            [{l.level}] {l.category}: {l.message}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-xs text-text-muted">
                  Open a workspace to create, verify, or restore local backup archives.
                </p>
              )}
            </div>
          )}

          {settingsTab === 'shortcuts' && (
            <div className="flex flex-col gap-3">
              <h3 className="text-sm font-semibold text-text-primary">Keyboard Shortcuts</h3>
              <div className="divide-y divide-border rounded-md border border-border bg-bg-primary">
                {[
                  ['Ctrl+S', 'Save active document'],
                  ['Ctrl+B', 'Toggle left sidebar'],
                  ['Ctrl+,', 'Open Settings'],
                  ['F11', 'Toggle full-screen editing'],
                  ['Ctrl+C / X / V', 'Copy / Cut / Paste in Explorer'],
                  ['F2', 'Rename selected file or folder'],
                  ['Delete', 'Delete selected item (with confirmation)'],
                  ['Ctrl+F', 'Find in active editor'],
                ].map(([keys, desc]) => (
                  <div key={keys} className="flex items-center justify-between px-3 py-2 text-xs">
                    <span className="text-text-secondary">{desc}</span>
                    <kbd className="rounded border border-border bg-bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-text-primary">
                      {keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          )}

          {settingsTab === 'about' && (
            <div className="flex flex-col gap-4">
              <div>
                <h3 className="text-base font-semibold tracking-wider text-text-primary">OFFLY</h3>
                <p className="text-xs text-text-secondary">Less noise. More work.</p>
              </div>
              <div className="rounded-md border border-border bg-bg-primary p-3 text-xs text-text-secondary">
                <div>
                  Version: <span className="font-mono text-text-primary">v{APP_VERSION}</span>
                </div>
                <div className="mt-1">
                  License: <span className="text-text-primary">MIT License</span>
                </div>
                <div className="mt-1">
                  Engines:{' '}
                  <span className="text-text-primary">
                    Tauri 2 · React 19 · Tiptap · Univer (Apache-2.0) · PDF.js · pdf-lib · SQLite
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void triggerUpdateCheck(false)}
                  className="rounded bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg hover:opacity-90"
                >
                  Check for Updates
                </button>
                <a
                  href={GITHUB_RELEASES_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded border border-border px-3 py-1.5 text-xs text-text-primary hover:bg-bg-elevated"
                >
                  GitHub Releases
                </a>
                <a
                  href={GITHUB_REPO_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded border border-border px-3 py-1.5 text-xs text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
                >
                  Source Repository
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
