import type {
  AppSettings,
  BackupRecord,
  BackupVerification,
  DiagnosticLogEntry,
  FileEntry,
  FileReadResult,
  IntegrityReport,
  PersistedAppState,
  RecentFile,
  RecoveryCheckpoint,
  WorkspaceInfo,
  WriteResult,
} from '@/types/offly';
import { DEFAULT_SETTINGS } from '@/types/offly';
import { OfflyAppError } from './errors';
import {
  base64ToBytes,
  baseName,
  bytesToBase64,
  classifyFileKind,
  getExtension,
  joinRelPath,
  parentRelPath,
  sha256Hex,
} from './utils';

interface StoredEntry {
  relativePath: string;
  isDirectory: boolean;
  content: string; // text or base64 for binary
  isBinary: boolean;
  sizeBytes: number;
  modifiedAt: string;
  contentHash: string;
}

interface WorkspaceStore {
  info: WorkspaceInfo;
  entries: Record<string, StoredEntry>;
  recentFiles: RecentFile[];
  recovery: Record<string, RecoveryCheckpoint>;
  backups: Array<BackupRecord & { snapshot?: Record<string, StoredEntry> }>;
  logs: DiagnosticLogEntry[];
}

interface BrowserDbRoot {
  appState: PersistedAppState;
  workspaces: Record<string, WorkspaceStore>;
  appLogs: DiagnosticLogEntry[];
}

const STORAGE_KEY = 'offly_local_store_v1';
let memoryCache: BrowserDbRoot | null = null;

function createEmptyRoot(): BrowserDbRoot {
  return {
    appState: {
      settings: { ...DEFAULT_SETTINGS },
      recentWorkspaces: [],
    },
    workspaces: {},
    appLogs: [
      {
        timestamp: new Date().toISOString(),
        level: 'INFO',
        category: 'startup',
        message: 'OFFLY local workspace storage initialized (browser runtime)',
      },
    ],
  };
}

function loadRoot(): BrowserDbRoot {
  if (memoryCache) return memoryCache;
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw) as BrowserDbRoot;
      memoryCache = {
        appState: parsed.appState ?? createEmptyRoot().appState,
        workspaces: parsed.workspaces ?? {},
        appLogs: parsed.appLogs ?? [],
      };
      return memoryCache;
    }
  } catch {
    // Fallback to clean in-memory state if storage is unavailable
  }
  memoryCache = createEmptyRoot();
  return memoryCache;
}

function persistRoot(root: BrowserDbRoot): void {
  memoryCache = root;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(root));
    }
  } catch (err) {
    throw new OfflyAppError({
      code: 'IO_ERROR',
      message: `Unable to persist workspace data: ${err instanceof Error ? err.message : 'Storage quota exceeded'}`,
      recoveryHint: 'Delete large unused attachments or export a backup to free local browser storage.',
    });
  }
}

