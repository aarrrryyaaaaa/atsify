import { openDB, type DBSchema } from 'idb';
import { getEngine, type Placement } from '../engine';

export type SignatureKind = 'drawn' | 'uploaded' | 'initial';

export interface SignatureItem {
  id: string;
  name: string;
  kind: SignatureKind;
  png: Blob;
  createdAt: number;
}

export type DocStatus = 'waiting' | 'done';

export interface StoredPlacement extends Placement {
  uid: string;
}

export interface WorkspaceDoc {
  id: string;
  name: string;
  sourceFormat: string;
  signableKind: 'pdf' | 'image';
  signableBytes: Blob;
  pageCount: number;
  fileSize: number;
  status: DocStatus;
  placements: StoredPlacement[];
  signedBytes?: Blob;
  signedName?: string;
  signedMime?: string;
  sha256?: string;
  createdAt: number;
  updatedAt: number;
  signedAt?: number;
}

export type ActivityType = 'opened' | 'signed' | 'converted';

export interface ActivityItem {
  id: string;
  type: ActivityType;
  docName: string;
  sourceFormat: string;
  targetFormat?: string;
  outputName?: string;
  outputMime?: string;
  outputBlob?: Blob;
  fileSize: number;
  pageCount?: number;
  sha256?: string;
  workspaceDocId?: string;
  timestamp: number;
}

interface AtsifyDB extends DBSchema {
  signatures: {
    key: string;
    value: SignatureItem;
  };
  workspaceDocs: {
    key: string;
    value: WorkspaceDoc;
  };
  activityHistory: {
    key: string;
    value: ActivityItem;
  };
}

const MAX_HISTORY_BLOB_BYTES = 15 * 1024 * 1024;

const dbPromise = openDB<AtsifyDB>('atsify', 2, {
  upgrade(db) {
    if (!db.objectStoreNames.contains('signatures')) {
      db.createObjectStore('signatures', { keyPath: 'id' });
    }
    if (!db.objectStoreNames.contains('workspaceDocs')) {
      db.createObjectStore('workspaceDocs', { keyPath: 'id' });
    }
    if (!db.objectStoreNames.contains('activityHistory')) {
      db.createObjectStore('activityHistory', { keyPath: 'id' });
    }
  },
});

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      return await navigator.storage.persist();
    }
  } catch {
    // Ignore storage persistence denial in restricted contexts
  }
  return false;
}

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

export async function listWorkspaceDocs(): Promise<WorkspaceDoc[]> {
  const db = await dbPromise;
  const items = await db.getAll('workspaceDocs');
  return items.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveWorkspaceDoc(doc: WorkspaceDoc): Promise<void> {
  const db = await dbPromise;
  await db.put('workspaceDocs', doc);
}

export async function deleteWorkspaceDoc(id: string): Promise<void> {
  const db = await dbPromise;
  await db.delete('workspaceDocs', id);
}

export async function clearWorkspaceDocs(): Promise<void> {
  const db = await dbPromise;
  await db.clear('workspaceDocs');
}

export async function listActivityHistory(): Promise<ActivityItem[]> {
  const db = await dbPromise;
  const items = await db.getAll('activityHistory');
  return items.sort((a, b) => b.timestamp - a.timestamp);
}

export async function addActivityRecord(
  input: Omit<ActivityItem, 'id' | 'timestamp'> & { rawBytes?: Uint8Array },
): Promise<ActivityItem> {
  const { rawBytes, ...rest } = input;
  let outputBlob = rest.outputBlob;
  if (!outputBlob && rawBytes && rawBytes.byteLength <= MAX_HISTORY_BLOB_BYTES) {
    const copy = new Uint8Array(rawBytes.byteLength);
    copy.set(rawBytes);
    outputBlob = new Blob([copy], {
      type: rest.outputMime || 'application/octet-stream',
    });
  }

  const record: ActivityItem = {
    ...rest,
    outputBlob,
    id: `act-${crypto.randomUUID()}`,
    timestamp: Date.now(),
  };
  const db = await dbPromise;
  await db.put('activityHistory', record);
  return record;
}

export async function deleteActivityRecord(id: string): Promise<void> {
  const db = await dbPromise;
  await db.delete('activityHistory', id);
}

export async function clearActivityHistory(): Promise<void> {
  const db = await dbPromise;
  await db.clear('activityHistory');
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
