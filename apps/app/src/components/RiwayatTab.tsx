import { useState } from 'react';
import { saveFile } from '../platform/save';
import {
  clearActivityHistory,
  deleteActivityRecord,
  type ActivityItem,
  type ActivityType,
} from '../vault/store';
import { ShareDocActions } from './ShareDocActions';

interface RiwayatTabProps {
  history: ActivityItem[];
  existingDocIds: Set<string>;
  onRefresh: () => Promise<void>;
  onOpenWorkspaceDoc: (docId: string) => void;
}

type HistoryFilter = 'all' | ActivityType;

const FILTER_LABELS: Record<HistoryFilter, string> = {
  all: 'Semua',
  opened: 'Dibuka',
  signed: 'Ditandatangani',
  converted: 'Dikonversi',
};

const TYPE_BADGE: Record<ActivityType, string> = {
  opened: 'Dibuka',
  signed: 'Selesai TTD',
  converted: 'Dikonversi',
};

function formatDateTime(ts: number): string {
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(ts));
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function RiwayatTab({
  history,
  existingDocIds,
  onRefresh,
  onOpenWorkspaceDoc,
}: RiwayatTabProps) {
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [confirmClear, setConfirmClear] = useState(false);
  const [openShareId, setOpenShareId] = useState<string | null>(null);
  const [shareBlobBytes, setShareBlobBytes] = useState<Record<string, Uint8Array>>({});

  const visible =
    filter === 'all' ? history : history.filter((item) => item.type === filter);

  async function handleDownloadAgain(item: ActivityItem) {
    if (!item.outputBlob) return;
    const bytes = new Uint8Array(await item.outputBlob.arrayBuffer());
    await saveFile(
      item.outputName || item.docName,
      bytes,
      item.outputMime || 'application/octet-stream',
    );
  }

  async function toggleShare(item: ActivityItem) {
    if (openShareId === item.id) {
      setOpenShareId(null);
      return;
    }
    if (item.outputBlob && !shareBlobBytes[item.id]) {
      const bytes = new Uint8Array(await item.outputBlob.arrayBuffer());
      setShareBlobBytes((prev) => ({ ...prev, [item.id]: bytes }));
    }
    setOpenShareId(item.id);
  }

  async function handleClearAll() {
    await clearActivityHistory();
    setConfirmClear(false);
    setOpenShareId(null);
    await onRefresh();
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="section-panel">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            marginBottom: 14,
          }}
        >
          <div>
            <h2 style={{ marginBottom: 4 }}>Riwayat Dokumen &amp; Konversi</h2>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)' }}>
              Catatan dokumen yang dibuka, ditandatangani, dan dikonversi tersimpan di perangkat ini hingga Anda menghapusnya.
            </p>
          </div>

          {history.length > 0 && (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              {confirmClear ? (
                <>
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--accent-primary)' }}>
                    Hapus seluruh riwayat?
                  </span>
                  <button
                    type="button"
                    className="para-btn para-btn--sm"
                    onClick={() => void handleClearAll()}
                  >
                    Ya, Hapus
                  </button>
                  <button
                    type="button"
                    className="para-btn para-btn--secondary para-btn--sm"
                    onClick={() => setConfirmClear(false)}
                  >
                    Batal
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="para-btn para-btn--secondary para-btn--sm"
                  onClick={() => setConfirmClear(true)}
                >
                  Bersihkan Riwayat
                </button>
              )}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {(['all', 'opened', 'signed', 'converted'] as HistoryFilter[]).map((key) => {
            const count =
              key === 'all' ? history.length : history.filter((h) => h.type === key).length;
            return (
              <button
                key={key}
                type="button"
                className={`para-tab para-tab--sm ${filter === key ? 'para-tab--active' : ''}`}
                onClick={() => setFilter(key)}
              >
                {FILTER_LABELS[key]} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="conv-empty-studio">
          <div className="section-panel conv-empty-hero">
            <span className="para-badge para-badge--warm" style={{ marginBottom: 8 }}>
              PENYIMPANAN PERMANEN PERANGKAT
            </span>
            <h3 style={{ fontSize: 18, marginBottom: 6 }}>Belum Ada Catatan Aktivitas pada Kategori Ini</h3>
            <p style={{ margin: '0 auto', maxWidth: 540, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
              Setiap dokumen yang Anda buka, tandatangani, atau konversi akan tersimpan rapi di perangkat ini lengkap dengan tombol unduh ulang dan bagikan cepat.
            </p>
          </div>
          <div className="studio-steps-grid">
            <div className="section-panel conv-matrix-card">
              <div className="studio-step-card__num">DOKUMEN DIBUKA</div>
              <strong style={{ fontSize: 20, fontFamily: 'var(--font-display)' }}>
                {history.filter((h) => h.type === 'opened').length}
              </strong>
              <p className="studio-step-card__desc">Berkas yang dimuat ke antrean ruang kerja Tanda Tangan.</p>
            </div>
            <div className="section-panel conv-matrix-card">
              <div className="studio-step-card__num">SELESAI TANDA TANGAN</div>
              <strong style={{ fontSize: 20, fontFamily: 'var(--font-display)' }}>
                {history.filter((h) => h.type === 'signed').length}
              </strong>
              <p className="studio-step-card__desc">Dokumen resmi bersegel SHA-256 yang siap diunduh ulang kapan saja.</p>
            </div>
            <div className="section-panel conv-matrix-card">
              <div className="studio-step-card__num">BERKAS DIKONVERSI</div>
              <strong style={{ fontSize: 20, fontFamily: 'var(--font-display)' }}>
                {history.filter((h) => h.type === 'converted').length}
              </strong>
              <p className="studio-step-card__desc">Hasil konversi format dokumen, notebook, gambar, maupun arsip.</p>
            </div>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {visible.map((item) => {
            const canReopen =
              Boolean(item.workspaceDocId) && existingDocIds.has(item.workspaceDocId!);
            const isShareOpen = openShareId === item.id;
            const displayName = item.outputName || item.docName;

            return (
              <div key={item.id} className="section-panel" style={{ padding: '14px 18px' }}>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                  }}
                >
                  <div style={{ minWidth: 220, flex: '1 1 300px' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      <span
                        className={`para-badge ${item.type === 'signed' ? 'para-badge--solid' : 'para-badge--warm'}`}
                      >
                        {TYPE_BADGE[item.type]}
                      </span>
                      <strong style={{ fontSize: 14.5, wordBreak: 'break-word' }}>{displayName}</strong>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: 12,
                        fontSize: 12,
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <span>{formatDateTime(item.timestamp)}</span>
                      <span style={{ fontFamily: 'var(--font-mono)' }}>
                        {item.sourceFormat.toUpperCase()}
                        {item.targetFormat ? ` → ${item.targetFormat.toUpperCase()}` : ''}
                      </span>
                      <span>{formatSize(item.fileSize)}</span>
                      {item.pageCount && <span>{item.pageCount} halaman</span>}
                      {item.sha256 && (
                        <span style={{ fontFamily: 'var(--font-mono)' }}>
                          SHA-256: {item.sha256.slice(0, 12)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {canReopen && (
                      <button
                        type="button"
                        className="para-btn para-btn--secondary para-btn--sm"
                        onClick={() => onOpenWorkspaceDoc(item.workspaceDocId!)}
                      >
                        Buka Dokumen
                      </button>
                    )}
                    {item.outputBlob && (
                      <button
                        type="button"
                        className="para-btn para-btn--sm"
                        onClick={() => void handleDownloadAgain(item)}
                      >
                        Unduh Ulang
                      </button>
                    )}
                    {(item.type === 'signed' || item.type === 'converted') && (
                      <button
                        type="button"
                        className={`para-btn para-btn--secondary para-btn--sm ${isShareOpen ? 'para-tab--active' : ''}`}
                        onClick={() => void toggleShare(item)}
                      >
                        Bagikan
                      </button>
                    )}
                    <button
                      type="button"
                      className="para-btn para-btn--secondary para-btn--sm"
                      onClick={async () => {
                        await deleteActivityRecord(item.id);
                        await onRefresh();
                      }}
                    >
                      Hapus
                    </button>
                  </div>
                </div>

                {isShareOpen && (
                  <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border-hairline)' }}>
                    <ShareDocActions
                      compact
                      docTitle={displayName}
                      kind={item.type === 'converted' ? 'converted' : 'signed'}
                      sha256={item.sha256}
                      srcFormat={item.sourceFormat}
                      targetFormat={item.targetFormat}
                      fileBytes={shareBlobBytes[item.id]}
                      fileMime={item.outputMime}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
