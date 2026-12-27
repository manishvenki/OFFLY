import React, { useRef } from 'react';
import {
  Clock,
  FileSpreadsheet,
  FileText,
  FileType2,
  FolderKanban,
  FolderPlus,
  Plus,
} from 'lucide-react';
import { FileExplorer } from '@/components/explorer/FileExplorer';
import { cn, formatRelativeTime } from '@/lib/utils';
import { useOffly } from '@/store/useOfflyStore';
import type { SidebarSection } from '@/types/offly';

const NAV_ITEMS: Array<{ id: SidebarSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'explorer', label: 'Explorer', icon: FolderKanban },
  { id: 'word', label: 'Word', icon: FileText },
  { id: 'sheets', label: 'Sheets', icon: FileSpreadsheet },
  { id: 'pdf', label: 'PDF', icon: FileType2 },
  { id: 'recent', label: 'Recent', icon: Clock },
];

export function Sidebar() {
  const {
    sidebarSection,
    setSidebarSection,
    sidebarWidth,
    setSidebarWidth,
    sidebarCollapsed,
    fullscreenEditing,
    explorerTree,
    recentFiles,
    openFileInTab,
    createNewWordDoc,
    createNewSheetDoc,
    createNewPdfDoc,
    workspace,
    scaffoldWorkspace,
  } = useOffly();

  const draggingRef = useRef(false);

  if (sidebarCollapsed || fullscreenEditing) return null;

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    draggingRef.current = true;
    const startX = e.clientX;
    const startW = sidebarWidth;
    const onMove = (ev: MouseEvent) => {
      if (!draggingRef.current) return;
      const next = Math.max(210, Math.min(440, startW + (ev.clientX - startX)));
      setSidebarWidth(next);
    };
    const onUp = () => {
      draggingRef.current = false;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const wordFiles = explorerTree.filter((e) => !e.isDirectory && e.fileKind === 'word');
  const sheetFiles = explorerTree.filter((e) => !e.isDirectory && e.fileKind === 'sheet');
  const pdfFiles = explorerTree.filter((e) => !e.isDirectory && e.fileKind === 'pdf');

  return (
    <aside
      className="relative flex h-full shrink-0 border-r border-border bg-bg-secondary"
      style={{ width: `${sidebarWidth + 44}px` }}
    >
      {/* Icon Rail */}
      <div className="flex w-11 shrink-0 flex-col items-center gap-1 border-r border-border bg-bg-primary py-2">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setSidebarSection(id)}
            title={label}
            aria-label={label}
            className={cn(
              'relative flex h-8 w-8 items-center justify-center rounded-md transition',
              sidebarSection === id
                ? 'bg-bg-elevated text-text-primary'
                : 'text-text-muted hover:bg-bg-secondary hover:text-text-primary',
            )}
          >
            {sidebarSection === id && (
              <span className="absolute -left-1.5 h-4 w-[2px] rounded-full bg-text-primary" />
            )}
            <Icon className="h-4 w-4" />
          </button>
        ))}
      </div>

      {/* Section Panel */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {sidebarSection === 'explorer' && (
          <>
            {workspace && !workspace.hasScaffold && (
              <div className="border-b border-border bg-bg-card px-3 py-2.5">
                <p className="text-[11px] text-text-secondary">
                  Existing folder opened safely. Initialize OFFLY folders?
                </p>
                <button
                  type="button"
                  onClick={() => void scaffoldWorkspace()}
                  className="mt-1.5 inline-flex items-center gap-1 rounded border border-border bg-bg-elevated px-2 py-1 text-[10px] font-medium text-text-primary hover:bg-bg-primary"
                >
                  <FolderPlus className="h-3 w-3" />
                  Create Documents / Templates
                </button>
              </div>
            )}
            <FileExplorer />
          </>
        )}

        {sidebarSection === 'word' && (
          <StudioFileList
            title="WORD DOCUMENTS"
            files={wordFiles}
            emptyText="No Word documents yet."
            onNew={() => void createNewWordDoc()}
            newLabel="New Document"
            onOpen={(p) => void openFileInTab(p)}
          />
        )}

        {sidebarSection === 'sheets' && (
          <StudioFileList
            title="SPREADSHEETS"
            files={sheetFiles}
            emptyText="No spreadsheets yet."
            onNew={() => void createNewSheetDoc()}
            newLabel="New Workbook"
            onOpen={(p) => void openFileInTab(p)}
          />
        )}

        {sidebarSection === 'pdf' && (
          <StudioFileList
            title="PDF FILES"
            files={pdfFiles}
            emptyText="No PDF files in workspace."
            onNew={() => void createNewPdfDoc()}
            newLabel="New PDF"
            onOpen={(p) => void openFileInTab(p)}
          />
        )}

        {sidebarSection === 'recent' && (
          <div className="flex h-full flex-col">
            <div className="flex h-9 items-center justify-between border-b border-border px-3">
              <span className="text-[10px] font-semibold tracking-wider text-text-secondary uppercase">
                Recent Files
              </span>
            </div>
            <div className="flex-1 overflow-y-auto p-2">
              {recentFiles.length === 0 ? (
                <p className="p-3 text-center text-[11px] text-text-muted">
                  Opened documents will appear here.
                </p>
              ) : (
                <ul className="flex flex-col gap-0.5">
                  {recentFiles.map((rf) => (
                    <li key={rf.relativePath}>
                      <button
                        type="button"
                        onClick={() => void openFileInTab(rf.relativePath)}
                        className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left transition hover:bg-bg-elevated"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs text-text-primary">{rf.name}</div>
                          <div className="truncate font-mono text-[10px] text-text-muted">
                            {rf.relativePath}
                          </div>
                        </div>
                        <span className="ml-2 shrink-0 text-[10px] text-text-muted">
                          {formatRelativeTime(rf.openedAt)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Drag resize handle */}
      <div
        onMouseDown={startResize}
        className="absolute top-0 right-0 h-full w-1 cursor-col-resize transition hover:bg-text-muted/40"
        title="Resize sidebar"
      />
    </aside>
  );
}

function StudioFileList({
  title,
  files,
  emptyText,
  onNew,
  newLabel,
  onOpen,
}: {
  title: string;
  files: Array<{ relativePath: string; name: string; fileKind: string }>;
  emptyText: string;
  onNew: () => void;
  newLabel: string;
  onOpen: (path: string) => void;
}) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-9 items-center justify-between border-b border-border px-3">
        <span className="text-[10px] font-semibold tracking-wider text-text-secondary">
          {title}
        </span>
        <button
          type="button"
          onClick={onNew}
          className="inline-flex items-center gap-1 rounded border border-border px-1.5 py-0.5 text-[10px] text-text-primary transition hover:bg-bg-elevated"
        >
          <Plus className="h-3 w-3" />
          New
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-2">
        {files.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-border p-6 text-center">
            <p className="text-[11px] text-text-muted">{emptyText}</p>
            <button
              type="button"
              onClick={onNew}
              className="mt-3 rounded bg-accent px-2.5 py-1 text-[11px] font-medium text-accent-fg hover:opacity-90"
            >
              {newLabel}
            </button>
          </div>
        ) : (
          <ul className="flex flex-col gap-0.5">
            {files.map((f) => (
              <li key={f.relativePath}>
                <button
                  type="button"
                  onClick={() => onOpen(f.relativePath)}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left transition hover:bg-bg-elevated"
                >
                  {f.fileKind === 'sheet' ? (
                    <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-text-secondary" />
                  ) : f.fileKind === 'pdf' ? (
                    <FileType2 className="h-3.5 w-3.5 shrink-0 text-text-secondary" />
                  ) : (
                    <FileText className="h-3.5 w-3.5 shrink-0 text-text-secondary" />
                  )}
                  <div className="min-w-0">
                    <div className="truncate text-xs text-text-primary">{f.name}</div>
                    <div className="truncate font-mono text-[10px] text-text-muted">
                      {f.relativePath}
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
