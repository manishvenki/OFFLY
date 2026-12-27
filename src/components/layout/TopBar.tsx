import { useEffect, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  Maximize2,
  Minimize2,
  PanelLeft,
  Settings,
  X,
} from 'lucide-react';
import { Logo } from '@/components/ui/Logo';
import { isTauriRuntime } from '@/lib/platform';
import { useOffly } from '@/store/useOfflyStore';

interface MenuOption {
  label: string;
  shortcut?: string;
  action: () => void;
  dividerAfter?: boolean;
}

export function TopBar() {
  const {
    workspace,
    closeWorkspace,
    createNewWordDoc,
    createNewSheetDoc,
    createNewPdfDoc,
    requestSaveActive,
    openSettingsTab,
    sidebarCollapsed,
    setSidebarCollapsed,
    fullscreenEditing,
    setFullscreenEditing,
    resolvedTheme,
    updateSettings,
    setRecoveryModalOpen,
    triggerUpdateCheck,
    updateState,
    setUpdateModalOpen,
    openDashboardTab,
    toast,
  } = useOffly();

  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('mousedown', onOutside);
    return () => window.removeEventListener('mousedown', onOutside);
  }, []);

  const menus: Record<string, MenuOption[]> = {
    File: [
      { label: 'New Word Document', action: () => void createNewWordDoc() },
      { label: 'New Spreadsheet', action: () => void createNewSheetDoc() },
      { label: 'New PDF Document', action: () => void createNewPdfDoc(), dividerAfter: true },
      { label: 'Save Active', shortcut: 'Ctrl+S', action: requestSaveActive },
      { label: 'Dashboard', action: openDashboardTab, dividerAfter: true },
      { label: 'Close Workspace', action: () => void closeWorkspace() },
    ],
    Edit: [
      { label: 'Undo', shortcut: 'Ctrl+Z', action: () => document.execCommand('undo') },
      { label: 'Redo', shortcut: 'Ctrl+Y', action: () => document.execCommand('redo'), dividerAfter: true },
      { label: 'Cut', shortcut: 'Ctrl+X', action: () => document.execCommand('cut') },
      { label: 'Copy', shortcut: 'Ctrl+C', action: () => document.execCommand('copy') },
      { label: 'Paste', shortcut: 'Ctrl+V', action: () => toast('Paste', 'Use Ctrl+V inside the active editor.') },
    ],
    View: [
      {
        label: sidebarCollapsed ? 'Show Sidebar' : 'Hide Sidebar',
        shortcut: 'Ctrl+B',
        action: () => setSidebarCollapsed(!sidebarCollapsed),
      },
      {
        label: fullscreenEditing ? 'Exit Full-Screen' : 'Full-Screen Editing',
        shortcut: 'F11',
        action: () => setFullscreenEditing(!fullscreenEditing),
        dividerAfter: true,
      },
      {
        label: resolvedTheme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme',
        action: () => void updateSettings({ theme: resolvedTheme === 'dark' ? 'light' : 'dark' }),
      },
    ],
    Tools: [
      { label: 'Recovery Checkpoints', action: () => setRecoveryModalOpen(true) },
      { label: 'Storage & Backups', action: () => openSettingsTab('backup') },
      { label: 'Keyboard Shortcuts', action: () => openSettingsTab('shortcuts'), dividerAfter: true },
      { label: 'Check for Updates', action: () => void triggerUpdateCheck(false) },
    ],
  };

  const handleWindowAction = async (action: 'min' | 'max' | 'close') => {
    if (!isTauriRuntime()) return;
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    const win = getCurrentWindow();
    if (action === 'min') await win.minimize();
    if (action === 'max') await win.toggleMaximize();
    if (action === 'close') await win.close();
  };

  return (
    <header className="flex h-10 shrink-0 items-center justify-between border-b border-border bg-bg-secondary px-2 select-none">
      {/* Left: Brand + Menus */}
      <div className="flex items-center gap-1" ref={menuRef}>
        <button
          type="button"
          onClick={openDashboardTab}
          className="flex items-center gap-2 rounded px-2 py-1 hover:bg-bg-elevated"
          title="Return to Dashboard"
        >
          <Logo size={18} showWordmark />
        </button>

        <span className="mx-1 h-4 w-px bg-border" />

        <nav className="flex items-center" aria-label="Application menu">
          {Object.entries(menus).map(([menuName, options]) => (
            <div key={menuName} className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === menuName ? null : menuName)}
                className={`rounded px-2.5 py-1 text-[12px] transition ${
                  openMenu === menuName
                    ? 'bg-bg-elevated text-text-primary'
                    : 'text-text-secondary hover:bg-bg-elevated hover:text-text-primary'
                }`}
              >
                {menuName}
              </button>
              {openMenu === menuName && (
                <div className="animate-offly-in absolute top-full left-0 z-50 mt-1 w-56 rounded-md border border-border bg-bg-card p-1 shadow-xl">
                  {options.map((opt) => (
                    <div key={opt.label}>
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenu(null);
                          opt.action();
                        }}
                        className="flex w-full items-center justify-between rounded px-2.5 py-1.5 text-left text-[12px] text-text-primary transition hover:bg-bg-elevated"
                      >
                        <span>{opt.label}</span>
                        {opt.shortcut && (
                          <span className="font-mono text-[10px] text-text-muted">
                            {opt.shortcut}
                          </span>
                        )}
                      </button>
                      {opt.dividerAfter && <div className="my-1 h-px bg-border" />}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
          <button
            type="button"
            onClick={() => openSettingsTab('appearance')}
            className="rounded px-2.5 py-1 text-[12px] text-text-secondary transition hover:bg-bg-elevated hover:text-text-primary"
          >
            Settings
          </button>
        </nav>
      </div>

      {/* Center: Workspace name */}
      <div className="hidden max-w-xs truncate font-mono text-[11px] text-text-muted md:block">
        {workspace?.name ?? 'OFFLY'}
      </div>

      {/* Right: Quick controls & Tauri window controls */}
      <div className="flex items-center gap-1">
        {updateState.available && (
          <button
            type="button"
            onClick={() => setUpdateModalOpen(true)}
            className="mr-1 inline-flex items-center gap-1.5 rounded border border-border bg-bg-card px-2 py-0.5 text-[11px] text-text-primary transition hover:bg-bg-elevated"
          >
            <ArrowDownToLine className="h-3 w-3" />
            v{updateState.version}
          </button>
        )}

        <button
          type="button"
          onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
          title="Toggle Sidebar (Ctrl+B)"
          className="rounded p-1.5 text-text-secondary transition hover:bg-bg-elevated hover:text-text-primary"
          aria-label="Toggle sidebar"
        >
          <PanelLeft className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setFullscreenEditing(!fullscreenEditing)}
          title="Full-Screen Editing (F11)"
          className="rounded p-1.5 text-text-secondary transition hover:bg-bg-elevated hover:text-text-primary"
          aria-label="Toggle fullscreen editing"
        >
          {fullscreenEditing ? (
            <Minimize2 className="h-3.5 w-3.5" />
          ) : (
            <Maximize2 className="h-3.5 w-3.5" />
          )}
        </button>
        <button
          type="button"
          onClick={() => openSettingsTab('appearance')}
          title="Settings (Ctrl+,)"
          className="rounded p-1.5 text-text-secondary transition hover:bg-bg-elevated hover:text-text-primary"
          aria-label="Open settings"
        >
          <Settings className="h-3.5 w-3.5" />
        </button>

        {isTauriRuntime() && (
          <>
            <span className="mx-1 h-4 w-px bg-border" />
            <button
              type="button"
              onClick={() => void handleWindowAction('min')}
              className="rounded p-1.5 text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
              aria-label="Minimize window"
            >
              <span className="block h-px w-2.5 bg-current" />
            </button>
            <button
              type="button"
              onClick={() => void handleWindowAction('max')}
              className="rounded p-1.5 text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
              aria-label="Maximize window"
            >
              <Maximize2 className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => void handleWindowAction('close')}
              className="rounded p-1.5 text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
              aria-label="Close window"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </>
        )}
      </div>
    </header>
  );
}
