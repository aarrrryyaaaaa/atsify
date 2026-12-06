export type LaunchMode = 'open' | 'esign' | 'convert';

export interface IncomingLaunchBatch {
  mode: LaunchMode;
  files: File[];
}

interface TauriLaunchFileDto {
  name: string;
  bytes_b64: string;
}

interface TauriLaunchPayload {
  mode: string;
  files: TauriLaunchFileDto[];
}

interface LaunchQueueParams {
  targetURL?: string;
  files?: Array<{
    kind?: string;
    name?: string;
    getFile: () => Promise<File>;
  }>;
}

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
    launchQueue?: {
      setConsumer: (consumer: (params: LaunchQueueParams) => void | Promise<void>) => void;
    };
  }
}

function decodeBase64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function normalizeMode(raw: string | null | undefined): LaunchMode {
  const v = (raw || '').toLowerCase();
  if (v === 'esign' || v === 'convert') return v;
  return 'open';
}

function parseModeFromUrl(urlStr?: string): LaunchMode | null {
  try {
    const u = urlStr ? new URL(urlStr, window.location.origin) : new URL(window.location.href);
    const modeParam = u.searchParams.get('mode');
    if (!modeParam) return null;
    return normalizeMode(modeParam);
  } catch {
    return null;
  }
}

async function drainSharedInboxFiles(): Promise<File[]> {
  if (typeof indexedDB === 'undefined') return [];
  return new Promise<File[]>((resolve) => {
    const req = indexedDB.open('atsify-shared-inbox', 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('files')) {
        db.createObjectStore('files', { keyPath: 'id' });
      }
    };
    req.onerror = () => resolve([]);
    req.onsuccess = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('files')) {
        db.close();
        resolve([]);
        return;
      }
      const tx = db.transaction('files', 'readwrite');
      const store = tx.objectStore('files');
      const getAllReq = store.getAll();
      getAllReq.onerror = () => {
        db.close();
        resolve([]);
      };
      getAllReq.onsuccess = () => {
        const rows = (getAllReq.result || []) as Array<{
          name: string;
          type: string;
          buffer: ArrayBuffer;
        }>;
        store.clear();
        const files = rows.map(
          (r) => new File([r.buffer], r.name || 'dokumen', { type: r.type || 'application/octet-stream' }),
        );
        tx.oncomplete = () => {
          db.close();
          resolve(files);
        };
      };
    };
  });
}

function cleanLaunchSearchParams() {
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('mode') || url.searchParams.has('shared')) {
      url.searchParams.delete('mode');
      url.searchParams.delete('shared');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    }
  } catch {
    // Ignore history state errors
  }
}

export function subscribeIncomingLaunches(
  onBatch: (batch: IncomingLaunchBatch) => void | Promise<void>,
): () => void {
  let cancelled = false;

  // 1. Desktop Tauri CLI / Windows File Explorer Right-Click & Open With
  if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
    import('@tauri-apps/api/core')
      .then(({ invoke }) => invoke<TauriLaunchPayload | null>('take_launch_payload'))
      .then((payload) => {
        if (cancelled || !payload) return;
        const files = payload.files.map((f) => {
          const bytes = decodeBase64ToBytes(f.bytes_b64);
          const buf = new ArrayBuffer(bytes.byteLength);
          new Uint8Array(buf).set(bytes);
          return new File([buf], f.name);
        });
        if (files.length > 0 || payload.mode === 'esign' || payload.mode === 'convert') {
          void onBatch({
            mode: normalizeMode(payload.mode),
            files,
          });
        }
      })
      .catch(() => {});
  }

  // 2. Installed PWA File Handling API (Windows / macOS / ChromeOS File Explorer "Open with")
  if (typeof window !== 'undefined' && window.launchQueue) {
    window.launchQueue.setConsumer(async (launchParams) => {
      if (cancelled) return;
      const handles = launchParams?.files || [];
      const files: File[] = [];
      for (const h of handles) {
        try {
          const f = await h.getFile();
          files.push(f);
        } catch {
          // Skip unreadable handles
        }
      }
      const mode =
        parseModeFromUrl(launchParams?.targetURL) ||
        parseModeFromUrl(window.location.href) ||
        'open';
      cleanLaunchSearchParams();
      if (files.length > 0) {
        await onBatch({ mode, files });
      }
    });
  }

  // 3. Mobile / Android PWA Long-Press Share Target + Shortcut URL query
  if (typeof window !== 'undefined') {
    void (async () => {
      const sharedFiles = await drainSharedInboxFiles();
      if (cancelled) return;
      const urlMode = parseModeFromUrl(window.location.href);
      if (sharedFiles.length > 0) {
        cleanLaunchSearchParams();
        await onBatch({
          mode: urlMode || 'open',
          files: sharedFiles,
        });
      } else if (urlMode === 'esign' || urlMode === 'convert') {
        cleanLaunchSearchParams();
        await onBatch({
          mode: urlMode,
          files: [],
        });
      }
    })();
  }

  return () => {
    cancelled = true;
  };
}
