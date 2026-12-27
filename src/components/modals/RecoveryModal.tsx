import { RotateCcw, Trash2 } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { backend } from '@/lib/backend';
import { formatDateTime } from '@/lib/utils';
import { useOffly } from '@/store/useOfflyStore';
import type { RecoveryCheckpoint } from '@/types/offly';

export function RecoveryModal() {
  const {
    recoveryModalOpen,
    setRecoveryModalOpen,
    recoveryCheckpoints,
    refreshRecovery,
    refreshWorkspaceFiles,
    openFileInTab,
    showError,
    toast,
  } = useOffly();

  const handleRestore = async (cp: RecoveryCheckpoint) => {
    try {
      await backend.writeTextFileAtomic(cp.relativePath, cp.contentText, null);
      await refreshRecovery();
      await refreshWorkspaceFiles();
      await openFileInTab(cp.relativePath);
      toast('Draft restored', cp.relativePath, 'success');
    } catch (err) {
      showError(err);
    }
  };

  const handleDiscard = async (cp: RecoveryCheckpoint) => {
    try {
      await backend.clearRecoveryCheckpoint(cp.relativePath);
      await refreshRecovery();
      toast('Checkpoint discarded', cp.relativePath);
    } catch (err) {
      showError(err);
    }
  };

  return (
    <Modal
      open={recoveryModalOpen}
      onClose={() => setRecoveryModalOpen(false)}
      title="Recovery Checkpoints"
      description="Unsaved local drafts captured automatically before your last save."
      widthClass="max-w-lg"
    >
      {recoveryCheckpoints.length === 0 ? (
        <p className="py-6 text-center text-xs text-text-muted">
          No pending recovery checkpoints. All documents are saved cleanly.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {recoveryCheckpoints.map((cp) => (
            <li
              key={cp.relativePath}
              className="flex items-center justify-between rounded-md border border-border bg-bg-primary p-3"
            >
              <div className="min-w-0">
                <div className="truncate text-xs font-medium text-text-primary">
                  {cp.relativePath}
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-text-muted">
                  Saved {formatDateTime(cp.savedAt)} · {cp.fileKind}
                </div>
              </div>
              <div className="ml-3 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleRestore(cp)}
                  className="inline-flex items-center gap-1 rounded bg-accent px-2.5 py-1 text-[11px] font-medium text-accent-fg hover:opacity-90"
                >
                  <RotateCcw className="h-3 w-3" />
                  Restore
                </button>
                <button
                  type="button"
                  onClick={() => void handleDiscard(cp)}
                  className="rounded border border-border p-1 text-text-muted hover:bg-bg-elevated hover:text-text-primary"
                  title="Discard checkpoint"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
