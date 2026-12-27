export type ThemeMode = 'dark' | 'light' | 'system';

export type FileKind = 'folder' | 'word' | 'sheet' | 'pdf' | 'image' | 'other';

export type SidebarSection = 'explorer' | 'word' | 'sheets' | 'pdf' | 'recent';

export type SaveStatus =
  | 'idle'
  | 'editing'
  | 'saving'
  | 'saved'
  | 'failed'
  | 'recovery'
  | 'conflict';

export interface OfflyErrorPayload {
  code: string;
  message: string;
  recoveryHint: string;
}

export interface RecentWorkspace {
  id: string;
  name: string;
  path: string;
  lastOpenedAt: string;
}

export interface AppSettings {
  theme: ThemeMode;
  autoSaveEnabled: boolean;
  autoSaveIntervalMs: number;
  resumeLastWorkspace: boolean;
  lastWorkspacePath: string | null;
  scheduledBackupEnabled: boolean;
  backupDirectory: string | null;
}

export interface PersistedAppState {
  settings: AppSettings;
  recentWorkspaces: RecentWorkspace[];
}

export interface WorkspaceInfo {
  id: string;
  name: string;
  rootPath: string;
  createdAt: string;
  updatedAt: string;
  hasScaffold: boolean;
}

export interface FileEntry {
  name: string;
  relativePath: string;
  isDirectory: boolean;
  extension: string | null;
  fileKind: FileKind;
  sizeBytes: number;
  modifiedAt: string;
  contentHash?: string | null;
}

export interface FileReadResult {
  relativePath: string;
  content: string;
  sizeBytes: number;
  modifiedAt: string;
  contentHash: string;
}

export interface WriteResult {
  relativePath: string;
  sizeBytes: number;
  modifiedAt: string;
  contentHash: string;
}

export interface RecentFile {
  relativePath: string;
  name: string;
  fileKind: FileKind;
  openedAt: string;
}

export interface RecoveryCheckpoint {
  relativePath: string;
  fileKind: string;
  contentText: string;
  baseHash: string | null;
  savedAt: string;
}

export interface BackupRecord {
  id: string;
  archivePath: string;
  createdAt: string;
  sizeBytes: number;
  fileCount: number;
  sha256: string;
  label: string;
}

export interface BackupVerification {
  valid: boolean;
  fileCount: number;
  sha256: string;
  message: string;
}

export interface IntegrityReport {
  healthy: boolean;
  schemaVersion: number;
  message: string;
  checkedAt: string;
}

export interface DiagnosticLogEntry {
  timestamp: string;
  level: string;
  category: string;
  message: string;
}

export interface DocumentTab {
  id: string;
  relativePath: string;
  title: string;
  kind: 'dashboard' | 'word' | 'sheet' | 'pdf';
  dirty: boolean;
  saveStatus: SaveStatus;
  contentHash?: string | null;
  meta?: {
    wordCount?: number;
    charCount?: number;
    sheetCount?: number;
    activeCell?: string;
    pageCount?: number;
    currentPage?: number;
  };
}

export interface ToastItem {
  id: string;
  title: string;
  message?: string;
  variant: 'default' | 'success' | 'warning' | 'error';
  durationMs?: number;
}

export interface UpdateState {
  checking: boolean;
  available: boolean;
  version?: string;
  notes?: string;
  publishedAt?: string;
  downloading: boolean;
  progressPercent: number;
  error?: string;
  signatureVerified?: boolean;
  lastCheckedAt?: string;
  offline?: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  autoSaveEnabled: true,
  autoSaveIntervalMs: 1500,
  resumeLastWorkspace: true,
  lastWorkspacePath: null,
  scheduledBackupEnabled: false,
  backupDirectory: null,
};

export const APP_VERSION = '1.0.0';
export const GITHUB_REPO_URL = 'https://github.com/manishvenki/OFFLY';
export const GITHUB_RELEASES_URL = 'https://github.com/manishvenki/OFFLY/releases/latest';
