import { openDB, type DBSchema } from 'idb';
import { getEngine } from '../engine';

export type SignatureKind = 'drawn' | 'uploaded' | 'initial';

export interface SignatureItem {
  id: string;
  name: string;
  kind: SignatureKind;
  png: Blob;
  createdAt: number;
}

interface AtsifyDB extends DBSchema {
  signatures: {
    key: string;
    value: SignatureItem;
  };
}

const dbPromise = openDB<AtsifyDB>('atsify', 1, {
  upgrade(db) {
    if (!db.objectStoreNames.contains('signatures')) {
      db.createObjectStore('signatures', { keyPath: 'id' });
    }
  },
});

export async function listSignatures(): Promise<SignatureItem[]> {
  const db = await dbPromise;
  const items = await db.getAll('signatures');
  return items.sort((a, b) => b.createdAt - a.createdAt);
}

export async function addSignature(
  name: string,
  kind: SignatureKind,
  pngBlob: Blob,
): Promise<SignatureItem> {
  const item: SignatureItem = {
    id: `sig-${crypto.randomUUID()}`,
    name: name.trim() || 'Tanda Tangan',
    kind,
    png: pngBlob,
    createdAt: Date.now(),
  };
  const db = await dbPromise;
  await db.put('signatures', item);
  return item;
}

export async function deleteSignature(id: string): Promise<void> {
  const db = await dbPromise;
  await db.delete('signatures', id);
}

interface ExportedRecord {
  id: string;
  name: string;
  kind: SignatureKind;
  createdAt: number;
  pngBase64: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export async function exportEncryptedVault(passphrase: string): Promise<Uint8Array> {
  const items = await listSignatures();
  const payload: ExportedRecord[] = [];
  for (const item of items) {
    const buf = new Uint8Array(await item.png.arrayBuffer());
    payload.push({
      id: item.id,
      name: item.name,
      kind: item.kind,
      createdAt: item.createdAt,
      pngBase64: bytesToBase64(buf),
    });
  }
  const plain = new TextEncoder().encode(JSON.stringify(payload));
  return getEngine().vaultEncrypt(plain, passphrase);
}

export async function importEncryptedVault(
  blob: Uint8Array,
  passphrase: string,
): Promise<number> {
  const plain = await getEngine().vaultDecrypt(blob, passphrase);
  const parsed = JSON.parse(new TextDecoder().decode(plain)) as ExportedRecord[];
  const db = await dbPromise;
  for (const rec of parsed) {
    const bytes = base64ToBytes(rec.pngBase64);
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    await db.put('signatures', {
      id: rec.id,
      name: rec.name,
      kind: rec.kind,
      createdAt: rec.createdAt,
      png: new Blob([copy], { type: 'image/png' }),
    });
  }
  return parsed.length;
}
