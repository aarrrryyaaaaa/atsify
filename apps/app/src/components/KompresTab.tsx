import { useEffect, useRef, useState } from 'react';
import { getEngine } from '../engine';
import { saveFile } from '../platform/save';
import { renderPdfBytesToPages } from '../utils/docLoader';
import { addActivityRecord } from '../vault/store';
import { ShareDocActions } from './ShareDocActions';

export type CompressPreset = 'ringan' | 'sedang' | 'maksimal';

interface KompresTabProps {
  incomingFiles?: File[] | null;
  onIncomingConsumed?: () => void;
  onSendPdfToESign: (file: File) => Promise<void>;
  onHistoryChanged?: () => Promise<void>;
}

type FileCategory = 'pdf' | 'image' | 'archive';

interface CompressQueueItem {
  id: string;
  name: string;
  bytes: Uint8Array;
  ext: string;
  category: FileCategory;
  status: 'siap' | 'memproses' | 'selesai' | 'gagal';
  outName?: string;
  outMime?: string;
  outBytes?: Uint8Array;
  error?: string;
}

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'tiff', 'tif']);

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function classifyExt(ext: string): FileCategory {
  const lower = ext.toLowerCase();
  if (lower === 'pdf') return 'pdf';
  if (IMAGE_EXTS.has(lower)) return 'image';
  return 'archive';
}

async function rasterCompressPdfViaPages(
  pdfBytes: Uint8Array,
  preset: CompressPreset,
): Promise<Uint8Array> {
  const scale = preset === 'ringan' ? 1.55 : preset === 'sedang' ? 1.2 : 0.92;
  const pages = await renderPdfBytesToPages(pdfBytes, scale);
  const engine = getEngine();
  const singlePagePdfs: Uint8Array[] = [];
  for (let i = 0; i < pages.length; i += 1) {
    const res = await fetch(pages[i].dataUrl);
    const pngBytes = new Uint8Array(await res.arrayBuffer());
    const conv = await engine.convert(`page-${i + 1}.png`, pngBytes, 'pdf');
    if (conv[0]) {
      const comp = await engine.compressPdf(conv[0].bytes, preset);
      singlePagePdfs.push(comp.bytes);
    }
  }
  return engine.mergePdfs(singlePagePdfs);
}

