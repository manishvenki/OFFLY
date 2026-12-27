import { APP_VERSION, GITHUB_REPO_URL, type UpdateState } from '@/types/offly';

export function isTauriRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    ('__TAURI_INTERNALS__' in window || '__TAURI__' in window)
  );
}

export async function pickFolderDialog(title: string): Promise<string | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  const { open } = await import('@tauri-apps/plugin-dialog');
  const selected = await open({ directory: true, multiple: false, title });
  return typeof selected === 'string' ? selected : null;
}

export async function pickFileDialog(
  title: string,
  filters: Array<{ name: string; extensions: string[] }>,
): Promise<string | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  const { open } = await import('@tauri-apps/plugin-dialog');
  const selected = await open({ directory: false, multiple: false, title, filters });
  return typeof selected === 'string' ? selected : null;
}

export function compareVersions(a: string, b: string): number {
  const cleanA = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const cleanB = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(cleanA.length, cleanB.length); i++) {
    const diff = (cleanA[i] ?? 0) - (cleanB[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export async function checkForUpdates(): Promise<UpdateState> {
  const checkedAt = new Date().toISOString();

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      checking: false,
      available: false,
      downloading: false,
      progressPercent: 0,
      offline: true,
      lastCheckedAt: checkedAt,
      error: 'You are currently offline. Core OFFLY features remain fully available.',
    };
  }

  if (isTauriRuntime()) {
    try {
      const { check } = await import('@tauri-apps/plugin-updater');
      const update = await check();
      if (update) {
        return {
          checking: false,
          available: true,
          version: update.version,
          notes: update.body ?? undefined,
          publishedAt: update.date ?? undefined,
          downloading: false,
          progressPercent: 0,
          signatureVerified: true,
          lastCheckedAt: checkedAt,
        };
      }
      return {
        checking: false,
        available: false,
        downloading: false,
        progressPercent: 0,
        lastCheckedAt: checkedAt,
      };
    } catch (err) {
      return {
        checking: false,
        available: false,
        downloading: false,
        progressPercent: 0,
        lastCheckedAt: checkedAt,
        error:
          err instanceof Error
            ? `Unable to verify updates: ${err.message}`
            : 'Update server unreachable. Continuing offline.',
      };
    }
  }

  // Browser preview fallback: query public GitHub Releases API read-only (optional, fails gracefully offline)
  try {
    const slug = GITHUB_REPO_URL.replace('https://github.com/', '');
    const res = await fetch(`https://api.github.com/repos/${slug}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (res.status === 404) {
      return {
        checking: false,
        available: false,
        downloading: false,
        progressPercent: 0,
        lastCheckedAt: checkedAt,
        notes: 'No published GitHub release found yet. You are running v' + APP_VERSION + '.',
      };
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      tag_name?: string;
      body?: string;
      published_at?: string;
    };
    const latest = (data.tag_name ?? '').replace(/^v/i, '');
    const isNewer = latest ? compareVersions(latest, APP_VERSION) > 0 : false;
    return {
      checking: false,
      available: isNewer,
      version: latest || undefined,
      notes: data.body ?? undefined,
      publishedAt: data.published_at ?? undefined,
      downloading: false,
      progressPercent: 0,
      signatureVerified: false,
      lastCheckedAt: checkedAt,
    };
  } catch {
    return {
      checking: false,
      available: false,
      downloading: false,
      progressPercent: 0,
      offline: true,
      lastCheckedAt: checkedAt,
      error: 'Could not reach GitHub Releases. OFFLY continues working offline.',
    };
  }
}

export async function installTauriUpdate(onProgress: (percent: number) => void): Promise<void> {
  if (!isTauriRuntime()) {
    throw new Error('Automatic in-app updates require the installed OFFLY desktop application.');
  }
  const { check } = await import('@tauri-apps/plugin-updater');
  const { relaunch } = await import('@tauri-apps/plugin-process');
  const update = await check();
  if (!update) return;
  let downloaded = 0;
  let total = 0;
  await update.downloadAndInstall((event) => {
    if (event.event === 'Started') {
      total = event.data.contentLength ?? 0;
    } else if (event.event === 'Progress') {
      downloaded += event.data.chunkLength;
      if (total > 0) {
        onProgress(Math.min(100, Math.round((downloaded / total) * 100)));
      }
    } else if (event.event === 'Finished') {
      onProgress(100);
    }
  });
  await relaunch();
}