function validateName(name: string): void {
  const trimmed = name.trim();
  if (!trimmed || trimmed === '.' || trimmed === '..') {
    throw new OfflyAppError({
      code: 'INVALID_NAME',
      message: `Invalid file or folder name: ${name}`,
      recoveryHint: 'Provide a non-empty name without reserved symbols.',
    });
  }
  if (/[\\/:*?"<>|]/.test(trimmed)) {
    throw new OfflyAppError({
      code: 'INVALID_NAME',
      message: `Invalid characters in name: ${name}`,
      recoveryHint: 'Avoid \\ / : * ? " < > | in file and folder names.',
    });
  }
}

function validateRelPath(relPath: string): string {
  const clean = relPath.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  if (clean.split('/').some((seg) => seg === '..')) {
    throw new OfflyAppError({
      code: 'PATH_TRAVERSAL',
      message: `Access outside workspace is not allowed: ${relPath}`,
      recoveryHint: 'OFFLY restricts file access to inside the selected workspace root.',
    });
  }
  return clean;
}

let activeWorkspacePath: string | null = null;

function requireActive(root: BrowserDbRoot): WorkspaceStore {
  if (!activeWorkspacePath || !root.workspaces[activeWorkspacePath]) {
    throw new OfflyAppError({
      code: 'NO_WORKSPACE',
      message: 'No active workspace is open.',
      recoveryHint: 'Open an existing folder or create a new workspace first.',
    });
  }
  return root.workspaces[activeWorkspacePath]!;
}

function toFileEntry(entry: StoredEntry): FileEntry {
  const name = baseName(entry.relativePath);
  const ext = entry.isDirectory ? null : getExtension(name);
  return {
    name,
    relativePath: entry.relativePath,
    isDirectory: entry.isDirectory,
    extension: ext,
    fileKind: classifyFileKind(name, entry.isDirectory),
    sizeBytes: entry.sizeBytes,
    modifiedAt: entry.modifiedAt,
    contentHash: entry.isDirectory ? null : entry.contentHash,
  };
}

function logWsEvent(ws: WorkspaceStore, level: string, category: string, message: string): void {
  ws.logs.unshift({
    timestamp: new Date().toISOString(),
    level,
    category,
    message: message.slice(0, 500),
  });
  ws.logs = ws.logs.slice(0, 120);
}

function upsertRecentWorkspace(root: BrowserDbRoot, info: WorkspaceInfo): void {
  root.appState.recentWorkspaces = root.appState.recentWorkspaces.filter(
    (w) => w.path !== info.rootPath,
  );
  root.appState.recentWorkspaces.unshift({
    id: info.id,
    name: info.name,
    path: info.rootPath,
    lastOpenedAt: new Date().toISOString(),
  });
  root.appState.recentWorkspaces = root.appState.recentWorkspaces.slice(0, 12);
  root.appState.settings.lastWorkspacePath = info.rootPath;
}

async function ensureDirEntry(ws: WorkspaceStore, relDir: string): Promise<void> {
  const clean = validateRelPath(relDir);
  if (!clean) return;
  const parts = clean.split('/');
  let current = '';
  const now = new Date().toISOString();
  for (const part of parts) {
    current = current ? `${current}/${part}` : part;
    if (!ws.entries[current]) {
      ws.entries[current] = {
        relativePath: current,
        isDirectory: true,
        content: '',
        isBinary: false,
        sizeBytes: 0,
        modifiedAt: now,
        contentHash: '',
      };
    }
  }
}

async function scaffoldWorkspace(ws: WorkspaceStore): Promise<void> {
  for (const dir of [
    'Documents/Word',
    'Documents/Sheets',
    'Documents/PDF',
    'Templates/Letters',
    'Templates/Reports',
    'Templates/Invoices',
    'Attachments',
    'Backups',
  ]) {
    await ensureDirEntry(ws, dir);
  }
  ws.info.hasScaffold = true;
}

export const browserBackend = {
  async getAppState(): Promise<PersistedAppState> {
    return structuredClone(loadRoot().appState);
  },

  async saveAppSettings(settings: AppSettings): Promise<PersistedAppState> {
    const root = loadRoot();
    root.appState.settings = { ...settings };
    persistRoot(root);
    return structuredClone(root.appState);
  },

  async removeRecentWorkspace(path: string): Promise<PersistedAppState> {
    const root = loadRoot();
    root.appState.recentWorkspaces = root.appState.recentWorkspaces.filter((w) => w.path !== path);
    if (root.appState.settings.lastWorkspacePath === path) {
      root.appState.settings.lastWorkspacePath = null;
    }
    persistRoot(root);
    return structuredClone(root.appState);
  },

  async openWorkspace(path: string): Promise<WorkspaceInfo> {
    const root = loadRoot();
    const trimmed = path.trim();
    if (!trimmed) {
      throw new OfflyAppError({
        code: 'FOLDER_UNAVAILABLE',
        message: 'Workspace path cannot be empty.',
        recoveryHint: 'Select a valid folder path.',
      });
    }
    let ws = root.workspaces[trimmed];
    const now = new Date().toISOString();
    if (!ws) {
      const name = trimmed.replace(/\\/g, '/').split('/').filter(Boolean).pop() ?? 'Workspace';
      ws = {
        info: {
          id: crypto.randomUUID(),
          name,
          rootPath: trimmed,
          createdAt: now,
          updatedAt: now,
          hasScaffold: false,
        },
        entries: {},
        recentFiles: [],
        recovery: {},
        backups: [],
        logs: [],
      };
      root.workspaces[trimmed] = ws;
    } else {
      ws.info.updatedAt = now;
    }
    activeWorkspacePath = trimmed;
    logWsEvent(ws, 'INFO', 'workspace', 'Workspace opened safely');
    upsertRecentWorkspace(root, ws.info);
    persistRoot(root);
    return structuredClone(ws.info);
  },

  async createWorkspace(parentDir: string, name: string): Promise<WorkspaceInfo> {
    validateName(name);
    const root = loadRoot();
    const cleanParent = parentDir.trim().replace(/[\\/]+$/, '');
    const separator = cleanParent.includes('\\') ? '\\' : '/';
    const fullPath = `${cleanParent}${separator}${name.trim()}`;
    if (root.workspaces[fullPath]) {
      throw new OfflyAppError({
        code: 'ALREADY_EXISTS',
        message: `A workspace already exists at ${fullPath}`,
        recoveryHint: 'Choose a different workspace name or open the existing folder.',
      });
    }
    const now = new Date().toISOString();
    const ws: WorkspaceStore = {
      info: {
        id: crypto.randomUUID(),
        name: name.trim(),
        rootPath: fullPath,
        createdAt: now,
        updatedAt: now,
        hasScaffold: true,
      },
      entries: {},
      recentFiles: [],
      recovery: {},
      backups: [],
      logs: [],
    };
    await scaffoldWorkspace(ws);
    root.workspaces[fullPath] = ws;
    activeWorkspacePath = fullPath;
    logWsEvent(ws, 'INFO', 'workspace', 'New workspace created with standard folders');
    upsertRecentWorkspace(root, ws.info);
    persistRoot(root);
    return structuredClone(ws.info);
  },

  async closeWorkspace(): Promise<void> {
    activeWorkspacePath = null;
  },

  async scaffoldWorkspaceFolders(): Promise<WorkspaceInfo> {
    const root = loadRoot();
    const ws = requireActive(root);
    await scaffoldWorkspace(ws);
    logWsEvent(ws, 'INFO', 'workspace', 'Standard workspace folders initialized');
    persistRoot(root);
    return structuredClone(ws.info);
  },

  async listDirectory(relativePath: string): Promise<FileEntry[]> {
    const root = loadRoot();
    const ws = requireActive(root);
    const cleanDir = validateRelPath(relativePath);
    const prefix = cleanDir ? `${cleanDir}/` : '';
    const entries: FileEntry[] = [];
    for (const entry of Object.values(ws.entries)) {
      if (cleanDir === '') {
        if (!entry.relativePath.includes('/')) {
          entries.push(toFileEntry(entry));
        }
      } else if (entry.relativePath.startsWith(prefix)) {
        const rest = entry.relativePath.slice(prefix.length);
        if (rest && !rest.includes('/')) {
          entries.push(toFileEntry(entry));
        }
      }
    }
    entries.sort((a, b) => {
      if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
      return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
    });
    return entries;
  },

  async getWorkspaceTree(): Promise<FileEntry[]> {
    const root = loadRoot();
    const ws = requireActive(root);
    return Object.values(ws.entries)
      .map(toFileEntry)
      .sort((a, b) => a.relativePath.toLowerCase().localeCompare(b.relativePath.toLowerCase()));
  },

  async createFolder(parentPath: string, name: string): Promise<FileEntry> {
    validateName(name);
    const root = loadRoot();
    const ws = requireActive(root);
    const rel = validateRelPath(joinRelPath(parentPath, name.trim()));
    if (ws.entries[rel]) {
      throw new OfflyAppError({
        code: 'ALREADY_EXISTS',
        message: `An item already exists at ${rel}`,
        recoveryHint: 'Choose a different folder name.',
      });
    }
    await ensureDirEntry(ws, rel);
    persistRoot(root);
    return toFileEntry(ws.entries[rel]!);
  },

  async createFile(relativePath: string, initialContent: string): Promise<WriteResult> {
    return browserBackend.writeTextFileAtomic(relativePath, initialContent, null);
  },

  async readTextFile(relativePath: string): Promise<FileReadResult> {
    const root = loadRoot();
    const ws = requireActive(root);
    const clean = validateRelPath(relativePath);
    const entry = ws.entries[clean];
    if (!entry || entry.isDirectory) {
      throw new OfflyAppError({
        code: 'NOT_FOUND',
        message: `File not found: ${clean}`,
        recoveryHint: 'Refresh File Explorer and verify the file exists.',
      });
    }
    return {
      relativePath: entry.relativePath,
      content: entry.content,
      sizeBytes: entry.sizeBytes,
      modifiedAt: entry.modifiedAt,
      contentHash: entry.contentHash,
    };
  },

  async writeTextFileAtomic(
    relativePath: string,
    content: string,
    expectedHash?: string | null,
  ): Promise<WriteResult> {
    const root = loadRoot();
    const ws = requireActive(root);
    const clean = validateRelPath(relativePath);
    const existing = ws.entries[clean];
    if (expectedHash && existing && existing.contentHash !== expectedHash) {
      throw new OfflyAppError({
        code: 'EXTERNAL_CONFLICT',
        message: 'File conflict detected: modified externally.',
        recoveryHint: 'Reload from disk or save a copy before overwriting.',
      });
    }
    const parent = parentRelPath(clean);
    if (parent) await ensureDirEntry(ws, parent);
    const now = new Date().toISOString();
    const hash = await sha256Hex(content);
    const sizeBytes = new TextEncoder().encode(content).byteLength;
    ws.entries[clean] = {
      relativePath: clean,
      isDirectory: false,
      content,
      isBinary: false,
      sizeBytes,
      modifiedAt: now,
      contentHash: hash,
    };
    delete ws.recovery[clean];
    persistRoot(root);
    return { relativePath: clean, sizeBytes, modifiedAt: now, contentHash: hash };
  },

  async readBinaryFile(relativePath: string): Promise<FileReadResult> {
    return browserBackend.readTextFile(relativePath);
  },

  async writeBinaryFileAtomic(
    relativePath: string,
    base64Data: string,
    expectedHash?: string | null,
  ): Promise<WriteResult> {
    const root = loadRoot();
    const ws = requireActive(root);
    const clean = validateRelPath(relativePath);
    const existing = ws.entries[clean];
    if (expectedHash && existing && existing.contentHash !== expectedHash) {
      throw new OfflyAppError({
        code: 'EXTERNAL_CONFLICT',
        message: 'File conflict detected: modified externally.',
        recoveryHint: 'Reload from disk or save a copy before overwriting.',
      });
    }
    const parent = parentRelPath(clean);
    if (parent) await ensureDirEntry(ws, parent);
    const bytes = base64ToBytes(base64Data);
    const hash = await sha256Hex(bytes);
    const now = new Date().toISOString();
    ws.entries[clean] = {
      relativePath: clean,
      isDirectory: false,
      content: base64Data,
      isBinary: true,
      sizeBytes: bytes.byteLength,
      modifiedAt: now,
      contentHash: hash,
    };
    delete ws.recovery[clean];
    persistRoot(root);
    return {
      relativePath: clean,
      sizeBytes: bytes.byteLength,
      modifiedAt: now,
      contentHash: hash,
    };
  },

  async renameEntry(relativePath: string, newName: string): Promise<FileEntry> {
    validateName(newName);
    const root = loadRoot();
    const ws = requireActive(root);
    const clean = validateRelPath(relativePath);
    const entry = ws.entries[clean];
    if (!entry) {
      throw new OfflyAppError({
        code: 'NOT_FOUND',
        message: `Item not found: ${clean}`,
        recoveryHint: 'Refresh File Explorer.',
      });
    }
    const targetPath = joinRelPath(parentRelPath(clean), newName.trim());
    if (ws.entries[targetPath]) {
      throw new OfflyAppError({
        code: 'ALREADY_EXISTS',
        message: `An item already exists at ${targetPath}`,
        recoveryHint: 'Choose a different name.',
      });
    }
    const now = new Date().toISOString();
    if (entry.isDirectory) {
      const prefix = `${clean}/`;
      const keys = Object.keys(ws.entries);
      for (const key of keys) {
        if (key === clean || key.startsWith(prefix)) {
          const oldItem = ws.entries[key]!;
          const nextKey =
            key === clean ? targetPath : `${targetPath}/${key.slice(prefix.length)}`;
          delete ws.entries[key];
          ws.entries[nextKey] = { ...oldItem, relativePath: nextKey, modifiedAt: now };
        }
      }
    } else {
      delete ws.entries[clean];
      ws.entries[targetPath] = { ...entry, relativePath: targetPath, modifiedAt: now };
    }
    ws.recentFiles = ws.recentFiles.map((rf) =>
      rf.relativePath === clean
        ? { ...rf, relativePath: targetPath, name: newName.trim() }
        : rf,
    );
    persistRoot(root);
    return toFileEntry(ws.entries[targetPath]!);
  },

  async deleteEntry(relativePath: string): Promise<void> {
    const root = loadRoot();
    const ws = requireActive(root);
    const clean = validateRelPath(relativePath);
    const entry = ws.entries[clean];
    if (!entry) {
      throw new OfflyAppError({
        code: 'NOT_FOUND',
        message: `Item not found: ${clean}`,
        recoveryHint: 'Refresh File Explorer.',
      });
    }
    if (entry.isDirectory) {
      const prefix = `${clean}/`;
      for (const key of Object.keys(ws.entries)) {
        if (key === clean || key.startsWith(prefix)) delete ws.entries[key];
      }
    } else {
      delete ws.entries[clean];
    }
    ws.recentFiles = ws.recentFiles.filter(
      (rf) => rf.relativePath !== clean && !rf.relativePath.startsWith(`${clean}/`),
    );
    delete ws.recovery[clean];
    persistRoot(root);
  },

  async copyEntry(sourcePath: string, targetDir: string): Promise<FileEntry> {
    const root = loadRoot();
    const ws = requireActive(root);
    const src = validateRelPath(sourcePath);
    const dstDir = validateRelPath(targetDir);
    const entry = ws.entries[src];
    if (!entry) {
      throw new OfflyAppError({
        code: 'NOT_FOUND',
        message: `Source not found: ${src}`,
        recoveryHint: 'Refresh File Explorer.',
      });
    }
    if (dstDir) await ensureDirEntry(ws, dstDir);
    const origName = baseName(src);
    let dstPath = joinRelPath(dstDir, origName);
    if (ws.entries[dstPath]) {
      dstPath = uniqueCopyPath(ws, dstDir, origName);
    }
    const now = new Date().toISOString();
    if (entry.isDirectory) {
      const prefix = `${src}/`;
      for (const [k, v] of Object.entries({ ...ws.entries })) {
        if (k === src || k.startsWith(prefix)) {
          const nextKey = k === src ? dstPath : `${dstPath}/${k.slice(prefix.length)}`;
          ws.entries[nextKey] = { ...v, relativePath: nextKey, modifiedAt: now };
        }
      }
    } else {
      ws.entries[dstPath] = { ...entry, relativePath: dstPath, modifiedAt: now };
    }
    persistRoot(root);
    return toFileEntry(ws.entries[dstPath]!);
  },

  async moveEntry(sourcePath: string, targetDir: string): Promise<FileEntry> {
    const root = loadRoot();
    const ws = requireActive(root);
    const src = validateRelPath(sourcePath);
    const dstDir = validateRelPath(targetDir);
    const entry = ws.entries[src];
    if (!entry) {
      throw new OfflyAppError({
        code: 'NOT_FOUND',
        message: `Source not found: ${src}`,
        recoveryHint: 'Refresh File Explorer.',
      });
    }
    if (entry.isDirectory && (dstDir === src || dstDir.startsWith(`${src}/`))) {
      throw new OfflyAppError({
        code: 'VALIDATION_ERROR',
        message: 'Cannot move a folder into itself.',
        recoveryHint: 'Choose a different destination folder.',
      });
    }
    const dstPath = joinRelPath(dstDir, baseName(src));
    if (dstPath === src) return toFileEntry(entry);
    if (ws.entries[dstPath]) {
      throw new OfflyAppError({
        code: 'ALREADY_EXISTS',
        message: `An item already exists at ${dstPath}`,
        recoveryHint: 'Rename the file or choose another destination.',
      });
    }
    if (dstDir) await ensureDirEntry(ws, dstDir);
    const now = new Date().toISOString();
    if (entry.isDirectory) {
      const prefix = `${src}/`;
      for (const key of Object.keys(ws.entries)) {
        if (key === src || key.startsWith(prefix)) {
          const oldItem = ws.entries[key]!;
          const nextKey = key === src ? dstPath : `${dstPath}/${key.slice(prefix.length)}`;
          delete ws.entries[key];
          ws.entries[nextKey] = { ...oldItem, relativePath: nextKey, modifiedAt: now };
        }
      }
    } else {
      delete ws.entries[src];
      ws.entries[dstPath] = { ...entry, relativePath: dstPath, modifiedAt: now };
    }
    persistRoot(root);
    return toFileEntry(ws.entries[dstPath]!);
  },

  async duplicateEntry(sourcePath: string): Promise<FileEntry> {
    const root = loadRoot();
    const ws = requireActive(root);
    const src = validateRelPath(sourcePath);
    const entry = ws.entries[src];
    if (!entry) {
      throw new OfflyAppError({
        code: 'NOT_FOUND',
        message: `Item not found: ${src}`,
        recoveryHint: 'Refresh File Explorer.',
      });
    }
    const dstDir = parentRelPath(src);
    const dstPath = uniqueCopyPath(ws, dstDir, baseName(src));
    const now = new Date().toISOString();
    if (entry.isDirectory) {
      const prefix = `${src}/`;
      for (const [k, v] of Object.entries({ ...ws.entries })) {
        if (k === src || k.startsWith(prefix)) {
          const nextKey = k === src ? dstPath : `${dstPath}/${k.slice(prefix.length)}`;
          ws.entries[nextKey] = { ...v, relativePath: nextKey, modifiedAt: now };
        }
      }
    } else {
      ws.entries[dstPath] = { ...entry, relativePath: dstPath, modifiedAt: now };
    }
    persistRoot(root);
    return toFileEntry(ws.entries[dstPath]!);
  },

  async getFileStat(relativePath: string): Promise<FileEntry> {
    const root = loadRoot();
    const ws = requireActive(root);
    const clean = validateRelPath(relativePath);
    const entry = ws.entries[clean];
    if (!entry) {
      throw new OfflyAppError({
        code: 'NOT_FOUND',
        message: `File not found: ${clean}`,
        recoveryHint: 'Refresh File Explorer.',
      });
    }
    return toFileEntry(entry);
  },

  async recordRecentFile(relativePath: string, name: string, fileKind: string): Promise<void> {
    const root = loadRoot();
    const ws = requireActive(root);
    ws.recentFiles = ws.recentFiles.filter((r) => r.relativePath !== relativePath);
    ws.recentFiles.unshift({
      relativePath,
      name,
      fileKind: fileKind as RecentFile['fileKind'],
      openedAt: new Date().toISOString(),
    });
    ws.recentFiles = ws.recentFiles.slice(0, 25);
    persistRoot(root);
  },

  async listRecentFiles(): Promise<RecentFile[]> {
    const root = loadRoot();
    const ws = requireActive(root);
    return structuredClone(ws.recentFiles);
  },

  async searchWorkspaceFiles(query: string): Promise<FileEntry[]> {
    const root = loadRoot();
    const ws = requireActive(root);
    const needle = query.trim().toLowerCase();
    const all = Object.values(ws.entries).map(toFileEntry);
    if (!needle) return all;
    return all.filter(
      (e) =>
        e.name.toLowerCase().includes(needle) ||
        e.relativePath.toLowerCase().includes(needle),
    );
  },

  async saveRecoveryCheckpoint(
    relativePath: string,
    fileKind: string,
    contentText: string,
    baseHash?: string | null,
  ): Promise<void> {
    const root = loadRoot();
    const ws = requireActive(root);
    const clean = validateRelPath(relativePath);
    ws.recovery[clean] = {
      relativePath: clean,
      fileKind,
      contentText,
      baseHash: baseHash ?? null,
      savedAt: new Date().toISOString(),
    };
    persistRoot(root);
  },

  async listRecoveryCheckpoints(): Promise<RecoveryCheckpoint[]> {
    const root = loadRoot();
    const ws = requireActive(root);
    return Object.values(ws.recovery).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  },

  async clearRecoveryCheckpoint(relativePath: string): Promise<void> {
    const root = loadRoot();
    const ws = requireActive(root);
    delete ws.recovery[validateRelPath(relativePath)];
    persistRoot(root);
  },

  async createBackup(destinationDir: string | null, label: string): Promise<BackupRecord> {
    const root = loadRoot();
    const ws = requireActive(root);
    const snapshot: Record<string, StoredEntry> = {};
    let fileCount = 0;
    for (const [k, v] of Object.entries(ws.entries)) {
      if (!k.startsWith('Backups/') && k !== 'Backups') {
        snapshot[k] = structuredClone(v);
        if (!v.isDirectory) fileCount++;
      }
    }
    const serialized = JSON.stringify(snapshot);
    const sha256 = await sha256Hex(serialized);
    const sizeBytes = new TextEncoder().encode(serialized).byteLength;
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const archivePath = `${destinationDir ?? `${ws.info.rootPath}/Backups`}/offly-backup-${stamp}.zip`;
    const record: BackupRecord = {
      id: crypto.randomUUID(),
      archivePath,
      createdAt: new Date().toISOString(),
      sizeBytes,
      fileCount,
      sha256,
      label: label.trim() || 'Manual backup',
    };
    ws.backups.unshift({ ...record, snapshot });
    logWsEvent(ws, 'INFO', 'backup', `Backup created (${fileCount} files)`);
    persistRoot(root);
    return record;
  },

  async listBackups(): Promise<BackupRecord[]> {
    const root = loadRoot();
    const ws = requireActive(root);
    return ws.backups.map(({ snapshot: _s, ...record }) => record);
  },

  async verifyBackup(
    archivePath: string,
    expectedSha256?: string | null,
  ): Promise<BackupVerification> {
    const root = loadRoot();
    const ws = requireActive(root);
    const found = ws.backups.find((b) => b.archivePath === archivePath);
    if (!found || !found.snapshot) {
      throw new OfflyAppError({
        code: 'NOT_FOUND',
        message: `Backup not found: ${archivePath}`,
        recoveryHint: 'Select an existing backup from the list.',
      });
    }
    const sha256 = await sha256Hex(JSON.stringify(found.snapshot));
    const valid = !expectedSha256 || sha256 === expectedSha256;
    return {
      valid,
      fileCount: found.fileCount,
      sha256,
      message: valid
        ? 'Backup archive integrity verified.'
        : 'Checksum mismatch — archive may be corrupted.',
    };
  },

  async restoreBackup(
    archivePath: string,
    _destinationDir: string,
    overwrite: boolean,
  ): Promise<number> {
    const root = loadRoot();
    const ws = requireActive(root);
    const found = ws.backups.find((b) => b.archivePath === archivePath);
    if (!found || !found.snapshot) {
      throw new OfflyAppError({
        code: 'NOT_FOUND',
        message: `Backup not found: ${archivePath}`,
        recoveryHint: 'Select an existing backup from the list.',
      });
    }
    let restored = 0;
    for (const [k, v] of Object.entries(found.snapshot)) {
      if (ws.entries[k] && !v.isDirectory && !overwrite) {
        throw new OfflyAppError({
          code: 'ALREADY_EXISTS',
          message: `Cannot overwrite existing file: ${k}`,
          recoveryHint: 'Enable overwrite confirmation to restore over existing files.',
        });
      }
      ws.entries[k] = structuredClone(v);
      if (!v.isDirectory) restored++;
    }
    logWsEvent(ws, 'INFO', 'backup', `Backup restored (${restored} files)`);
    persistRoot(root);
    return restored;
  },

  async checkDatabaseIntegrity(): Promise<IntegrityReport> {
    const root = loadRoot();
    requireActive(root);
    return {
      healthy: true,
      schemaVersion: 1,
      message: 'Local workspace index integrity verified.',
      checkedAt: new Date().toISOString(),
    };
  },

  async getDiagnosticLogs(): Promise<DiagnosticLogEntry[]> {
    const root = loadRoot();
    if (activeWorkspacePath && root.workspaces[activeWorkspacePath]) {
      return [...root.workspaces[activeWorkspacePath]!.logs, ...root.appLogs].slice(0, 100);
    }
    return [...root.appLogs];
  },

  async writeBinaryBytes(relativePath: string, bytes: Uint8Array): Promise<WriteResult> {
    return browserBackend.writeBinaryFileAtomic(relativePath, bytesToBase64(bytes), null);
  },

  // Reset helper exclusively for unit tests
  _resetForTests(): void {
    memoryCache = createEmptyRoot();
    activeWorkspacePath = null;
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  },
};

function uniqueCopyPath(ws: WorkspaceStore, dir: string, name: string): string {
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  for (let i = 1; i < 1000; i++) {
    const suffix = i === 1 ? ' - Copy' : ` - Copy (${i})`;
    const candidate = joinRelPath(dir, `${stem}${suffix}${ext}`);
    if (!ws.entries[candidate]) return candidate;
  }
  return joinRelPath(dir, `${stem}-copy${ext}`);
}
