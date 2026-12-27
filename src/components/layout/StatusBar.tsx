import { AlertTriangle, Check, Loader2, ShieldAlert, WifiOff } from 'lucide-react';
import { useOffly } from '@/store/useOfflyStore';

export function StatusBar() {
  const {
    workspace,
    activeTab,
    globalSaveStatus,
    recoveryCheckpoints,
    setRecoveryModalOpen,
    isOffline,
  } = useOffly();

  const statusMeta = (() => {
    switch (globalSaveStatus) {
      case 'saving':
        return { label: 'Saving…', icon: Loader2, spin: true };
      case 'editing':
        return { label: 'Editing', icon: null, spin: false };
      case 'saved':
        return { label: 'Saved', icon: Check, spin: false };
      case 'failed':
        return { label: 'Save failed', icon: AlertTriangle, spin: false };
      case 'conflict':
        return { label: 'Conflict detected', icon: ShieldAlert, spin: false };
      case 'recovery':
        return {
          label: `Recovery available (${recoveryCheckpoints.length})`,
          icon: AlertTriangle,
          spin: false,
        };
      default:
        return { label: 'Ready', icon: Check, spin: false };
    }
  })();

  const Icon = statusMeta.icon;

  return (
    <footer className="flex h-6 shrink-0 items-center justify-between border-t border-border bg-bg-secondary px-3 text-[11px] text-text-secondary select-none">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={() => {
            if (recoveryCheckpoints.length > 0) setRecoveryModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 text-text-primary transition hover:opacity-80"
        >
          {Icon && <Icon className={`h-3 w-3 ${statusMeta.spin ? 'animate-spin' : ''}`} />}
          <span>{statusMeta.label}</span>
        </button>

        {activeTab && activeTab.kind !== 'dashboard' && (
          <>
            <span className="h-3 w-px bg-border" />
            <span className="max-w-xs truncate font-mono text-[10px] text-text-muted">
              {activeTab.relativePath}
            </span>
          </>
        )}
      </div>

      <div className="flex items-center gap-3">
        {activeTab?.kind === 'word' && activeTab.meta?.wordCount !== undefined && (
          <span className="font-mono text-[10px] text-text-muted">
            {activeTab.meta.wordCount} words
          </span>
        )}
        {activeTab?.kind === 'sheet' && activeTab.meta?.sheetCount !== undefined && (
          <span className="font-mono text-[10px] text-text-muted">
            {activeTab.meta.sheetCount} sheet(s)
          </span>
        )}
        {activeTab?.kind === 'pdf' && activeTab.meta?.pageCount !== undefined && (
          <span className="font-mono text-[10px] text-text-muted">
            Page {activeTab.meta.currentPage ?? 1} / {activeTab.meta.pageCount}
          </span>
        )}
        {isOffline && (
          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-text-muted">
            <WifiOff className="h-3 w-3" />
            Offline
          </span>
        )}
        {workspace && (
          <span className="hidden max-w-xs truncate font-mono text-[10px] text-text-muted lg:inline">
            {workspace.rootPath}
          </span>
        )}
      </div>
    </footer>
  );
}
