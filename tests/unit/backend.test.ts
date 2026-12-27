import { beforeEach, describe, expect, it } from 'vitest';
import { browserBackend } from '@/lib/browserBackend';

describe('OFFLY Workspace Backend', () => {
  beforeEach(() => {
    browserBackend._resetForTests();
  });

  it('creates isolated workspaces with standard folders', async () => {
    const ws1 = await browserBackend.createWorkspace('C:\\Work', 'Alpha');
    await browserBackend.createFile('Documents/Word/a.html', '<p>Alpha</p>');

    const ws2 = await browserBackend.createWorkspace('C:\\Work', 'Beta');
    const ws2Tree = await browserBackend.getWorkspaceTree();
    expect(ws1.name).toBe('Alpha');
    expect(ws2.name).toBe('Beta');
    expect(ws2Tree.some((e) => e.name === 'a.html')).toBe(false);

    await browserBackend.openWorkspace(ws1.rootPath);
    const ws1Tree = await browserBackend.getWorkspaceTree();
    expect(ws1Tree.some((e) => e.name === 'a.html')).toBe(true);
  });

  it('blocks path traversal attempts', async () => {
    await browserBackend.createWorkspace('C:\\Work', 'Safe');
    await expect(browserBackend.readTextFile('../../etc/passwd')).rejects.toThrow(
      /Access outside workspace/,
    );
  });

  it('detects external modification conflicts via content hash', async () => {
    await browserBackend.createWorkspace('C:\\Work', 'ConflictTest');
    const v1 = await browserBackend.createFile('Documents/Word/doc.html', '<p>v1</p>');
    await browserBackend.writeTextFileAtomic(
      'Documents/Word/doc.html',
      '<p>v2</p>',
      v1.contentHash,
    );
    await expect(
      browserBackend.writeTextFileAtomic('Documents/Word/doc.html', '<p>stale</p>', v1.contentHash),
    ).rejects.toThrow(/conflict/i);
  });

  it('supports CRUD, rename, copy, move, duplicate, delete', async () => {
    await browserBackend.createWorkspace('C:\\Work', 'ExplorerTest');
    await browserBackend.createFolder('Documents/Word', 'Projects');
    await browserBackend.createFile('Documents/Word/note.html', '<p>hi</p>');

    const renamed = await browserBackend.renameEntry('Documents/Word/note.html', 'renamed.html');
    expect(renamed.relativePath).toBe('Documents/Word/renamed.html');

    const dup = await browserBackend.duplicateEntry(renamed.relativePath);
    expect(dup.name).toContain('Copy');

    const moved = await browserBackend.moveEntry(dup.relativePath, 'Documents/Word/Projects');
    expect(moved.relativePath).toContain('Projects/');

    await browserBackend.deleteEntry(moved.relativePath);
    const tree = await browserBackend.getWorkspaceTree();
    expect(tree.some((e) => e.relativePath === moved.relativePath)).toBe(false);
  });

  it('saves and clears recovery checkpoints', async () => {
    await browserBackend.createWorkspace('C:\\Work', 'RecoveryTest');
    await browserBackend.saveRecoveryCheckpoint('Documents/Word/draft.html', 'word', '<p>unsaved</p>');
    const list = await browserBackend.listRecoveryCheckpoints();
    expect(list).toHaveLength(1);
    expect(list[0]?.contentText).toBe('<p>unsaved</p>');

    await browserBackend.clearRecoveryCheckpoint('Documents/Word/draft.html');
    expect(await browserBackend.listRecoveryCheckpoints()).toHaveLength(0);
  });

  it('creates, verifies, and restores workspace backups with SHA-256 checksum', async () => {
    await browserBackend.createWorkspace('C:\\Work', 'BackupTest');
    await browserBackend.createFile('Documents/Word/keep.html', '<p>important</p>');
    const backup = await browserBackend.createBackup(null, 'Pre-release');

    const verified = await browserBackend.verifyBackup(backup.archivePath, backup.sha256);
    expect(verified.valid).toBe(true);

    await browserBackend.deleteEntry('Documents/Word/keep.html');
    const restoredCount = await browserBackend.restoreBackup(backup.archivePath, 'C:\\Work\\BackupTest', true);
    expect(restoredCount).toBeGreaterThanOrEqual(1);

    const file = await browserBackend.readTextFile('Documents/Word/keep.html');
    expect(file.content).toBe('<p>important</p>');
  });

  it('removes recent workspace history without deleting workspace data', async () => {
    const ws = await browserBackend.createWorkspace('C:\\Work', 'KeepMe');
    await browserBackend.removeRecentWorkspace(ws.rootPath);
    const state = await browserBackend.getAppState();
    expect(state.recentWorkspaces.some((r) => r.path === ws.rootPath)).toBe(false);

    // Reopening proves folder wasn't deleted
    const reopened = await browserBackend.openWorkspace(ws.rootPath);
    expect(reopened.id).toBe(ws.id);
  });
});
