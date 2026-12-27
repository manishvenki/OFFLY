import {
  AlertTriangle,
  Archive,
  Clock,
  FileSpreadsheet,
  FileText,
  FileType2,
  FolderOpen,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { Logo } from '@/components/ui/Logo';
import { formatRelativeTime } from '@/lib/utils';
import { useOffly } from '@/store/useOfflyStore';

export function Dashboard() {
  const {
    workspace,
    explorerTree,
    recentFiles,
    recoveryCheckpoints,
    createNewWordDoc,
    createNewSheetDoc,
    createNewPdfDoc,
    openFileInTab,
    setSidebarSection,
    openSettingsTab,
    setRecoveryModalOpen,
  } = useOffly();

  const fileItems = explorerTree.filter((e) => !e.isDirectory);
  const wordCount = fileItems.filter((e) => e.fileKind === 'word').length;
  const sheetCount = fileItems.filter((e) => e.fileKind === 'sheet').length;
  const pdfCount = fileItems.filter((e) => e.fileKind === 'pdf').length;

  return (
    <div className="h-full w-full overflow-y-auto bg-bg-primary p-6 md:p-8">
      <div className="animate-offly-in mx-auto flex max-w-5xl flex-col gap-6">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 border-b border-border pb-5 sm:flex-row sm:items-end">
          <div>
            <div className="flex items-center gap-2.5">
              <Logo size={26} />
              <h1 className="text-2xl font-semibold tracking-tight text-text-primary">
                {workspace?.name ?? 'OFFLY Workspace'}
              </h1>
            </div>
            <p className="mt-1 font-mono text-[11px] text-text-muted">{workspace?.rootPath}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openSettingsTab('backup')}
              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-bg-card px-3 py-1.5 text-xs text-text-primary transition hover:bg-bg-elevated"
            >
              <Archive className="h-3.5 w-3.5" />
              Backups
            </button>
            <button
              type="button"
              onClick={() => setSidebarSection('explorer')}
              className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg transition hover:opacity-90"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              Explorer
            </button>
          </div>
        </div>

        {/* Recovery Alert */}
        {recoveryCheckpoints.length > 0 && (
          <div className="flex items-center justify-between rounded-md border border-border-strong bg-bg-card px-4 py-3">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-4 w-4 text-text-primary" />
              <div>
                <div className="text-xs font-semibold text-text-primary">
                  Recovery checkpoints available
                </div>
                <div className="text-[11px] text-text-secondary">
                  {recoveryCheckpoints.length} unsaved draft(s) found from a previous session.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setRecoveryModalOpen(true)}
              className="rounded bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg hover:opacity-90"
            >
              Review Recovery
            </button>
          </div>
        )}

        {/* Quick Create Cards */}
        <section>
          <h2 className="mb-3 text-[11px] font-semibold tracking-wider text-text-secondary uppercase">
            Quick Create
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => void createNewWordDoc()}
              className="group flex items-start justify-between rounded-lg border border-border bg-bg-card p-4 text-left transition hover:border-border-strong hover:bg-bg-elevated"
            >
              <div>
                <FileText className="mb-3 h-5 w-5 text-text-primary" />
                <div className="text-sm font-semibold text-text-primary">Word Studio</div>
                <div className="mt-0.5 text-[11px] text-text-secondary">
                  Create rich documents with DOCX &amp; PDF export
                </div>
              </div>
              <Plus className="h-4 w-4 text-text-muted transition group-hover:text-text-primary" />
            </button>

            <button
              type="button"
              onClick={() => void createNewSheetDoc()}
              className="group flex items-start justify-between rounded-lg border border-border bg-bg-card p-4 text-left transition hover:border-border-strong hover:bg-bg-elevated"
            >
              <div>
                <FileSpreadsheet className="mb-3 h-5 w-5 text-text-primary" />
                <div className="text-sm font-semibold text-text-primary">Sheets Studio</div>
                <div className="mt-0.5 text-[11px] text-text-secondary">
                  Univer spreadsheets with formulas &amp; XLSX / CSV
                </div>
              </div>
              <Plus className="h-4 w-4 text-text-muted transition group-hover:text-text-primary" />
            </button>

            <button
              type="button"
              onClick={() => void createNewPdfDoc()}
              className="group flex items-start justify-between rounded-lg border border-border bg-bg-card p-4 text-left transition hover:border-border-strong hover:bg-bg-elevated"
            >
              <div>
                <FileType2 className="mb-3 h-5 w-5 text-text-primary" />
                <div className="text-sm font-semibold text-text-primary">PDF Studio</div>
                <div className="mt-0.5 text-[11px] text-text-secondary">
                  View, search, merge, split, rotate &amp; annotate PDFs
                </div>
              </div>
              <Plus className="h-4 w-4 text-text-muted transition group-hover:text-text-primary" />
            </button>
          </div>
        </section>

        {/* Stats row */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard label="Documents" value={wordCount} />
          <StatCard label="Workbooks" value={sheetCount} />
          <StatCard label="PDF Files" value={pdfCount} />
          <StatCard label="Total Files" value={fileItems.length} />
        </section>

        {/* Recent & Workspace Files */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <section className="rounded-lg border border-border bg-bg-secondary/40 p-4 lg:col-span-7">
            <div className="mb-3 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-text-secondary uppercase">
                <Clock className="h-3.5 w-3.5" />
                Workspace Files
              </span>
              <span className="font-mono text-[10px] text-text-muted">{fileItems.length}</span>
            </div>
            {fileItems.length === 0 ? (
              <p className="py-8 text-center text-xs text-text-muted">
                This workspace is empty. Create a Word document, spreadsheet, or PDF above.
              </p>
            ) : (
              <ul className="flex flex-col gap-1">
                {fileItems.slice(0, 8).map((file) => (
                  <li key={file.relativePath}>
                    <button
                      type="button"
                      onClick={() => void openFileInTab(file.relativePath)}
                      className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left transition hover:bg-bg-elevated"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {file.fileKind === 'sheet' ? (
                          <FileSpreadsheet className="h-4 w-4 shrink-0 text-text-secondary" />
                        ) : file.fileKind === 'pdf' ? (
                          <FileType2 className="h-4 w-4 shrink-0 text-text-secondary" />
                        ) : (
                          <FileText className="h-4 w-4 shrink-0 text-text-secondary" />
                        )}
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-text-primary">
                            {file.name}
                          </div>
                          <div className="truncate font-mono text-[10px] text-text-muted">
                            {file.relativePath}
                          </div>
                        </div>
                      </div>
                      <span className="ml-3 shrink-0 text-[10px] text-text-muted">
                        {formatRelativeTime(file.modifiedAt)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="flex flex-col justify-between rounded-lg border border-border bg-bg-secondary/40 p-4 lg:col-span-5">
            <div>
              <div className="mb-3 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-text-secondary uppercase">
                <ShieldCheck className="h-3.5 w-3.5" />
                Local Privacy
              </div>
              <p className="text-xs leading-relaxed text-text-secondary">
                All files live directly on your computer. SQLite metadata stays isolated inside{' '}
                <code className="rounded bg-bg-card px-1 py-0.5 font-mono text-[10px] text-text-primary">
                  .workspace/workspace.db
                </code>
                . Zero cloud uploads, zero mandatory telemetry.
              </p>
              {recentFiles.length > 0 && (
                <div className="mt-4 border-t border-border pt-3">
                  <div className="mb-1.5 text-[10px] font-semibold tracking-wider text-text-muted uppercase">
                    Recently Opened
                  </div>
                  <div className="flex flex-col gap-1">
                    {recentFiles.slice(0, 3).map((rf) => (
                      <button
                        key={rf.relativePath}
                        type="button"
                        onClick={() => void openFileInTab(rf.relativePath)}
                        className="truncate text-left text-xs text-text-primary hover:underline"
                      >
                        {rf.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="mt-4 border-t border-border pt-3 text-[11px] text-text-muted">
              OFFLY · Less noise. More work.
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-border bg-bg-card px-4 py-3">
      <div className="text-[11px] text-text-muted">{label}</div>
      <div className="mt-1 font-mono text-2xl font-semibold text-text-primary">{value}</div>
    </div>
  );
}
