import { useEffect, useRef, useState } from 'react';
import { getEngine, type OutFile } from '../engine';
import { saveFile } from '../platform/save';
import { renderPdfBytesToPages } from '../utils/docLoader';
import { addActivityRecord } from '../vault/store';
import { ShareDocActions } from './ShareDocActions';

interface KonversiTabProps {
  onHistoryChanged?: () => Promise<void>;
  incomingFiles?: File[] | null;
  onIncomingConsumed?: () => void;
}

interface QueueItem {
  id: string;
  name: string;
  bytes: Uint8Array;
  srcExt: string;
  targets: string[];
  selectedTarget: string;
  progress: number;
  status: 'siap' | 'memproses' | 'selesai' | 'gagal';
  outputs: OutFile[];
  error?: string;
}

const FORMAT_LABELS: Record<string, string> = {
  pdf: 'PDF — Dokumen Portabel',
  html: 'HTML — Halaman Web',
  ipynb: 'IPYNB — Jupyter Notebook',
  docx: 'DOCX — Dokumen Word',
  xlsx: 'XLSX — Lembar Kerja',
  pptx: 'PPTX — Presentasi',
  md: 'MD — Markdown',
  txt: 'TXT — Teks Polos',
  csv: 'CSV — Tabel Dipisah Koma',
  json: 'JSON — Data Terstruktur',
  yaml: 'YAML — Konfigurasi / Data',
  png: 'PNG — Gambar Transparan',
  jpg: 'JPG — Gambar Foto',
  webp: 'WEBP — Gambar Web Ringkas',
  bmp: 'BMP — Gambar Bitmap',
  tiff: 'TIFF — Gambar Resolusi Tinggi',
  ico: 'ICO — Ikon Windows',
  gif: 'GIF — Gambar Grafis',
  svg: 'SVG — Grafis Vektor',
  zip: 'ZIP — Arsip Kompresi',
  extract: 'Ekstrak Isi Arsip (.zip)',
};

function labelForFormat(ext: string): string {
  return FORMAT_LABELS[ext.toLowerCase()] || `${ext.toUpperCase()} — Berkas`;
}

