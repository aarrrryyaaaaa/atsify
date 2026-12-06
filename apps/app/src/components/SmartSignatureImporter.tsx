import { useEffect, useRef, useState } from 'react';
import { getEngine } from '../engine';
import { addSignature } from '../vault/store';
import {
  blobToDataUrl,
  canvasCropToPngBytes,
  renderPdfBytesToPages,
  type PageSurface,
} from '../utils/docLoader';

type InkMode = 'umber' | 'ink' | 'vermilion' | 'original';

interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface SmartSignatureImporterProps {
  onSaved: () => Promise<void>;
  onClose?: () => void;
  compact?: boolean;
}

export function SmartSignatureImporter({
  onSaved,
  onClose,
  compact = false,
}: SmartSignatureImporterProps) {
  const [sourcePages, setSourcePages] = useState<PageSurface[]>([]);
  const [pageIdx, setPageIdx] = useState(0);
  const [rawImageBytes, setRawImageBytes] = useState<Uint8Array | null>(null);
  const [isPdfSource, setIsPdfSource] = useState(false);

  const [sigName, setSigName] = useState('TTD Import');
  const [sensitivity, setSensitivity] = useState(56);
  const [inkMode, setInkMode] = useState<InkMode>('umber');
  const [cropRect, setCropRect] = useState<CropRect | null>(null);
  const [draftCrop, setDraftCrop] = useState<CropRect | null>(null);

  const [detectedBbox, setDetectedBbox] = useState<[number, number, number, number] | null>(null);
  const [cleanBytes, setCleanBytes] = useState<Uint8Array | null>(null);
  const [cleanUrl, setCleanUrl] = useState<string | null>(null);
  const [cleanDims, setCleanDims] = useState<{ w: number; h: number } | null>(null);

  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const previewRef = useRef<HTMLDivElement | null>(null);
  const cropStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    return () => {
      if (cleanUrl) URL.revokeObjectURL(cleanUrl);
    };
  }, [cleanUrl]);

  async function ingestSignatureFile(file: File) {
    setBusy(true);
    setErrorMsg(null);
    setCropRect(null);
    setDraftCrop(null);
    setDetectedBbox(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const engine = getEngine();
      const fmt = await engine.detect(file.name, bytes);
      const baseName = file.name.replace(/\.[^.]+$/, '') || 'Scan TTD';
      setSigName(baseName);

      if (fmt === 'pdf') {
        const pages = await renderPdfBytesToPages(bytes, 2.2);
        if (pages.length === 0) throw new Error('File PDF tidak memiliki halaman');
        setSourcePages(pages);
        setPageIdx(0);
        setIsPdfSource(true);
        setRawImageBytes(null);
      } else if (['png', 'jpg', 'webp', 'bmp', 'tiff', 'gif', 'svg'].includes(fmt)) {
        let imgBytes: Uint8Array = bytes;
        let mime = 'image/png';
        if (['bmp', 'tiff', 'gif', 'svg'].includes(fmt)) {
          const conv = await engine.convert(file.name, bytes, 'png');
          const cloned = new Uint8Array(conv[0].bytes.byteLength);
          cloned.set(conv[0].bytes);
          imgBytes = cloned;
        } else if (fmt === 'jpg') {
          mime = 'image/jpeg';
        } else if (fmt === 'webp') {
          mime = 'image/webp';
        }
        const copy = new Uint8Array(imgBytes.byteLength);
        copy.set(imgBytes);
        const dataUrl = await blobToDataUrl(new Blob([copy], { type: mime }));
        const img = new Image();
        await new Promise<void>((res, rej) => {
          img.onload = () => res();
          img.onerror = () => rej(new Error('Gagal membaca gambar tanda tangan'));
          img.src = dataUrl;
        });
        setSourcePages([
          {
            width: Math.max(1, img.naturalWidth || img.width),
            height: Math.max(1, img.naturalHeight || img.height),
            dataUrl,
          },
        ]);
        setPageIdx(0);
        setIsPdfSource(false);
        setRawImageBytes(imgBytes);
      } else {
        throw new Error(`Format .${fmt} tidak didukung untuk impor TTD. Gunakan gambar (PNG/JPG/WEBP/TIFF) atau PDF.`);
      }
    } catch (err) {
      setErrorMsg(String(err));
    } finally {
      setBusy(false);
    }
  }

  const activeSurface = sourcePages[pageIdx] ?? null;

  useEffect(() => {
    if (!activeSurface) return;
    let cancelled = false;
    (async () => {
      setBusy(true);
      setErrorMsg(null);
      try {
        const engine = getEngine();
        const inputBytes =
          !isPdfSource && !cropRect && rawImageBytes
            ? rawImageBytes
            : await canvasCropToPngBytes(activeSurface.dataUrl, cropRect);

        const res = await engine.smartExtractSignature(inputBytes, sensitivity, inkMode);
        if (cancelled) return;

        // Project local crop bbox back into full source page coordinates
        const baseRect = cropRect ?? { x: 0, y: 0, w: 1, h: 1 };
        const globalBbox: [number, number, number, number] = [
          baseRect.x + res.bbox[0] * baseRect.w,
          baseRect.y + res.bbox[1] * baseRect.h,
          res.bbox[2] * baseRect.w,
          res.bbox[3] * baseRect.h,
        ];

        const copy = new Uint8Array(res.pngBytes.byteLength);
        copy.set(res.pngBytes);
        const url = URL.createObjectURL(new Blob([copy], { type: 'image/png' }));

        setDetectedBbox(globalBbox);
        setCleanBytes(res.pngBytes);
        setCleanDims({ w: res.width, h: res.height });
        setCleanUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
      } catch (err) {
        if (!cancelled) setErrorMsg(`Gagal mendeteksi TTD: ${String(err)}`);
      } finally {
        if (!cancelled) setBusy(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeSurface, isPdfSource, rawImageBytes, cropRect, sensitivity, inkMode]);

  function startMarquee(e: React.PointerEvent<HTMLDivElement>) {
    const box = previewRef.current;
    if (!box) return;
    box.setPointerCapture(e.pointerId);
    const rect = box.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    cropStartRef.current = { x, y };
    setDraftCrop({ x, y, w: 0, h: 0 });
  }

  function moveMarquee(e: React.PointerEvent<HTMLDivElement>) {
    if (!cropStartRef.current || !previewRef.current) return;
    const rect = previewRef.current.getBoundingClientRect();
    const curX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const curY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const sx = cropStartRef.current.x;
    const sy = cropStartRef.current.y;
    setDraftCrop({
      x: Math.min(sx, curX),
      y: Math.min(sy, curY),
      w: Math.abs(curX - sx),
      h: Math.abs(curY - sy),
    });
  }

  function endMarquee() {
    if (!cropStartRef.current) return;
    cropStartRef.current = null;
    if (draftCrop && draftCrop.w > 0.04 && draftCrop.h > 0.04) {
      setCropRect(draftCrop);
    }
    setDraftCrop(null);
  }

  async function saveExtractedSignature() {
    if (!cleanBytes) return;
    const copy = new Uint8Array(cleanBytes.byteLength);
    copy.set(cleanBytes);
    await addSignature(sigName || 'TTD Bersih', 'uploaded', new Blob([copy], { type: 'image/png' }));
    setSourcePages([]);
    setRawImageBytes(null);
    setCropRect(null);
    setDetectedBbox(null);
    setCleanBytes(null);
    if (cleanUrl) URL.revokeObjectURL(cleanUrl);
    setCleanUrl(null);
    await onSaved();
    if (onClose) onClose();
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Header strip */}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <h3 style={{ fontSize: compact ? 15 : 17 }}>Import Tanda Tangan (Gambar / PDF)</h3>
        {onClose && (
          <button type="button" className="para-btn para-btn--secondary para-btn--sm" onClick={onClose}>
            Tutup Panel
          </button>
        )}
      </div>

      {/* Dropzone */}
      <div
        className={`import-dropzone ${dragOver ? 'import-dropzone--active' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const f = e.dataTransfer.files?.[0];
          if (f) void ingestSignatureFile(f);
        }}
        style={{ padding: compact ? '14px 16px' : '18px 20px' }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            <strong style={{ color: 'var(--text-primary)', display: 'block', marginBottom: 2 }}>
              Pilih foto tanda tangan kertas, gambar, atau file PDF
            </strong>
            Tanda tangan dideteksi otomatis, latar kertas dibersihkan menjadi PNG transparan.
          </div>
          <label className="para-btn para-btn--warm para-btn--sm" style={{ cursor: 'pointer' }}>
            Pilih Gambar / PDF
            <input
              type="file"
              accept="image/*,.pdf"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void ingestSignatureFile(f);
                e.target.value = '';
              }}
              style={{ display: 'none' }}
            />
          </label>
        </div>
      </div>

      {errorMsg && (
        <div className="para-strip">
          <span style={{ fontSize: 13, color: 'var(--accent-primary)', fontWeight: 600 }}>{errorMsg}</span>
        </div>
      )}

      {activeSurface && (
        <div className="smart-extract-grid">
          {/* Kiri: Sumber + Bounding Box deteksi otomatis / seleksi area manual */}
          <div style={{ border: '1.5px solid var(--border-hairline)', background: 'var(--bg-canvas)', padding: 10 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 700, fontFamily: 'var(--font-mono)' }}>
                SUMBER ({isPdfSource ? `PDF HAL ${pageIdx + 1}/${sourcePages.length}` : 'GAMBAR'})
              </span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {isPdfSource && sourcePages.length > 1 && (
                  <>
                    <button
                      type="button"
                      className="para-tab para-tab--sm"
                      disabled={pageIdx === 0}
                      onClick={() => {
                        setCropRect(null);
                        setPageIdx((i) => Math.max(0, i - 1));
                      }}
                    >
                      ◀ Hal
                    </button>
                    <button
                      type="button"
                      className="para-tab para-tab--sm"
                      disabled={pageIdx >= sourcePages.length - 1}
                      onClick={() => {
                        setCropRect(null);
                        setPageIdx((i) => Math.min(sourcePages.length - 1, i + 1));
                      }}
                    >
                      Hal ▶
                    </button>
                  </>
                )}
                {cropRect && (
                  <button
                    type="button"
                    className="para-tab para-tab--sm para-tab--active"
                    onClick={() => setCropRect(null)}
                  >
                    Reset Area Penuh
                  </button>
                )}
              </div>
            </div>

            <div
              ref={previewRef}
              onPointerDown={startMarquee}
              onPointerMove={moveMarquee}
              onPointerUp={endMarquee}
              onPointerCancel={endMarquee}
              style={{
                position: 'relative',
                width: '100%',
                maxHeight: 280,
                aspectRatio: `${activeSurface.width} / ${activeSurface.height}`,
                margin: '0 auto',
                background: '#FFFFFF',
                border: '1px solid var(--border-strong)',
                cursor: 'crosshair',
                touchAction: 'none',
                overflow: 'hidden',
              }}
            >
              <img
                src={activeSurface.dataUrl}
                alt="Sumber tanda tangan"
                draggable={false}
                style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block', pointerEvents: 'none' }}
              />
              {detectedBbox && !draftCrop && (
                <div
                  key={detectedBbox.map((n) => n.toFixed(3)).join(',')}
                  className="detected-bbox-frame"
                  style={{
                    position: 'absolute',
                    left: `${detectedBbox[0] * 100}%`,
                    top: `${detectedBbox[1] * 100}%`,
                    width: `${detectedBbox[2] * 100}%`,
                    height: `${detectedBbox[3] * 100}%`,
                    border: '2px solid #D94F2A',
                    background: 'rgba(217, 79, 42, 0.08)',
                    pointerEvents: 'none',
                  }}
                >
                  <span
                    style={{
                      position: 'absolute',
                      top: -18,
                      left: 0,
                      background: '#D94F2A',
                      color: '#FFFDF9',
                      fontSize: 9,
                      fontFamily: 'var(--font-mono)',
                      fontWeight: 700,
                      padding: '2px 8px',
                      whiteSpace: 'nowrap',
                      clipPath: 'polygon(5px 0%, 100% 0%, calc(100% - 5px) 100%, 0% 100%)',
                    }}
                  >
                    TTD TERDETEKSI
                  </span>
                </div>
              )}
              {draftCrop && (
                <div
                  style={{
                    position: 'absolute',
                    left: `${draftCrop.x * 100}%`,
                    top: `${draftCrop.y * 100}%`,
                    width: `${draftCrop.w * 100}%`,
                    height: `${draftCrop.h * 100}%`,
                    border: '2px dashed #D94F2A',
                    background: 'rgba(230, 131, 58, 0.16)',
                    pointerEvents: 'none',
                  }}
                />
              )}
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 6 }}>
              Tips: Jika halaman PDF berisi banyak teks, seret kotak di sekitar TTD untuk fokus otomatis.
            </div>
          </div>

          {/* Kanan: Hasil Bersih Tanpa Background + Kontrol */}
          <div style={{ border: '1.5px solid var(--border-strong)', background: 'var(--bg-surface)', padding: 12, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 700, fontFamily: 'var(--font-mono)' }}>
                  HASIL TRANSPARAN {cleanDims ? `(${cleanDims.w}×${cleanDims.h}PX)` : ''}
                </span>
                <span className="para-badge">{busy ? 'MENDETEKSI...' : 'SIAP PAKAI'}</span>
              </div>

              <div className="warm-checkerboard" style={{ height: 132, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid var(--border-hairline)', padding: 8 }}>
                {cleanUrl ? (
                  <img
                    src={cleanUrl}
                    alt="Pratinjau TTD tanpa latar"
                    style={{ maxHeight: 114, maxWidth: '100%', objectFit: 'contain', display: 'block' }}
                  />
                ) : (
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Memproses gambar...</span>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 12, fontFamily: 'var(--font-mono)', minWidth: 102 }}>
                  Sensitivitas: {sensitivity}
                </span>
                <input
                  type="range"
                  min={15}
                  max={92}
                  value={sensitivity}
                  onChange={(e) => setSensitivity(Number(e.target.value))}
                  style={{ flex: 1, accentColor: '#D94F2A' }}
                />
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                <span style={{ fontSize: 12, color: 'var(--text-secondary)', marginRight: 2 }}>Tinta:</span>
                {(
                  [
                    ['umber', 'Umber'],
                    ['ink', 'Gelap'],
                    ['vermilion', 'Stempel'],
                    ['original', 'Asli'],
                  ] as [InkMode, string][]
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    className={`para-tab para-tab--sm ${inkMode === mode ? 'para-tab--active' : ''}`}
                    onClick={() => setInkMode(mode)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                <div className="para-input" style={{ flex: '1 1 140px' }}>
                  <input
                    value={sigName}
                    onChange={(e) => setSigName(e.target.value)}
                    placeholder="Nama tanda tangan"
                    aria-label="Nama tanda tangan hasil deteksi"
                  />
                </div>
                <button
                  type="button"
                  className="para-btn para-btn--sm"
                  onClick={() => void saveExtractedSignature()}
                  disabled={busy || !cleanBytes}
                >
                  Simpan TTD ke Brankas
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
