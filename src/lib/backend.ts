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
import { browserBackend } from './browserBackend';
import { isTauriRuntime } from './platform';

async function invokeTauri<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(cmd, args);
}

/**
 * Unified backend API.
 * In Tauri 2 desktop mode, delegates to Rust commands backed by SQLite & atomic filesystem I/O.
 * In standalone browser / E2E mode, delegates to the local Indexed/Storage-backed virtual workspace.
 */
export const backend = {
  getAppState(): Promise<PersistedAppState> {
    return isTauriRuntime() ? invokeTauri('get_app_state') : browserBackend.getAppState();
  },

  saveAppSettings(settings: AppSettings): Promise<PersistedAppState> {
    return isTauriRuntime()
      ? invokeTauri('save_app_settings', { settings })
      : browserBackend.saveAppSettings(settings);
  },

  removeRecentWorkspace(path: string): Promise<PersistedAppState> {
    return isTauriRuntime()
      ? invokeTauri('remove_recent_workspace', { path })
      : browserBackend.removeRecentWorkspace(path);
  },

  openWorkspace(path: string): Promise<WorkspaceInfo> {
    return isTauriRuntime()
      ? invokeTauri('open_workspace', { path })
      : browserBackend.openWorkspace(path);
  },

  createWorkspace(parentDir: string, name: string): Promise<WorkspaceInfo> {
    return isTauriRuntime()
      ? invokeTauri('create_workspace', { parentDir, name })
      : browserBackend.createWorkspace(parentDir, name);
  },

  closeWorkspace(): Promise<void> {
    return isTauriRuntime() ? invokeTauri('close_workspace') : browserBackend.closeWorkspace();
  },

  scaffoldWorkspaceFolders(): Promise<WorkspaceInfo> {
    return isTauriRuntime()
      ? invokeTauri('scaffold_workspace_folders')
      : browserBackend.scaffoldWorkspaceFolders();
  },

  listDirectory(relativePath: string): Promise<FileEntry[]> {
    return isTauriRuntime()
      ? invokeTauri('list_directory', { relativePath })
      : browserBackend.listDirectory(relativePath);
  },

  getWorkspaceTree(): Promise<FileEntry[]> {
    return isTauriRuntime()
      ? invokeTauri('get_workspace_tree')
      : browserBackend.getWorkspaceTree();
  },

  createFolder(parentPath: string, name: string): Promise<FileEntry> {
    return isTauriRuntime()
      ? invokeTauri('create_folder', { parentPath, name })
      : browserBackend.createFolder(parentPath, name);
  },

  createFile(relativePath: string, initialContent: string): Promise<WriteResult> {
    return isTauriRuntime()
      ? invokeTauri('create_file', { relativePath, initialContent })
      : browserBackend.createFile(relativePath, initialContent);
  },

  readTextFile(relativePath: string): Promise<FileReadResult> {
    return isTauriRuntime()
      ? invokeTauri('read_text_file', { relativePath })
      : browserBackend.readTextFile(relativePath);
  },

  writeTextFileAtomic(
    relativePath: string,
    content: string,
    expectedHash?: string | null,
  ): Promise<WriteResult> {
    return isTauriRuntime()
      ? invokeTauri('write_text_file_atomic', {
          relativePath,
          content,
          expectedHash: expectedHash ?? null,
        })
      : browserBackend.writeTextFileAtomic(relativePath, content, expectedHash);
  },

  readBinaryFile(relativePath: string): Promise<FileReadResult> {
    return isTauriRuntime()
      ? invokeTauri('read_binary_file', { relativePath })
      : browserBackend.readBinaryFile(relativePath);
  },

  writeBinaryFileAtomic(
    relativePath: string,
    base64Data: string,
    expectedHash?: string | null,
  ): Promise<WriteResult> {
    return isTauriRuntime()
      ? invokeTauri('write_binary_file_atomic', {
          relativePath,
          base64Data,
          expectedHash: expectedHash ?? null,
        })
      : browserBackend.writeBinaryFileAtomic(relativePath, base64Data, expectedHash);
  },

  renameEntry(relativePath: string, newName: string): Promise<FileEntry> {
    return isTauriRuntime()
      ? invokeTauri('rename_entry', { relativePath, newName })
      : browserBackend.renameEntry(relativePath, newName);
  },

  deleteEntry(relativePath: string): Promise<void> {
    return isTauriRuntime()
      ? invokeTauri('delete_entry', { relativePath })
      : browserBackend.deleteEntry(relativePath);
  },

  copyEntry(sourcePath: string, targetDir: string): Promise<FileEntry> {
    return isTauriRuntime()
      ? invokeTauri('copy_entry', { sourcePath, targetDir })
      : browserBackend.copyEntry(sourcePath, targetDir);
  },

  moveEntry(sourcePath: string, targetDir: string): Promise<FileEntry> {
    return isTauriRuntime()
      ? invokeTauri('move_entry', { sourcePath, targetDir })
      : browserBackend.moveEntry(sourcePath, targetDir);
  },

  duplicateEntry(sourcePath: string): Promise<FileEntry> {
    return isTauriRuntime()
      ? invokeTauri('duplicate_entry', { sourcePath })
      : browserBackend.duplicateEntry(sourcePath);
  },

  getFileStat(relativePath: string): Promise<FileEntry> {
    return isTauriRuntime()
      ? invokeTauri('get_file_stat', { relativePath })
      : browserBackend.getFileStat(relativePath);
  },

  recordRecentFile(relativePath: string, name: string, fileKind: string): Promise<void> {
    return isTauriRuntime()
      ? invokeTauri('record_recent_file', { relativePath, name, fileKind })
      : browserBackend.recordRecentFile(relativePath, name, fileKind);
  },

  listRecentFiles(): Promise<RecentFile[]> {
    return isTauriRuntime()
      ? invokeTauri('list_recent_files')
      : browserBackend.listRecentFiles();
  },

  searchWorkspaceFiles(query: string): Promise<FileEntry[]> {
    return isTauriRuntime()
      ? invokeTauri('search_workspace_files', { query })
      : browserBackend.searchWorkspaceFiles(query);
  },

  saveRecoveryCheckpoint(
    relativePath: string,
    fileKind: string,
    contentText: string,
    baseHash?: string | null,
  ): Promise<void> {
    return isTauriRuntime()
      ? invokeTauri('save_recovery_checkpoint', {
          relativePath,
          fileKind,
          contentText,
          baseHash: baseHash ?? null,
        })
      : browserBackend.saveRecoveryCheckpoint(relativePath, fileKind, contentText, baseHash);
  },

  listRecoveryCheckpoints(): Promise<RecoveryCheckpoint[]> {
    return isTauriRuntime()
      ? invokeTauri('list_recovery_checkpoints')
      : browserBackend.listRecoveryCheckpoints();
  },

  clearRecoveryCheckpoint(relativePath: string): Promise<void> {
    return isTauriRuntime()
      ? invokeTauri('clear_recovery_checkpoint', { relativePath })
      : browserBackend.clearRecoveryCheckpoint(relativePath);
  },

  createBackup(destinationDir: string | null, label: string): Promise<BackupRecord> {
    return isTauriRuntime()
      ? invokeTauri('create_backup', { destinationDir, label })
      : browserBackend.createBackup(destinationDir, label);
  },

  listBackups(): Promise<BackupRecord[]> {
    return isTauriRuntime() ? invokeTauri('list_backups') : browserBackend.listBackups();
  },

  verifyBackup(archivePath: string, expectedSha256?: string | null): Promise<BackupVerification> {
    return isTauriRuntime()
      ? invokeTauri('verify_backup', { archivePath, expectedSha256: expectedSha256 ?? null })
      : browserBackend.verifyBackup(archivePath, expectedSha256);
  },

  restoreBackup(
    archivePath: string,
    destinationDir: string,
    overwrite: boolean,
  ): Promise<number> {
    return isTauriRuntime()
      ? invokeTauri('restore_backup', { archivePath, destinationDir, overwrite })
      : browserBackend.restoreBackup(archivePath, destinationDir, overwrite);
  },

  checkDatabaseIntegrity(): Promise<IntegrityReport> {
    return isTauriRuntime()
      ? invokeTauri('check_database_integrity')
      : browserBackend.checkDatabaseIntegrity();
  },

  getDiagnosticLogs(): Promise<DiagnosticLogEntry[]> {
    return isTauriRuntime()
      ? invokeTauri('get_diagnostic_logs')
      : browserBackend.getDiagnosticLogs();
  },
};