export function KonversiTab({
  onHistoryChanged,
  incomingFiles,
  onIncomingConsumed,
}: KonversiTabProps) {
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [busyAll, setBusyAll] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [openShareId, setOpenShareId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  async function convertPdfToImages(
    fileName: string,
    pdfBytes: Uint8Array,
    targetExt: 'png' | 'jpg' | 'webp',
  ): Promise<OutFile[]> {
    const pages = await renderPdfBytesToPages(pdfBytes, 2.0);
    const stem = fileName.replace(/\.pdf$/i, '');
    const mime =
      targetExt === 'jpg'
        ? 'image/jpeg'
        : targetExt === 'webp'
          ? 'image/webp'
          : 'image/png';
    const outputs: OutFile[] = [];

    for (let i = 0; i < pages.length; i += 1) {
      const pg = pages[i];
      const outName =
        pages.length === 1
          ? `${stem}.${targetExt}`
          : `${stem}-hal-${String(i + 1).padStart(2, '0')}.${targetExt}`;

      if (targetExt === 'png') {
        const res = await fetch(pg.dataUrl);
        const bytes = new Uint8Array(await res.arrayBuffer());
        outputs.push({ name: outName, mime, bytes });
      } else {
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('Gagal merender halaman PDF ke gambar'));
          img.src = pg.dataUrl;
        });
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || pg.width;
        canvas.height = img.naturalHeight || pg.height;
        const ctx = canvas.getContext('2d')!;
        if (targetExt === 'jpg') {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        ctx.drawImage(img, 0, 0);
        const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, mime, 0.92));
        if (!blob) throw new Error('Gagal mengonversi halaman PDF ke gambar');
        outputs.push({
          name: outName,
          mime,
          bytes: new Uint8Array(await blob.arrayBuffer()),
        });
      }
    }
    return outputs;
  }

  async function enqueueFiles(fileList: FileList | File[] | null) {
    if (!fileList || fileList.length === 0) return;
    const engine = getEngine();
    const added: QueueItem[] = [];
    for (const file of Array.from(fileList)) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const srcExt = await engine.detect(file.name, bytes);
      const rawTargets = await engine.supportedTargets(srcExt);
      const targets =
        srcExt === 'pdf'
          ? Array.from(new Set(['png', 'jpg', 'webp', ...rawTargets]))
          : rawTargets;
      added.push({
        id: `q-${crypto.randomUUID()}`,
        name: file.name,
        bytes,
        srcExt,
        targets,
        selectedTarget: targets[0] ?? 'zip',
        progress: 0,
        status: 'siap',
        outputs: [],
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

  function setTarget(id: string, tgt: string) {
    setQueue((prev) =>
      prev.map((q) =>
        q.id === id ? { ...q, selectedTarget: tgt, status: 'siap', outputs: [], progress: 0 } : q,
      ),
    );
  }

  async function convertSingle(item: QueueItem) {
    const engine = getEngine();
    setQueue((prev) =>
      prev.map((q) =>
        q.id === item.id ? { ...q, status: 'memproses', progress: 55, error: undefined } : q,
      ),
    );

    try {
      // Brief frame yield so the processing state transitions visibly before finishing cleanly
      const runConversion = async (): Promise<OutFile[]> => {
        if (
          item.srcExt === 'pdf' &&
          (item.selectedTarget === 'png' ||
            item.selectedTarget === 'jpg' ||
            item.selectedTarget === 'webp')
        ) {
          return convertPdfToImages(item.name, item.bytes, item.selectedTarget);
        }
        return engine.convert(item.name, item.bytes, item.selectedTarget);
      };

      const [outputs] = await Promise.all([
        runConversion(),
        new Promise<void>((res) => window.setTimeout(res, 260)),
      ]);
      setQueue((prev) =>
        prev.map((q) =>
          q.id === item.id ? { ...q, status: 'selesai', progress: 100, outputs } : q,
        ),
      );
      const primary = outputs[0];
      if (primary) {
        await addActivityRecord({
          type: 'converted',
          docName: item.name,
          sourceFormat: item.srcExt,
          targetFormat: item.selectedTarget,
          outputName: primary.name,
          outputMime: primary.mime,
          fileSize: primary.bytes.byteLength,
          rawBytes: primary.bytes,
        });
        await onHistoryChanged?.();
      }
    } catch (err) {
      setQueue((prev) =>
        prev.map((q) =>
          q.id === item.id ? { ...q, status: 'gagal', progress: 0, error: String(err) } : q,
        ),
      );
    }
  }

  async function convertAll() {
    setBusyAll(true);
    for (const item of queue) {
      if (item.status === 'selesai') continue;
      await convertSingle(item);
    }
    setBusyAll(false);
  }

  async function downloadAllZip() {
    const allOut = queue.flatMap((q) => q.outputs);
    if (allOut.length === 0) return;
    const zipped = await getEngine().convertMany(
      allOut.map((o) => o.name),
      allOut.map((o) => o.bytes),
      'zip',
    );
    await saveFile(zipped[0].name, zipped[0].bytes, zipped[0].mime);
  }

  const doneCount = queue.filter((q) => q.outputs.length > 0).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Header drop zone */}
      <div
        className={`section-panel import-dropzone ${dragOver ? 'import-dropzone--active' : ''}`}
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
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          background: dragOver ? 'var(--bg-highlight)' : 'var(--bg-surface)',
          borderStyle: dragOver ? 'dashed' : 'solid',
          borderWidth: '1.5px',
          borderColor: dragOver ? 'var(--accent-primary)' : 'var(--border-hairline)',
        }}
      >
        <div>
          <h2 style={{ marginBottom: 4 }}>Konversi Berkas</h2>
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)', maxWidth: 680 }}>
            Deteksi jenis berkas otomatis saat diimpor. Mendukung dokumen kantor (DOCX, XLSX, PPTX), PDF, Jupyter Notebook (IPYNB), HTML, Markdown, gambar, data teks, dan arsip ZIP.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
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
            onClick={() => void convertAll()}
            disabled={busyAll || queue.length === 0}
          >
            {busyAll ? 'Mengonversi...' : 'Konversi Semua'}
          </button>
          {doneCount > 1 && (
            <button type="button" className="para-btn para-btn--secondary" onClick={() => void downloadAllZip()}>
              Unduh Semua (.zip)
            </button>
          )}
        </div>
      </div>

      {/* Queue list or Rich Format Matrix Empty State */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {queue.length === 0 ? (
          <div className="conv-empty-studio">
            <div className="section-panel conv-empty-hero">
              <span className="para-badge" style={{ marginBottom: 8 }}>
                DETEKSI JENIS BERKAS OTOMATIS
              </span>
              <h3 style={{ fontSize: 19, marginBottom: 6 }}>Tarik Berkas untuk Memilih Tujuan Konversi</h3>
              <p style={{ margin: '0 auto 16px', maxWidth: 560, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                Begitu berkas dimasukkan, Atsify mengenali format aslinya dari isi berkas dan menampilkan menu dropdown format keluaran yang didukung secara bolak-balik.
              </p>
              <label className="para-btn" style={{ cursor: 'pointer' }}>
                + Impor Berkas Konversi
                <input type="file" multiple onChange={(e) => void enqueueFiles(e.target.files)} style={{ display: 'none' }} />
              </label>
            </div>

            <div className="conv-matrix-grid">
              <div className="section-panel conv-matrix-card">
                <div className="studio-step-card__num">DOKUMEN &amp; KANTOR</div>
                <strong style={{ fontSize: 15 }}>PDF, Word, Excel, PowerPoint</strong>
                <p className="studio-step-card__desc">
                  Konversi antara <code>PDF</code>, <code>DOCX</code>, <code>XLSX</code>, <code>PPTX</code>, <code>HTML</code>, <code>MD</code>, dan teks polos.
                </p>
              </div>
              <div className="section-panel conv-matrix-card">
                <div className="studio-step-card__num">JUPYTER NOTEBOOK</div>
                <strong style={{ fontSize: 15 }}>IPYNB Bolak-Balik</strong>
                <p className="studio-step-card__desc">
                  Ubah <code>.ipynb</code> ke <code>HTML</code>, <code>PDF</code>, <code>MD</code>, <code>JSON</code>, atau bangun <code>.ipynb</code> dari dokumen.
                </p>
              </div>
              <div className="section-panel conv-matrix-card">
                <div className="studio-step-card__num">GAMBAR &amp; GRAFIS</div>
                <strong style={{ fontSize: 15 }}>PNG, JPG, WEBP, SVG, ICO</strong>
                <p className="studio-step-card__desc">
                  Ubah resolusi dan format gambar termasuk <code>TIFF</code>, <code>BMP</code>, <code>GIF</code>, ikon aplikasi, atau gabungkan ke <code>PDF</code>.
                </p>
              </div>
              <div className="section-panel conv-matrix-card">
                <div className="studio-step-card__num">DATA &amp; ARSIP</div>
                <strong style={{ fontSize: 15 }}>CSV, JSON, YAML &amp; ZIP</strong>
                <p className="studio-step-card__desc">
                  Transformasi tabel &amp; konfigurasi antarformat atau bungkus serta ekstrak isi arsip <code>.zip</code> sekaligus.
                </p>
              </div>
            </div>
          </div>
        ) : (
          queue.map((item) => {
            const firstOut = item.outputs[0];
            const isShareOpen = openShareId === item.id;
            return (
              <div key={item.id} className="section-panel" style={{ padding: '14px 18px' }}>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 14,
                  }}
                >
                  {/* File info + Detected format + Progress */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 230, flex: '1 1 280px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 14.5, wordBreak: 'break-word' }}>{item.name}</strong>
                      <span className="para-badge para-badge--warm">
                        Terdeteksi: {labelForFormat(item.srcExt)}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div className="para-progress" style={{ flex: 1 }}>
                        <div
                          className={`para-progress__fill ${item.status === 'memproses' ? 'para-progress__fill--working' : ''}`}
                          style={{ width: `${item.progress}%` }}
                        />
                      </div>

                      {item.status === 'memproses' && (
                        <span className="conv-state-pill">
                          <svg className="conv-spinner" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                            <path d="M12 3a9 9 0 1 1-6.36 2.64" />
                          </svg>
                          Memproses
                        </span>
                      )}

                      {item.status === 'selesai' && (
                        <span className="conv-state-pill conv-state-pill--done">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" aria-hidden="true">
                            <path className="conv-check-draw" d="M5 12.5 10 17.5 19 6.5" />
                          </svg>
                          Selesai
                        </span>
                      )}
                    </div>

                    {item.error && (
                      <span style={{ fontSize: 12.5, color: 'var(--accent-primary)', fontWeight: 600 }}>
                        {item.error}
                      </span>
                    )}
                  </div>

                  {/* Dropdown target selector */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                    <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)' }}>
                        Konversi ke
                      </span>
                      <div className="para-select">
                        <select
                          value={item.selectedTarget}
                          onChange={(e) => setTarget(item.id, e.target.value)}
                          disabled={item.status === 'memproses'}
                          aria-label={`Format tujuan untuk ${item.name}`}
                        >
                          {item.targets.map((tgt) => (
                            <option key={tgt} value={tgt}>
                              {labelForFormat(tgt)}
                            </option>
                          ))}
                        </select>
                      </div>
                    </label>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', marginTop: 18 }}>
                      {item.status !== 'selesai' && (
                        <button
                          type="button"
                          className="para-btn para-btn--sm"
                          disabled={item.status === 'memproses'}
                          onClick={() => void convertSingle(item)}
                        >
                          {item.status === 'memproses' ? 'Memproses...' : 'Konversi'}
                        </button>
                      )}

                      {item.outputs.map((out, idx) => (
                        <button
                          key={idx}
                          type="button"
                          className="para-btn para-btn--sm"
                          onClick={() => void saveFile(out.name, out.bytes, out.mime)}
                        >
                          Unduh {out.name}
                        </button>
                      ))}

                      {item.status === 'selesai' && firstOut && (
                        <button
                          type="button"
                          className={`para-btn para-btn--secondary para-btn--sm ${isShareOpen ? 'para-tab--active' : ''}`}
                          onClick={() => setOpenShareId(isShareOpen ? null : item.id)}
                        >
                          Bagikan
                        </button>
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
                </div>

                {isShareOpen && firstOut && (
                  <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border-hairline)' }}>
                    <ShareDocActions
                      compact
                      docTitle={firstOut.name}
                      kind="converted"
                      srcFormat={item.srcExt}
                      targetFormat={item.selectedTarget}
                      fileBytes={firstOut.bytes}
                      fileMime={firstOut.mime}
                    />
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