async function compressImageInBrowser(
  name: string,
  bytes: Uint8Array,
  ext: string,
  preset: CompressPreset,
  outputFormat: 'auto' | 'jpeg' | 'webp',
): Promise<{ outName: string; outMime: string; outBytes: Uint8Array }> {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  const srcMime =
    ext === 'png'
      ? 'image/png'
      : ext === 'webp'
        ? 'image/webp'
        : ext === 'gif'
          ? 'image/gif'
          : 'image/jpeg';
  const blobUrl = URL.createObjectURL(new Blob([copy], { type: srcMime }));
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Gagal membaca gambar'));
      img.src = blobUrl;
    });

    const maxDim = preset === 'ringan' ? 2048 : preset === 'sedang' ? 1440 : 1024;
    const quality = preset === 'ringan' ? 0.84 : preset === 'sedang' ? 0.66 : 0.46;

    let targetW = img.naturalWidth || img.width;
    let targetH = img.naturalHeight || img.height;
    if (targetW > maxDim || targetH > maxDim) {
      const ratio = Math.min(maxDim / targetW, maxDim / targetH);
      targetW = Math.max(1, Math.round(targetW * ratio));
      targetH = Math.max(1, Math.round(targetH * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Kanvas gambar tidak tersedia');

    const targetMime =
      outputFormat === 'jpeg'
        ? 'image/jpeg'
        : outputFormat === 'webp'
          ? 'image/webp'
          : 'image/webp';
    const targetExt = targetMime === 'image/jpeg' ? 'jpg' : 'webp';

    if (targetMime === 'image/jpeg') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetW, targetH);
    }
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const outBlob = await new Promise<Blob | null>((res) =>
      canvas.toBlob(res, targetMime, quality),
    );
    if (!outBlob) throw new Error('Gagal mengompres gambar');

    const outBytes = new Uint8Array(await outBlob.arrayBuffer());
    const stem = name.replace(/\.[^.]+$/, '');

    // If compressed output is somehow larger than original, keep original bytes
    if (outBytes.byteLength >= bytes.byteLength) {
      return { outName: name, outMime: srcMime, outBytes: bytes };
    }
    return {
      outName: `${stem}-compressed.${targetExt}`,
      outMime: targetMime,
      outBytes,
    };
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

export function KompresTab({
  incomingFiles,
  onIncomingConsumed,
  onSendPdfToESign,
  onHistoryChanged,
}: KompresTabProps) {
  const [queue, setQueue] = useState<CompressQueueItem[]>([]);
  const [preset, setPreset] = useState<CompressPreset>('sedang');
  const [imgFormat, setImgFormat] = useState<'auto' | 'webp' | 'jpeg'>('auto');
  const [forceDeepPdf, setForceDeepPdf] = useState(false);
  const [busyAll, setBusyAll] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [openShareId, setOpenShareId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  async function enqueueFiles(fileList: FileList | File[] | null) {
    if (!fileList || fileList.length === 0) return;
    const engine = getEngine();
    const added: CompressQueueItem[] = [];
    for (const file of Array.from(fileList)) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const ext = await engine.detect(file.name, bytes);
      added.push({
        id: `cmp-${crypto.randomUUID()}`,
        name: file.name,
        bytes,
        ext,
        category: classifyExt(ext),
        status: 'siap',
      });
    }
    setQueue((prev) => [...prev, ...added]);
  }

  useEffect(() => {
    if (incomingFiles && incomingFiles.length > 0) {
      void enqueueFiles(incomingFiles).finally(() => {
        onIncomingConsumed?.();
      });
    }
  }, [incomingFiles]);

  async function compressOne(item: CompressQueueItem) {
    setQueue((prev) =>
      prev.map((q) => (q.id === item.id ? { ...q, status: 'memproses', error: undefined } : q)),
    );

    try {
      const engine = getEngine();
      let outName = item.name;
      let outMime = 'application/octet-stream';
      let outBytes: Uint8Array;

      if (item.category === 'pdf') {
        const stats = await engine.compressPdf(item.bytes, preset);
        let best = stats.bytes;
        const savedRatio = (item.bytes.byteLength - best.byteLength) / Math.max(1, item.bytes.byteLength);
        if (forceDeepPdf || (item.bytes.byteLength > 280 * 1024 && savedRatio < 0.04)) {
          const raster = await rasterCompressPdfViaPages(item.bytes, preset);
          if (raster.byteLength < best.byteLength) {
            best = raster;
          }
        }
        const stem = item.name.replace(/\.pdf$/i, '');
        outName = `${stem}-compressed.pdf`;
        outMime = 'application/pdf';
        outBytes = best;
      } else if (item.category === 'image') {
        const res = await compressImageInBrowser(item.name, item.bytes, item.ext, preset, imgFormat);
        outName = res.outName;
        outMime = res.outMime;
        outBytes = res.outBytes;
      } else {
        // Compress document / notebook / text / arbitrary file into Deflate ZIP
        const zipped = await engine.convertMany([item.name], [item.bytes], 'zip');
        const stem = item.name.replace(/\.[^.]+$/, '');
        outName = `${stem}-compressed.zip`;
        outMime = zipped[0].mime;
        outBytes = zipped[0].bytes;
      }

      setQueue((prev) =>
        prev.map((q) =>
          q.id === item.id
            ? { ...q, status: 'selesai', outName, outMime, outBytes }
            : q,
        ),
      );

      await addActivityRecord({
        type: 'converted',
        docName: item.name,
        sourceFormat: item.ext,
        targetFormat: outName.split('.').pop() || item.ext,
        outputName: outName,
        outputMime: outMime,
        fileSize: outBytes.byteLength,
        rawBytes: outBytes,
      });
      await onHistoryChanged?.();
    } catch (err) {
      setQueue((prev) =>
        prev.map((q) =>
          q.id === item.id ? { ...q, status: 'gagal', error: String(err) } : q,
        ),
      );
    }
  }

  async function compressAll() {
    setBusyAll(true);
    for (const item of queue) {
      if (item.status === 'selesai') continue;
      await compressOne(item);
    }
    setBusyAll(false);
  }

  async function downloadAllAsZip() {
    const doneItems = queue.filter((q) => q.status === 'selesai' && q.outBytes && q.outName);
    if (doneItems.length === 0) return;
    const zipped = await getEngine().convertMany(
      doneItems.map((d) => d.outName!),
      doneItems.map((d) => d.outBytes!),
      'zip',
    );
    await saveFile(`Atsify-Compressed-${doneItems.length}-Files.zip`, zipped[0].bytes, zipped[0].mime);
  }

  const totalOrig = queue.reduce((s, q) => s + q.bytes.byteLength, 0);
  const doneItems = queue.filter((q) => q.status === 'selesai' && q.outBytes);
  const totalOut = doneItems.reduce((s, q) => s + (q.outBytes?.byteLength || 0), 0);
  const doneOrig = doneItems.reduce((s, q) => s + q.bytes.byteLength, 0);
  const totalSavedPct =
    doneOrig > 0 ? Math.max(0, Math.round(((doneOrig - totalOut) / doneOrig) * 100)) : 0;

  return (
    <div
      className="ttd-studio-root"
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        void enqueueFiles(e.dataTransfer.files);
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        onChange={(e) => {
          void enqueueFiles(e.target.files);
          e.target.value = '';
        }}
        style={{ display: 'none' }}
      />

      {/* Top Action Strip */}
      <div className="section-panel action-toolbar">
        <div className="action-toolbar__group">
          <button
            type="button"
            className="para-btn"
            onClick={() => fileInputRef.current?.click()}
          >
            + Pilih Berkas
          </button>
          <button
            type="button"
            className="para-btn para-btn--warm"
            disabled={busyAll || queue.length === 0}
            onClick={() => void compressAll()}
          >
            {busyAll ? 'Mengompres...' : `Kompres Semua (${queue.length})`}
          </button>
          {doneItems.length > 1 && (
            <button
              type="button"
              className="para-btn para-btn--secondary"
              onClick={() => void downloadAllAsZip()}
            >
              Unduh Semua (.zip)
            </button>
          )}
        </div>

        <div className="action-toolbar__metrics studio-desktop-extra">
          <span className="para-badge para-badge--warm">Antrean: {queue.length} berkas</span>
          <span className="para-badge para-badge--warm">Total Asli: {formatBytes(totalOrig)}</span>
          {doneItems.length > 0 && (
            <span className="para-badge para-badge--solid">Hemat {totalSavedPct}%</span>
          )}
        </div>
      </div>

      {/* Full-Height 3-Column Studio */}
      <div className="sign-workspace">
        {/* LEFT RAIL: Pengaturan Kompresi */}
        <aside className="studio-rail studio-rail--left">
          <div className="section-panel studio-panel studio-panel--grow">
            <div className="studio-panel__head">
              <h3 className="studio-panel__title">Tingkat Kompresi</h3>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(
                [
                  ['ringan', 'Ringan · Kualitas Tinggi', 'Detail tajam (~84% kualitas, ideal cetak)'],
                  ['sedang', 'Standar · Syarat Portal', 'Seimbang ukuran & ketajaman (< 2 MB)'],
                  ['maksimal', 'Maksimal · Ukuran Terkecil', 'Penghematan ruang paling agresif'],
                ] as const
              ).map(([lvl, title, desc]) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => {
                    setPreset(lvl);
                    setQueue((prev) => prev.map((q) => ({ ...q, status: 'siap', outBytes: undefined })));
                  }}
                  className={`pdf-preset-card ${preset === lvl ? 'pdf-preset-card--active' : ''}`}
                >
                  <strong>{title}</strong>
                  <span>{desc}</span>
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)' }}>
                Format Kompresi Gambar
              </span>
              <div className="studio-filter-row">
                {(
                  [
                    ['auto', 'Otomatis (WEBP)'],
                    ['jpeg', 'JPG'],
                  ] as const
                ).map(([fmt, label]) => (
                  <button
                    key={fmt}
                    type="button"
                    className={`para-tab para-tab--sm ${imgFormat === fmt ? 'para-tab--active' : ''}`}
                    onClick={() => setImgFormat(fmt)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 12, color: 'var(--text-secondary)', marginTop: 6, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={forceDeepPdf}
                onChange={(e) => setForceDeepPdf(e.target.checked)}
                style={{ marginTop: 2, accentColor: 'var(--accent-primary)' }}
              />
              <span>Paksa kompresi halaman scan PDF berat agar ukuran turun drastis</span>
            </label>
          </div>
        </aside>

        {/* CENTER DESK: Dropzone or Queue */}
        <div className="studio-center-col">
          <div className={`doc-stage doc-stage--empty ${dragOver ? 'doc-stage--dragover' : ''}`}>
            {queue.length === 0 ? (
              <div className="studio-empty-desk">
                <div className="doc-empty-dropzone">
                  <span className="para-badge" style={{ marginBottom: 10 }}>
                    KOMPRESI MULTI-FORMAT · 100% LOKAL
                  </span>
                  <h2 style={{ marginBottom: 8 }}>Kecilkan Ukuran PDF, Gambar &amp; Berkas</h2>
                  <p style={{ color: 'var(--text-secondary)', fontSize: 14, maxWidth: 500, margin: '0 auto 20px', lineHeight: 1.55 }}>
                    Tarik satu atau banyak berkas sekaligus ke area ini. PDF dan foto diperkecil langsung tanpa merusak keterbacaan, sedangkan dokumen kantor &amp; data dipadatkan menjadi arsip ZIP ringkas.
                  </p>
                  <button
                    type="button"
                    className="para-btn"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    Pilih Berkas untuk Dikompres
                  </button>
                </div>

                <div className="studio-steps-grid studio-desktop-extra">
                  <div className="studio-step-card">
                    <div className="studio-step-card__num">01 · KOMPRES PDF</div>
                    <div className="studio-step-card__title">Lolos Batas Portal (&lt; 2 MB)</div>
                    <p className="studio-step-card__desc">
                      Optimasi gambar tertanam &amp; metadata pada PDF agar ringan saat diunggah ke portal kerja, kampus, atau email.
                    </p>
                  </div>
                  <div className="studio-step-card">
                    <div className="studio-step-card__num">02 · KOMPRES GAMBAR</div>
                    <div className="studio-step-card__title">PNG, JPG &amp; WEBP Ringkas</div>
                    <p className="studio-step-card__desc">
                      Turunkan ukuran foto beresolusi besar hingga 80% lebih hemat dalam format WEBP atau JPG bersih.
                    </p>
                  </div>
                  <div className="studio-step-card">
                    <div className="studio-step-card__num">03 · PADATKAN ARSIP</div>
                    <div className="studio-step-card__title">Dokumen &amp; Batch ke ZIP</div>
                    <p className="studio-step-card__desc">
                      Kompres berkas DOCX, XLSX, PPTX, IPYNB, maupun banyak berkas sekaligus ke arsip `.zip` siap kirim.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
                {queue.map((item) => {
                  const savedPct =
                    item.outBytes
                      ? Math.max(
                          0,
                          Math.round(
                            ((item.bytes.byteLength - item.outBytes.byteLength) /
                              Math.max(1, item.bytes.byteLength)) *
                              100,
                          ),
                        )
                      : 0;
                  const isShareOpen = openShareId === item.id;

                  return (
                    <div key={item.id} className="section-panel" style={{ padding: '14px 16px' }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                        <div style={{ flex: '1 1 260px', minWidth: 200 }}>
                          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                            <span className="para-badge para-badge--warm">
                              {item.category === 'pdf'
                                ? 'PDF'
                                : item.category === 'image'
                                  ? `GAMBAR (${item.ext.toUpperCase()})`
                                  : `ZIP (${item.ext.toUpperCase()})`}
                            </span>
                            <strong style={{ fontSize: 14, wordBreak: 'break-word' }}>{item.name}</strong>
                          </div>

                          <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
                            Awal: {formatBytes(item.bytes.byteLength)}
                            {item.outBytes && (
                              <>
                                {' → '}
                                <strong style={{ color: 'var(--accent-primary)' }}>
                                  {formatBytes(item.outBytes.byteLength)} (Hemat {savedPct}%)
                                </strong>
                              </>
                            )}
                          </div>

                          {item.error && (
                            <div style={{ marginTop: 6, fontSize: 12, color: 'var(--accent-primary)', fontWeight: 600 }}>
                              {item.error}
                            </div>
                          )}
                        </div>

                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                          {item.status !== 'selesai' && (
                            <button
                              type="button"
                              className="para-btn para-btn--sm"
                              disabled={item.status === 'memproses'}
                              onClick={() => void compressOne(item)}
                            >
                              {item.status === 'memproses' ? 'Memproses...' : 'Kompres'}
                            </button>
                          )}

                          {item.status === 'selesai' && item.outBytes && item.outName && (
                            <>
                              <button
                                type="button"
                                className="para-btn para-btn--sm"
                                onClick={() => void saveFile(item.outName!, item.outBytes!, item.outMime!)}
                              >
                                Unduh
                              </button>
                              {item.outMime === 'application/pdf' && (
                                <button
                                  type="button"
                                  className="para-btn para-btn--warm para-btn--sm"
                                  onClick={async () => {
                                    const buf = new ArrayBuffer(item.outBytes!.byteLength);
                                    new Uint8Array(buf).set(item.outBytes!);
                                    await onSendPdfToESign(
                                      new File([buf], item.outName!, { type: 'application/pdf' }),
                                    );
                                  }}
                                >
                                  E-Sign →
                                </button>
                              )}
                              <button
                                type="button"
                                className={`para-btn para-btn--secondary para-btn--sm ${isShareOpen ? 'para-tab--active' : ''}`}
                                onClick={() => setOpenShareId(isShareOpen ? null : item.id)}
                              >
                                Bagikan
                              </button>
                            </>
                          )}

                          <button
                            type="button"
                            className="para-btn para-btn--secondary para-btn--sm"
                            onClick={() => setQueue((prev) => prev.filter((q) => q.id !== item.id))}
                          >
                            Hapus
                          </button>
                        </div>
                      </div>

                      {isShareOpen && item.outBytes && item.outName && (
                        <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border-hairline)' }}>
                          <ShareDocActions
                            compact
                            docTitle={item.outName}
                            kind="converted"
                            srcFormat={item.ext}
                            targetFormat={item.outName.split('.').pop() || item.ext}
                            fileBytes={item.outBytes}
                            fileMime={item.outMime}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT RAIL: Ringkasan Penghematan */}
        <aside className="studio-rail studio-rail--right">
          <div className="section-panel studio-panel studio-panel--grow">
            <div className="studio-panel__head">
              <h3 className="studio-panel__title">Ringkasan Kompresi</h3>
            </div>
            <div className="studio-spec-list">
              <div className="studio-spec-row">
                <span>Total Antrean</span>
                <strong>{queue.length} berkas</strong>
              </div>
              <div className="studio-spec-row">
                <span>Selesai Dikompres</span>
                <strong>{doneItems.length} berkas</strong>
              </div>
              <div className="studio-spec-row">
                <span>Ukuran Awal</span>
                <strong>{formatBytes(totalOrig)}</strong>
              </div>
              <div className="studio-spec-row">
                <span>Ukuran Akhir</span>
                <strong>{doneItems.length > 0 ? formatBytes(totalOut) : '—'}</strong>
              </div>
              <div className="studio-spec-row">
                <span>Penghematan</span>
                <strong style={{ color: 'var(--accent-primary)' }}>
                  {doneItems.length > 0 ? `${totalSavedPct}%` : '—'}
                </strong>
              </div>
            </div>

            <p className="studio-empty-slot__text" style={{ marginTop: 6 }}>
              Seluruh kompresi PDF, gambar, maupun arsip ZIP berjalan langsung di perangkat Anda tanpa batas ukuran unggahan.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
