import { AlertTriangle } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { useOffly } from '@/store/useOfflyStore';

export function ErrorModal() {
  const { activeError, clearError, openSettingsTab } = useOffly();

  return (
    <Modal
      open={!!activeError}
      onClose={clearError}
      title="Action Could Not Be Completed"
      widthClass="max-w-md"
      footer={
        <>
          <button
            type="button"
            onClick={() => {
              clearError();
              openSettingsTab('backup');
            }}
            className="rounded border border-border px-3 py-1.5 text-xs text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
          >
            View Logs
          </button>
          <button
            type="button"
            onClick={clearError}
            className="rounded bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg hover:opacity-90"
          >
            Dismiss
          </button>
        </>
      }
    >
      {activeError && (
        <div className="flex flex-col gap-3">
          <div className="flex items-start gap-2.5 rounded border border-border bg-bg-primary p-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-text-primary" />
            <div>
              <div className="font-mono text-[10px] text-text-muted">{activeError.code}</div>
              <div className="mt-0.5 text-xs font-medium text-text-primary">
                {activeError.message}
              </div>
            </div>
          </div>
          <p className="text-xs text-text-secondary">
            <span className="font-semibold text-text-primary">Recovery suggestion:</span>{' '}
            {activeError.recoveryHint}
          </p>
        </div>
      )}
    </Modal>
  );
}
