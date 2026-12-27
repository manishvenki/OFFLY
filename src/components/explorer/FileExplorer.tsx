import React, { useMemo, useState } from 'react';
import {
  ChevronRight,
  ClipboardPaste,
  Copy,
  FilePlus,
  FileSpreadsheet,
  FileText,
  FileType2,
  Folder,
  FolderOpen,
  FolderPlus,
  Grid2x2,
  List,
  Pencil,
  RefreshCw,
  Scissors,
  Search,
  Trash2,
} from 'lucide-react';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { backend } from '@/lib/backend';
import { cn, formatBytes, formatDateTime, parentRelPath } from '@/lib/utils';
import { useOffly } from '@/store/useOfflyStore';
import type { FileEntry } from '@/types/offly';

type SortKey = 'name' | 'modified' | 'size';

export function FileExplorer() {
  const {
    explorerTree,
    refreshWorkspaceFiles,
    openFileInTab,
    renameOpenTab,
    showError,
    toast,
  } = useOffly();

  const [currentDir, setCurrentDir] = useState('');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [clipboard, setClipboard] = useState<{ mode: 'copy' | 'cut'; path: string } | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; entry: FileEntry } | null>(
    null,
  );
  const [dragSource, setDragSource] = useState<string | null>(null);

  // Dialog states
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFileOpen, setNewFileOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState<FileEntry | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FileEntry | null>(null);
  const [inputName, setInputName] = useState('');

  const breadcrumbs = useMemo(() => {
    if (!currentDir) return [];
    const parts = currentDir.split('/').filter(Boolean);
    return parts.map((label, idx) => ({
      label,
      path: parts.slice(0, idx + 1).join('/'),
    }));
  }, [currentDir]);

  const visibleEntries = useMemo(() => {
    const query = search.trim().toLowerCase();
    let list: FileEntry[];
    if (query) {
      list = explorerTree.filter(
        (e) =>
          e.name.toLowerCase().includes(query) ||
          e.relativePath.toLowerCase().includes(query),
      );
    } else {
      list = explorerTree.filter((e) => parentRelPath(e.relativePath) === currentDir);
    }
    return [...list].sort((a, b) => {
      if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
      if (sortKey === 'modified') return b.modifiedAt.localeCompare(a.modifiedAt);
      if (sortKey === 'size') return b.sizeBytes - a.sizeBytes;
      return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
    });
  }, [currentDir, explorerTree, search, sortKey]);

  const selectedEntry = explorerTree.find((e) => e.relativePath === selectedPath) ?? null;

  const handleOpen = (entry: FileEntry) => {
    if (entry.isDirectory) {
      setCurrentDir(entry.relativePath);
      setSearch('');
      setSelectedPath(null);
    } else {
      void openFileInTab(entry.relativePath);
    }
  };

  const handleCreateFolder = async () => {
    if (!inputName.trim()) return;
    try {
      await backend.createFolder(currentDir, inputName.trim());
      await refreshWorkspaceFiles();
      setNewFolderOpen(false);
      setInputName('');
      toast('Folder created', inputName.trim(), 'success');
    } catch (err) {
      showError(err);
    }
  };

  const handleCreateFile = async () => {
    const name = inputName.trim();
    if (!name) return;
    try {
      const rel = currentDir ? `${currentDir}/${name}` : name;
      const starter = name.endsWith('.offlysheet')
        ? JSON.stringify({ id: `wb-${Date.now()}`, name, sheets: [{ name: 'Sheet1', rows: {} }] })
        : name.endsWith('.html')
          ? `<h1>${name.replace(/\.html$/i, '')}</h1><p></p>`
          : '';
      await backend.createFile(rel, starter);
      await refreshWorkspaceFiles();
      setNewFileOpen(false);
      setInputName('');
      toast('File created', name, 'success');
    } catch (err) {
      showError(err);
    }
  };

  const handleRename = async () => {
    if (!renameTarget || !inputName.trim()) return;
    try {
      const updated = await backend.renameEntry(renameTarget.relativePath, inputName.trim());
      renameOpenTab(renameTarget.relativePath, updated.relativePath);
      await refreshWorkspaceFiles();
      setRenameTarget(null);
      setInputName('');
      toast('Renamed', updated.name, 'success');
    } catch (err) {
      showError(err);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await backend.deleteEntry(deleteTarget.relativePath);
      setSelectedPath(null);
      await refreshWorkspaceFiles();
      toast('Deleted', deleteTarget.name);
    } catch (err) {
      showError(err);
    }
  };

  const handleDuplicate = async (entry: FileEntry) => {
    try {
      const dup = await backend.duplicateEntry(entry.relativePath);
      await refreshWorkspaceFiles();
      toast('Duplicated', dup.name, 'success');
    } catch (err) {
      showError(err);
    }
  };

  const handlePaste = async () => {
    if (!clipboard) return;
    try {
      if (clipboard.mode === 'copy') {
        await backend.copyEntry(clipboard.path, currentDir);
        toast('Copied', 'Item pasted into current folder.', 'success');
      } else {
        await backend.moveEntry(clipboard.path, currentDir);
        setClipboard(null);
        toast('Moved', 'Item moved into current folder.', 'success');
      }
      await refreshWorkspaceFiles();
    } catch (err) {
      showError(err);
    }
  };

  const handleDropOnFolder = async (targetDir: string) => {
    if (!dragSource || dragSource === targetDir) return;
    try {
      await backend.moveEntry(dragSource, targetDir);
      setDragSource(null);
      await refreshWorkspaceFiles();
      toast('Moved', 'File moved successfully.', 'success');
    } catch (err) {
      showError(err);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!selectedEntry) return;
    if (e.key === 'F2') {
      e.preventDefault();
      setRenameTarget(selectedEntry);
      setInputName(selectedEntry.name);
    } else if (e.key === 'Delete') {
      e.preventDefault();
      setDeleteTarget(selectedEntry);
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
      e.preventDefault();
      setClipboard({ mode: 'copy', path: selectedEntry.relativePath });
      toast('Copied', selectedEntry.name);
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'x') {
      e.preventDefault();
      setClipboard({ mode: 'cut', path: selectedEntry.relativePath });
      toast('Cut', selectedEntry.name);
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v' && clipboard) {
      e.preventDefault();
      void handlePaste();
    }
  };

  const renderIcon = (entry: FileEntry) => {
    if (entry.isDirectory) return <Folder className="h-3.5 w-3.5 shrink-0 text-text-secondary" />;
    if (entry.fileKind === 'sheet')
      return <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-text-secondary" />;
    if (entry.fileKind === 'pdf')
      return <FileType2 className="h-3.5 w-3.5 shrink-0 text-text-secondary" />;
    return <FileText className="h-3.5 w-3.5 shrink-0 text-text-secondary" />;
  };

  return (
    <div
      className="flex h-full flex-col outline-none"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onClick={() => setContextMenu(null)}
    >
      {/* Header Toolbar */}
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-border px-3">
        <span className="text-[10px] font-semibold tracking-wider text-text-secondary">
          EXPLORER
        </span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            title="New File"
            onClick={() => {
              setInputName('New Note.html');
              setNewFileOpen(true);
            }}
            className="rounded p-1 text-text-muted hover:bg-bg-elevated hover:text-text-primary"
            aria-label="New file"
          >
            <FilePlus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="New Folder"
            onClick={() => {
              setInputName('');
              setNewFolderOpen(true);
            }}
            className="rounded p-1 text-text-muted hover:bg-bg-elevated hover:text-text-primary"
            aria-label="New folder"
          >
            <FolderPlus className="h-3.5 w-3.5" />
          </button>
          {clipboard && (
            <button
              type="button"
              title="Paste here (Ctrl+V)"
              onClick={() => void handlePaste()}
              className="rounded p-1 text-text-primary hover:bg-bg-elevated"
              aria-label="Paste"
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            title={viewMode === 'list' ? 'Grid view' : 'List view'}
            onClick={() => setViewMode(viewMode === 'list' ? 'grid' : 'list')}
            className="rounded p-1 text-text-muted hover:bg-bg-elevated hover:text-text-primary"
            aria-label="Toggle view mode"
          >
            {viewMode === 'list' ? (
              <Grid2x2 className="h-3.5 w-3.5" />
            ) : (
              <List className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            title="Refresh"
            onClick={() => void refreshWorkspaceFiles()}
            className="rounded p-1 text-text-muted hover:bg-bg-elevated hover:text-text-primary"
            aria-label="Refresh explorer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Search & Sort */}
      <div className="flex items-center gap-1.5 border-b border-border px-2 py-1.5">
        <div className="flex flex-1 items-center gap-1.5 rounded border border-border bg-bg-primary px-2 py-1">
          <Search className="h-3 w-3 text-text-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter files..."
            className="w-full bg-transparent text-[11px] text-text-primary outline-none placeholder:text-text-muted"
          />
        </div>
        <select
          value={sortKey}
          onChange={(e) => setSortKey(e.target.value as SortKey)}
          aria-label="Sort files"
          className="rounded border border-border bg-bg-primary px-1.5 py-1 text-[10px] text-text-secondary outline-none"
        >
          <option value="name">Name</option>
          <option value="modified">Date</option>
          <option value="size">Size</option>
        </select>
      </div>

      {/* Breadcrumbs */}
      {!search && (
        <div
          className="flex flex-wrap items-center gap-0.5 border-b border-border px-2.5 py-1.5 font-mono text-[10px] text-text-muted"
          onDragOver={(e) => e.preventDefault()}
          onDrop={() => void handleDropOnFolder('')}
        >
          <button
            type="button"
            onClick={() => setCurrentDir('')}
            className="hover:text-text-primary"
          >
            root
          </button>
          {breadcrumbs.map((crumb) => (
            <React.Fragment key={crumb.path}>
              <ChevronRight className="h-3 w-3" />
              <button
                type="button"
                onClick={() => setCurrentDir(crumb.path)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => void handleDropOnFolder(crumb.path)}
                className="truncate hover:text-text-primary"
              >
                {crumb.label}
              </button>
            </React.Fragment>
          ))}
        </div>
      )}

      {/* Entries */}
      <div className="flex-1 overflow-y-auto p-1.5">
        {visibleEntries.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-6 text-center text-[11px] text-text-muted">
            <FolderOpen className="mb-2 h-6 w-6 opacity-50" />
            {search ? 'No matching files.' : 'This folder is empty.'}
          </div>
        ) : viewMode === 'list' ? (
          <ul className="flex flex-col gap-0.5">
            {visibleEntries.map((entry) => (
              <li
                key={entry.relativePath}
                draggable
                onDragStart={() => setDragSource(entry.relativePath)}
                onDragOver={(e) => {
                  if (entry.isDirectory) e.preventDefault();
                }}
                onDrop={(e) => {
                  e.stopPropagation();
                  if (entry.isDirectory) void handleDropOnFolder(entry.relativePath);
                }}
                onClick={() => setSelectedPath(entry.relativePath)}
                onDoubleClick={() => handleOpen(entry)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setSelectedPath(entry.relativePath);
                  setContextMenu({ x: e.clientX, y: e.clientY, entry });
                }}
                className={cn(
                  'flex cursor-pointer items-center justify-between rounded px-2 py-1.5 text-xs transition select-none',
                  selectedPath === entry.relativePath
                    ? 'bg-bg-elevated text-text-primary'
                    : 'text-text-secondary hover:bg-bg-card hover:text-text-primary',
                )}
              >
                <div className="flex min-w-0 items-center gap-2">
                  {renderIcon(entry)}
                  <span className="truncate">{entry.name}</span>
                </div>
                {entry.isDirectory && <ChevronRight className="h-3 w-3 shrink-0 text-text-muted" />}
              </li>
            ))}
          </ul>
        ) : (
          <div className="grid grid-cols-2 gap-1.5">
            {visibleEntries.map((entry) => (
              <div
                key={entry.relativePath}
                onClick={() => setSelectedPath(entry.relativePath)}
                onDoubleClick={() => handleOpen(entry)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setSelectedPath(entry.relativePath);
                  setContextMenu({ x: e.clientX, y: e.clientY, entry });
                }}
                className={cn(
                  'flex cursor-pointer flex-col items-center gap-1.5 rounded-md border p-2.5 text-center transition',
                  selectedPath === entry.relativePath
                    ? 'border-border-strong bg-bg-elevated text-text-primary'
                    : 'border-border bg-bg-card text-text-secondary hover:text-text-primary',
                )}
              >
                {renderIcon(entry)}
                <span className="w-full truncate text-[10px]">{entry.name}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Metadata footer */}
      {selectedEntry && (
        <div className="border-t border-border bg-bg-card px-3 py-2 text-[10px] text-text-muted">
          <div className="truncate font-medium text-text-primary">{selectedEntry.name}</div>
          <div className="mt-0.5 flex items-center justify-between font-mono">
            <span>{selectedEntry.isDirectory ? 'Folder' : formatBytes(selectedEntry.sizeBytes)}</span>
            <span>{formatDateTime(selectedEntry.modifiedAt)}</span>
          </div>
        </div>
      )}

      {/* Context Menu */}
      {contextMenu && (
        <div
          className="fixed z-50 w-44 rounded-md border border-border bg-bg-card p-1 shadow-xl"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <CtxItem
            icon={FolderOpen}
            label="Open"
            onClick={() => {
              handleOpen(contextMenu.entry);
              setContextMenu(null);
            }}
          />
          <CtxItem
            icon={Pencil}
            label="Rename (F2)"
            onClick={() => {
              setRenameTarget(contextMenu.entry);
              setInputName(contextMenu.entry.name);
              setContextMenu(null);
            }}
          />
          <CtxItem
            icon={Copy}
            label="Copy"
            onClick={() => {
              setClipboard({ mode: 'copy', path: contextMenu.entry.relativePath });
              toast('Copied', contextMenu.entry.name);
              setContextMenu(null);
            }}
          />
          <CtxItem
            icon={Scissors}
            label="Cut"
            onClick={() => {
              setClipboard({ mode: 'cut', path: contextMenu.entry.relativePath });
              toast('Cut', contextMenu.entry.name);
              setContextMenu(null);
            }}
          />
          <CtxItem
            icon={Copy}
            label="Duplicate"
            onClick={() => {
              void handleDuplicate(contextMenu.entry);
              setContextMenu(null);
            }}
          />
          <div className="my-1 h-px bg-border" />
          <CtxItem
            icon={Trash2}
            label="Delete"
            onClick={() => {
              setDeleteTarget(contextMenu.entry);
              setContextMenu(null);
            }}
          />
        </div>
      )}

      {/* Create Folder Modal */}
      <Modal
        open={newFolderOpen}
        onClose={() => setNewFolderOpen(false)}
        title="Create New Folder"
        widthClass="max-w-sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setNewFolderOpen(false)}
              className="rounded border border-border px-3 py-1.5 text-xs text-text-secondary hover:bg-bg-elevated"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleCreateFolder()}
              className="rounded bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg hover:opacity-90"
            >
              Create
            </button>
          </>
        }
      >
        <input
          type="text"
          autoFocus
          value={inputName}
          onChange={(e) => setInputName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void handleCreateFolder()}
          placeholder="Folder name"
          className="w-full rounded-md border border-border bg-bg-primary px-3 py-2 text-xs text-text-primary outline-none focus:border-text-primary"
        />
      </Modal>

      {/* Create File Modal */}
      <Modal
        open={newFileOpen}
        onClose={() => setNewFileOpen(false)}
        title="Create New File"
        widthClass="max-w-sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setNewFileOpen(false)}
              className="rounded border border-border px-3 py-1.5 text-xs text-text-secondary hover:bg-bg-elevated"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleCreateFile()}
              className="rounded bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg hover:opacity-90"
            >
              Create
            </button>
          </>
        }
      >
        <input
          type="text"
          autoFocus
          value={inputName}
          onChange={(e) => setInputName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void handleCreateFile()}
          placeholder="document.html"
          className="w-full rounded-md border border-border bg-bg-primary px-3 py-2 text-xs text-text-primary outline-none focus:border-text-primary"
        />
      </Modal>

      {/* Rename Modal */}
      <Modal
        open={!!renameTarget}
        onClose={() => setRenameTarget(null)}
        title="Rename Item"
        widthClass="max-w-sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setRenameTarget(null)}
              className="rounded border border-border px-3 py-1.5 text-xs text-text-secondary hover:bg-bg-elevated"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleRename()}
              className="rounded bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg hover:opacity-90"
            >
              Rename
            </button>
          </>
        }
      >
        <input
          type="text"
          autoFocus
          value={inputName}
          onChange={(e) => setInputName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void handleRename()}
          className="w-full rounded-md border border-border bg-bg-primary px-3 py-2 text-xs text-text-primary outline-none focus:border-text-primary"
        />
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
        title="Delete Item"
        message={`Are you sure you want to permanently delete "${deleteTarget?.name ?? ''}"?`}
        confirmLabel="Delete"
      />
    </div>
  );
}

function CtxItem({
  icon: Icon,
  label,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-text-primary transition hover:bg-bg-elevated"
    >
      <Icon className="h-3.5 w-3.5 text-text-secondary" />
      <span>{label}</span>
    </button>
  );
}
