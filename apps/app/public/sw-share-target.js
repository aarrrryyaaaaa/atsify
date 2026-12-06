const SHARE_DB_NAME = 'atsify-shared-inbox';
const SHARE_STORE_NAME = 'files';

function openShareDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(SHARE_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SHARE_STORE_NAME)) {
        db.createObjectStore(SHARE_STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function storeSharedFiles(files) {
  if (!files || files.length === 0) return;
  const db = await openShareDb();
  const entries = [];
  for (const f of files) {
    if (f && typeof f.arrayBuffer === 'function') {
      const buf = await f.arrayBuffer();
      entries.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        name: f.name || 'dokumen',
        type: f.type || 'application/octet-stream',
        buffer: buf,
        createdAt: Date.now(),
      });
    }
  }
  if (entries.length === 0) {
    db.close();
    return;
  }
  await new Promise((resolve, reject) => {
    const tx = db.transaction(SHARE_STORE_NAME, 'readwrite');
    const store = tx.objectStore(SHARE_STORE_NAME);
    for (const item of entries) {
      store.put(item);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'POST') return;
  const url = new URL(event.request.url);
  if (url.searchParams.get('share-target') !== '1') return;

  event.respondWith(
    (async () => {
      try {
        const formData = await event.request.formData();
        const files = formData.getAll('files');
        await storeSharedFiles(files);
      } catch {
        // Ignore malformed share payloads and still open the app cleanly
      }
      const targetUrl = new URL('./', url);
      targetUrl.searchParams.set('mode', 'open');
      targetUrl.searchParams.set('shared', '1');
      return Response.redirect(targetUrl.toString(), 303);
    })(),
  );
});
