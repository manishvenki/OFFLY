import { ArrowDownToLine, CheckCircle2, RefreshCw, ShieldCheck, WifiOff } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { installTauriUpdate, isTauriRuntime } from '@/lib/platform';
import { useOffly } from '@/store/useOfflyStore';
import { APP_VERSION, GITHUB_RELEASES_URL } from '@/types/offly';

export function UpdateModal() {
  const {
    updateModalOpen,
    setUpdateModalOpen,
    updateState,
    setUpdateState,
    triggerUpdateCheck,
    toast,
  } = useOffly();

  const handleInstall = async () => {
    setUpdateState((prev) => ({ ...prev, downloading: true, progressPercent: 0, error: undefined }));
    try {
      await installTauriUpdate((percent) => {
        setUpdateState((prev) => ({ ...prev, progressPercent: percent }));
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Update installation failed.';
      setUpdateState((prev) => ({ ...prev, downloading: false, error: msg }));
      toast('Update failed', msg, 'error');
    }
  };

  return (
    <Modal
      open={updateModalOpen}
      onClose={() => setUpdateModalOpen(false)}
      title="OFFLY Updates"
      description={`Current version: v${APP_VERSION}`}
      widthClass="max-w-md"
      footer={
        <>
          <button
            type="button"
            disabled={updateState.checking || updateState.downloading}
            onClick={() => void triggerUpdateCheck(false)}
            className="inline-flex items-center gap-1.5 rounded border border-border px-3 py-1.5 text-xs text-text-secondary hover:bg-bg-elevated hover:text-text-primary disabled:opacity-40"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${updateState.checking ? 'animate-spin' : ''}`} />
            Check Again
          </button>
          {updateState.available && isTauriRuntime() ? (
            <button
              type="button"
              disabled={updateState.downloading}
              onClick={() => void handleInstall()}
              className="inline-flex items-center gap-1.5 rounded bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg hover:opacity-90 disabled:opacity-40"
            >
              <ArrowDownToLine className="h-3.5 w-3.5" />
              Update &amp; Restart
            </button>
          ) : (
            <a
              href={GITHUB_RELEASES_URL}
              target="_blank"
              rel="noreferrer"
              className="rounded bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg hover:opacity-90"
            >
              Open Releases
            </a>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-3 text-xs">
        {updateState.checking && (
          <div className="flex items-center gap-2 text-text-secondary">
            <RefreshCw className="h-4 w-4 animate-spin" />
            Checking GitHub Releases for signed updates…
          </div>
        )}

        {!updateState.checking && updateState.offline && (
          <div className="flex items-start gap-2.5 rounded border border-border bg-bg-primary p-3 text-text-secondary">
            <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-text-primary" />
            <div>
              <div className="font-medium text-text-primary">Offline Mode</div>
              <p className="mt-0.5 text-[11px]">
                Updates require internet access. All OFFLY editing, storage, and backup features
                continue working locally.
              </p>
            </div>
          </div>
        )}

        {!updateState.checking && updateState.error && !updateState.offline && (
          <div className="rounded border border-border bg-bg-primary p-3 text-[11px] text-text-secondary">
            {updateState.error}
          </div>
        )}

        {!updateState.checking && updateState.available && (
          <div className="flex flex-col gap-2 rounded border border-border-strong bg-bg-primary p-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-text-primary">
                OFFLY v{updateState.version} available
              </span>
              {updateState.signatureVerified && (
                <span className="inline-flex items-center gap-1 font-mono text-[10px] text-text-secondary">
                  <ShieldCheck className="h-3 w-3" />
                  Signed
                </span>
              )}
            </div>
            {updateState.notes && (
              <p className="whitespace-pre-line text-[11px] text-text-secondary">
                {updateState.notes.slice(0, 400)}
              </p>
            )}
            {updateState.downloading && (
              <div className="mt-2">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-border">
                  <div
                    className="h-full bg-text-primary transition-all"
                    style={{ width: `${updateState.progressPercent}%` }}
                  />
                </div>
                <div className="mt-1 font-mono text-[10px] text-text-muted">
                  Downloading… {updateState.progressPercent}%
                </div>
              </div>
            )}
          </div>
        )}

        {!updateState.checking && !updateState.available && !updateState.error && (
          <div className="flex items-center gap-2 rounded border border-border bg-bg-primary p-3 text-text-secondary">
            <CheckCircle2 className="h-4 w-4 text-text-primary" />
            <span>
              {updateState.notes ?? `You are running the latest version (v${APP_VERSION}).`}
            </span>
          </div>
        )}

        <p className="text-[11px] text-text-muted">
          Updates never interrupt active editing and preserve all local workspace files.
        </p>
      </div>
    </Modal>
  );
}
