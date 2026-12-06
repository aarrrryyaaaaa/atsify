import { useEffect, useRef, useState } from 'react';
import { getEngine, type Placement } from '../engine';
import { saveFile } from '../platform/save';
import type { SignatureItem } from '../vault/store';
import {
  loadAnyDocumentForSigning,
  renderPdfBytesToPages,
  type PageSurface,
} from '../utils/docLoader';
import { SmartSignatureImporter } from './SmartSignatureImporter';

interface TandaTanganTabProps {
  signatures: SignatureItem[];
  onRefresh: () => Promise<void>;
}

interface ActivePlacement extends Placement {
  uid: string;
}

const ACCEPTED_DOC_TYPES =
  '.pdf,.docx,.xlsx,.pptx,.png,.jpg,.jpeg,.webp,.svg,.bmp,.tiff,.txt,.md,.csv,.html,.json,.yaml,.yml';

export function TandaTanganTab({ signatures, onRefresh }: TandaTanganTabProps) {
  const [docName, setDocName] = useState<string>('');
  const [sourceFormat, setSourceFormat] = useState<string>('');
  const [docBytes, setDocBytes] = useState<Uint8Array | null>(null);
  const [docKind, setDocKind] = useState<'pdf' | 'image' | null>(null);
  const [pages, setPages] = useState<PageSurface[]>([]);
  const [currentPage, setCurrentPage] = useState(0);
  const [zoom, setZoom] = useState(1.0);
  const [exportFmt, setExportFmt] = useState<'pdf' | 'png'>('pdf');

  const [placements, setPlacements] = useState<ActivePlacement[]>([]);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [shaResult, setShaResult] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragOverDoc, setDragOverDoc] = useState(false);
  const [showSigImporter, setShowSigImporter] = useState(false);

  // Final flattened signed preview state
  const [finalPreviewPages, setFinalPreviewPages] = useState<PageSurface[]>([]);
  const [finalPreviewIdx, setFinalPreviewIdx] = useState(0);
  const [finalSignedOut, setFinalSignedOut] = useState<{
    name: string;
    mime: string;
    bytes: Uint8Array;
    sha256: string;
  } | null>(null);

  const [sigUrls, setSigUrls] = useState<Record<string, string>>({});
  const stageRef = useRef<HTMLDivElement | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const [stageAvailWidth, setStageAvailWidth] = useState<number>(660);

  useEffect(() => {
    const urls: Record<string, string> = {};
    for (const s of signatures) {
      urls[s.id] = URL.createObjectURL(s.png);
    }
    setSigUrls(urls);
    return () => Object.values(urls).forEach((u) => URL.revokeObjectURL(u));
  }, [signatures]);

  useEffect(() => {
    const el = stageContainerRef.current;
    if (!el) return;
    const updateWidth = () => {
      const w = el.clientWidth;
      if (w > 0) {
        const pad = w < 460 ? 16 : 36;
        setStageAvailWidth(Math.max(240, w - pad));
      }
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  async function handleIngestDocument(name: string, bytes: Uint8Array) {
    setBusy(true);
    setStatusMsg(null);
    setShaResult(null);
    setPlacements([]);
    setSelectedUid(null);
    setFinalPreviewPages([]);
    setFinalSignedOut(null);
    try {
      const loaded = await loadAnyDocumentForSigning(name, bytes);
      setDocName(loaded.docName);
      setSourceFormat(loaded.sourceFormat.toUpperCase());
      setDocBytes(loaded.signableBytes);
      setDocKind(loaded.signableKind);
      setPages(loaded.pages);
      setCurrentPage(0);
      setZoom(1.0);
      setStatusMsg(
        `Dokumen "${loaded.docName}" (${loaded.pages.length} halaman) siap ditandatangani.`,
      );
    } catch (err) {
      setStatusMsg(`Gagal membuka dokumen: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const bytes = new Uint8Array(await file.arrayBuffer());
    await handleIngestDocument(file.name, bytes);
    e.target.value = '';
  }

  function addPlacementFromVault(sig: SignatureItem) {
    if (!pages[currentPage]) return;
    const uid = `pl-${crypto.randomUUID()}`;
    const item: ActivePlacement = {
      uid,
      page: currentPage,
      x: 0.34,
      y: 0.64,
      w: 0.28,
      h: 0.12,
      rotation: 0,
      asset_id: sig.id,
    };
    setPlacements((prev) => [...prev, item]);
    setSelectedUid(uid);
  }

  function startDragOrResize(
    e: React.PointerEvent<HTMLElement>,
    uid: string,
    mode: 'move' | 'resize',
  ) {
    e.stopPropagation();
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);
    setSelectedUid(uid);
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const initial = placements.find((p) => p.uid === uid);
    if (!initial) return;

    function onMove(ev: PointerEvent) {
      const dx = (ev.clientX - startX) / rect.width;
      const dy = (ev.clientY - startY) / rect.height;
      setPlacements((prev) =>
        prev.map((p) => {
          if (p.uid !== uid) return p;
          if (mode === 'move') {
            return {
              ...p,
              x: Math.max(0, Math.min(1 - p.w, initial!.x + dx)),
              y: Math.max(0, Math.min(1 - p.h, initial!.y + dy)),
            };
          }
          return {
            ...p,
            w: Math.max(0.08, Math.min(1 - p.x, initial!.w + dx)),
            h: Math.max(0.05, Math.min(1 - p.y, initial!.h + dy)),
          };
        }),
      );
    }

    function onUp() {
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', onUp);
      target.removeEventListener('pointercancel', onUp);
    }
    target.addEventListener('pointermove', onMove);
    target.addEventListener('pointerup', onUp);
    target.addEventListener('pointercancel', onUp);
  }

  function rotateSelected(delta: number) {
    if (!selectedUid) return;
    setPlacements((prev) =>
      prev.map((p) =>
        p.uid === selectedUid ? { ...p, rotation: (p.rotation + delta + 360) % 360 } : p,
      ),
    );
  }

  function applyToAllPages() {
    const sel = placements.find((p) => p.uid === selectedUid);
    if (!sel || pages.length <= 1) return;
    const clones: ActivePlacement[] = [];
    for (let i = 0; i < pages.length; i++) {
      if (i === sel.page) continue;
      clones.push({ ...sel, uid: `pl-${crypto.randomUUID()}`, page: i });
    }
    setPlacements((prev) => [...prev, ...clones]);
    setStatusMsg(`Tanda tangan diterapkan ke seluruh ${pages.length} halaman.`);
  }

  function deleteSelected() {
    if (!selectedUid) return;
    setPlacements((prev) => prev.filter((p) => p.uid !== selectedUid));
    setSelectedUid(null);
  }

  async function buildSignedOutput() {
    if (!docBytes || !docKind || placements.length === 0) return null;
    const assets: Record<string, Uint8Array> = {};
    for (const p of placements) {
      if (!assets[p.asset_id]) {
        const item = signatures.find((s) => s.id === p.asset_id);
        if (item) {
          assets[p.asset_id] = new Uint8Array(await item.png.arrayBuffer());
        }
      }
    }
    const cleanPlacements: Placement[] = placements.map(({ uid: _uid, ...rest }) => rest);
    const outType = docKind === 'pdf' ? 'pdf' : exportFmt;
    const result =
      docKind === 'pdf'
        ? await getEngine().signPdf(docBytes, cleanPlacements, assets)
        : await getEngine().signImage(docBytes, cleanPlacements, assets, outType);

    const ext = outType === 'png' ? 'png' : 'pdf';
    const mime = ext === 'png' ? 'image/png' : 'application/pdf';
    const outName = docName.replace(/\.[^.]+$/, '') + `-signed.${ext}`;
    return {
      name: outName,
      mime,
      bytes: result.bytes,
      sha256: result.sha256,
      ext,
    };
  }

  async function handlePreviewSigned() {
    setBusy(true);
    setStatusMsg(null);
    try {
      const built = await buildSignedOutput();
      if (!built) return;
      let rendered: PageSurface[];
      if (built.ext === 'pdf') {
        rendered = await renderPdfBytesToPages(built.bytes, 1.5);
      } else {
        const copy = new Uint8Array(built.bytes.byteLength);
        copy.set(built.bytes);
        const url = URL.createObjectURL(new Blob([copy], { type: 'image/png' }));
        const img = new Image();
        await new Promise<void>((res) => {
          img.onload = () => res();
          img.src = url;
        });
        rendered = [{ width: img.width, height: img.height, dataUrl: url }];
      }
      setFinalSignedOut({
        name: built.name,
        mime: built.mime,
        bytes: built.bytes,
        sha256: built.sha256,
      });
      setFinalPreviewPages(rendered);
      setFinalPreviewIdx(Math.min(currentPage, Math.max(0, rendered.length - 1)));
      setShaResult(built.sha256);
    } catch (err) {
      setStatusMsg(`Gagal membuat pratinjau hasil akhir: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  }

  async function finalizeAndSave() {
    setBusy(true);
    setStatusMsg(null);
    try {
      const built = await buildSignedOutput();
      if (!built) return;
      setShaResult(built.sha256);
      setStatusMsg(`Dokumen "${built.name}" berhasil ditandatangani.`);
      await saveFile(built.name, built.bytes, built.mime);
    } catch (err) {
      setStatusMsg(`Gagal menandatangani dokumen: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  }

  const activePage = pages[currentPage];
  const pagePlacements = placements.filter((p) => p.page === currentPage);
  const baseRenderWidth = activePage
    ? Math.min(Math.min(720, activePage.width), stageAvailWidth)
    : 600;
  const stagePixelWidth = Math.round(baseRenderWidth * zoom);

  return (
    <div
      style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOverDoc(true);
      }}
      onDragLeave={() => setDragOverDoc(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOverDoc(false);
        const file = e.dataTransfer.files?.[0];
        if (file) {
          void file.arrayBuffer().then((buf) => handleIngestDocument(file.name, new Uint8Array(buf)));
        }
      }}
    >
      {/* Top Action Strip */}
      <div className={`section-panel action-toolbar ${!activePage ? 'action-toolbar--empty-doc' : ''}`}>
        <div className="action-toolbar__group">
          <label className="para-btn action-toolbar__import-btn" style={{ cursor: 'pointer' }}>
            Import Dokumen
            <input
              type="file"
              accept={ACCEPTED_DOC_TYPES}
              onChange={(e) => void handleFileSelect(e)}
              style={{ display: 'none' }}
            />
          </label>
          <button
            type="button"
            className={`para-btn para-btn--secondary ${showSigImporter ? 'para-tab--active' : ''}`}
            onClick={() => setShowSigImporter((v) => !v)}
          >
            + Import TTD (Gambar / PDF)
          </button>
          {docName && (
            <span className="para-badge">
              {docName} {sourceFormat ? `· ${sourceFormat}` : ''}
            </span>
          )}
        </div>

        {activePage && (
          <div className="action-toolbar__group">
            {selectedUid && (
              <>
                <button type="button" className="para-btn para-btn--secondary para-btn--sm" onClick={() => rotateSelected(-15)}>
                  -15°
                </button>
                <button type="button" className="para-btn para-btn--secondary para-btn--sm" onClick={() => rotateSelected(15)}>
                  +15°
                </button>
                <button type="button" className="para-btn para-btn--secondary para-btn--sm" onClick={() => rotateSelected(90)}>
                  +90°
                </button>
                {pages.length > 1 && (
                  <button type="button" className="para-btn para-btn--secondary para-btn--sm" onClick={applyToAllPages}>
                    Semua Hal
                  </button>
                )}
                <button type="button" className="para-btn para-btn--secondary para-btn--sm" onClick={deleteSelected}>
                  Hapus TTD
                </button>
              </>
            )}
            <button
              type="button"
              className="para-btn para-btn--secondary"
              onClick={() => void handlePreviewSigned()}
              disabled={busy || !docBytes || placements.length === 0}
            >
              Pratinjau Hasil
            </button>
            <button
              type="button"
              className="para-btn para-btn--warm"
              onClick={() => void finalizeAndSave()}
              disabled={busy || !docBytes || placements.length === 0}
            >
              {busy ? 'Memproses...' : 'Simpan & Unduh'}
            </button>
          </div>
        )}
      </div>

      {/* Collapsible Smart Signature Importer */}
      {showSigImporter && (
        <div className="section-panel" style={{ borderColor: 'var(--accent-primary)' }}>
          <SmartSignatureImporter
            compact
            onClose={() => setShowSigImporter(false)}
            onSaved={async () => {
              setStatusMsg('Tanda tangan baru siap digunakan di panel Brankas.');
              await onRefresh();
            }}
          />
        </div>
      )}

      {statusMsg && (
        <div className="para-strip">
          <span style={{ fontSize: 13 }}>{statusMsg}</span>
          {shaResult && (
            <span className="para-badge para-badge--solid" style={{ wordBreak: 'break-all' }}>
              SHA-256: {shaResult.slice(0, 16)}...
            </span>
          )}
        </div>
      )}

      {/* Workspace 3 kolom desktop -> 2 kolom tablet -> stack mobile */}
      <div className="sign-workspace">
        {/* Thumbnails (vertical sidebar desktop, horizontal filmstrip mobile, hidden when empty on mobile) */}
        <div className={`section-panel page-strip-panel ${pages.length === 0 ? 'page-strip-panel--empty' : ''}`}>
          <div className="page-strip__title">Halaman ({pages.length})</div>
          <div className="page-strip__list">
            {pages.length === 0 ? (
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Belum ada dokumen</span>
            ) : (
              pages.map((pg, idx) => (
                <button
                  key={idx}
                  type="button"
                  className={`page-thumb-btn ${idx === currentPage ? 'page-thumb-btn--active' : ''}`}
                  onClick={() => setCurrentPage(idx)}
                >
                  <img src={pg.dataUrl} alt={`Hal ${idx + 1}`} style={{ width: '100%', display: 'block' }} />
                  <div style={{ fontSize: 11, fontFamily: 'var(--font-mono)', marginTop: 4 }}>Hal {idx + 1}</div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Center Document Preview Stage */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
          {activePage && (
            <div className="preview-controls-bar">
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  type="button"
                  className="para-tab para-tab--sm"
                  disabled={currentPage === 0}
                  onClick={() => setCurrentPage((p) => Math.max(0, p - 1))}
                >
                  ◀
                </button>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 700 }}>
                  Hal {currentPage + 1} / {pages.length}
                </span>
                <button
                  type="button"
                  className="para-tab para-tab--sm"
                  disabled={currentPage >= pages.length - 1}
                  onClick={() => setCurrentPage((p) => Math.min(pages.length - 1, p + 1))}
                >
                  ▶
                </button>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                <button
                  type="button"
                  className="para-tab para-tab--sm"
                  onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.25).toFixed(2)))}
                >
                  −
                </button>
                <button
                  type="button"
                  className="para-tab para-tab--sm para-tab--active"
                  onClick={() => setZoom(1.0)}
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  type="button"
                  className="para-tab para-tab--sm"
                  onClick={() => setZoom((z) => Math.min(2.0, +(z + 0.25).toFixed(2)))}
                >
                  +
                </button>
                {docKind === 'image' && (
                  <button
                    type="button"
                    className="para-tab para-tab--sm"
                    onClick={() => setExportFmt((f) => (f === 'pdf' ? 'png' : 'pdf'))}
                  >
                    Output: {exportFmt.toUpperCase()}
                  </button>
                )}
              </div>
            </div>
          )}

          <div
            ref={stageContainerRef}
            className={`doc-stage ${dragOverDoc ? 'doc-stage--dragover' : ''}`}
          >
            {!activePage ? (
              <div className="doc-empty-dropzone">
                <h2 style={{ marginBottom: 8 }}>Buka Dokumen untuk Ditandatangani</h2>
                <p style={{ color: 'var(--text-secondary)', fontSize: 14, maxWidth: 460, margin: '0 auto 20px' }}>
                  Tarik berkas ke sini atau pilih dari perangkat. Mendukung PDF, DOCX, XLSX, PPTX, gambar, dan berkas teks.
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
                  <label className="para-btn" style={{ cursor: 'pointer' }}>
                    Pilih Dokumen
                    <input
                      type="file"
                      accept={ACCEPTED_DOC_TYPES}
                      onChange={(e) => void handleFileSelect(e)}
                      style={{ display: 'none' }}
                    />
                  </label>
                  <button
                    type="button"
                    className="para-btn para-btn--secondary"
                    onClick={() => setShowSigImporter(true)}
                  >
                    Import TTD (Gambar / PDF)
                  </button>
                </div>
              </div>
            ) : (
              <div
                key={`${docName}-${currentPage}`}
                ref={stageRef}
                className="doc-page-box doc-page-box--anim"
                style={{
                  width: stagePixelWidth,
                  aspectRatio: `${activePage.width} / ${activePage.height}`,
                }}
                onPointerDown={() => setSelectedUid(null)}
              >
                <img
                  src={activePage.dataUrl}
                  alt={`Pratinjau halaman ${currentPage + 1}`}
                  draggable={false}
                  style={{ width: '100%', height: '100%', display: 'block', pointerEvents: 'none' }}
                />
                {pagePlacements.map((p) => {
                  const isActive = p.uid === selectedUid;
                  return (
                    <div
                      key={p.uid}
                      className={`sig-overlay ${isActive ? 'sig-overlay--active' : ''}`}
                      onPointerDown={(e) => startDragOrResize(e, p.uid, 'move')}
                      style={{
                        left: `${p.x * 100}%`,
                        top: `${p.y * 100}%`,
                        width: `${p.w * 100}%`,
                        height: `${p.h * 100}%`,
                        transform: `rotate(${p.rotation}deg)`,
                      }}
                    >
                      {sigUrls[p.asset_id] && (
                        <img
                          src={sigUrls[p.asset_id]}
                          alt="TTD"
                          draggable={false}
                          style={{ width: '100%', height: '100%', objectFit: 'contain', pointerEvents: 'none' }}
                        />
                      )}
                      {isActive && (
                        <div
                          className="sig-handle"
                          onPointerDown={(e) => startDragOrResize(e, p.uid, 'resize')}
                          title="Seret untuk ubah ukuran"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Panel Pilih TTD */}
        <div className="section-panel vault-picker-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <h3 style={{ fontSize: 14 }}>Pilih TTD ({signatures.length})</h3>
            <button
              type="button"
              className="para-tab para-tab--sm"
              onClick={() => setShowSigImporter(true)}
            >
              + Import
            </button>
          </div>
          {signatures.length === 0 ? (
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <span>Brankas masih kosong. Import scan/PDF tanda tangan Anda dengan klik tombol di atas.</span>
              <button
                type="button"
                className="para-btn para-btn--warm para-btn--sm"
                onClick={() => setShowSigImporter(true)}
              >
                Import TTD Sekarang
              </button>
            </div>
          ) : (
            <div className="vault-picker__list">
              {signatures.map((sig) => (
                <button
                  key={sig.id}
                  type="button"
                  disabled={!activePage}
                  className="vault-picker__item"
                  onClick={() => addPlacementFromVault(sig)}
                  style={{ cursor: activePage ? 'pointer' : 'not-allowed' }}
                >
                  <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {sig.name}
                  </div>
                  <div className="warm-checkerboard" style={{ height: 48, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 4 }}>
                    {sigUrls[sig.id] && (
                      <img src={sigUrls[sig.id]} alt={sig.name} style={{ maxHeight: 40, maxWidth: '100%', objectFit: 'contain' }} />
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Modal Pratinjau Hasil Akhir Dokumen Bertanda Tangan */}
      {finalSignedOut && finalPreviewPages.length > 0 && (
        <div className="preview-modal-backdrop" role="dialog" aria-modal="true" aria-label="Pratinjau Dokumen Bertanda Tangan">
          <div className="preview-modal">
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, paddingBottom: 12, borderBottom: '1.5px solid var(--border-hairline)' }}>
              <div>
                <h3 style={{ fontSize: 17 }}>
                  {finalSignedOut.name} ({Math.round(finalSignedOut.bytes.byteLength / 1024)} KB)
                </h3>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-secondary)', wordBreak: 'break-all', marginTop: 2 }}>
                  SHA-256: {finalSignedOut.sha256}
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button
                  type="button"
                  className="para-btn para-btn--warm"
                  onClick={() => void saveFile(finalSignedOut.name, finalSignedOut.bytes, finalSignedOut.mime)}
                >
                  Unduh File Ini
                </button>
                <button
                  type="button"
                  className="para-btn para-btn--secondary"
                  onClick={() => {
                    setFinalSignedOut(null);
                    setFinalPreviewPages([]);
                  }}
                >
                  Tutup
                </button>
              </div>
            </div>

            {finalPreviewPages.length > 1 && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, padding: '10px 0' }}>
                <button
                  type="button"
                  className="para-tab para-tab--sm"
                  disabled={finalPreviewIdx === 0}
                  onClick={() => setFinalPreviewIdx((i) => Math.max(0, i - 1))}
                >
                  ◀ Sebelumnya
                </button>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                  Halaman {finalPreviewIdx + 1} / {finalPreviewPages.length}
                </span>
                <button
                  type="button"
                  className="para-tab para-tab--sm"
                  disabled={finalPreviewIdx >= finalPreviewPages.length - 1}
                  onClick={() => setFinalPreviewIdx((i) => Math.min(finalPreviewPages.length - 1, i + 1))}
                >
                  Berikutnya ▶
                </button>
              </div>
            )}

            <div style={{ flex: 1, overflow: 'auto', background: 'var(--bg-tint)', padding: 14, border: '1px solid var(--border-hairline)', display: 'flex', justifyContent: 'center' }}>
              <img
                src={finalPreviewPages[finalPreviewIdx].dataUrl}
                alt="Hasil dokumen bertanda tangan"
                style={{ maxWidth: '100%', height: 'auto', display: 'block', border: '1.5px solid var(--border-strong)', background: '#FFFFFF' }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
