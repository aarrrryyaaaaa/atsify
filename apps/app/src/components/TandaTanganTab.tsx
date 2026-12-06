import { useCallback, useEffect, useRef, useState } from 'react';
import { getEngine, type Placement } from '../engine';
import { saveFile } from '../platform/save';
import {
  addActivityRecord,
  deleteWorkspaceDoc,
  saveWorkspaceDoc,
  type ActivityItem,
  type SignatureItem,
  type StoredPlacement,
  type WorkspaceDoc,
} from '../vault/store';
import {
  decodeImageBytesToSurface,
  loadAnyDocumentForSigning,
  renderPdfBytesToPages,
  type PageSurface,
} from '../utils/docLoader';
import { ShareDocActions } from './ShareDocActions';
import { SmartSignatureImporter } from './SmartSignatureImporter';
import type { PdfToolMode } from './AlatPdfTab';

interface TandaTanganTabProps {
  signatures: SignatureItem[];
  workspaceDocs: WorkspaceDoc[];
  history: ActivityItem[];
  activeDocId: string | null;
  onSelectDoc: (id: string | null) => void;
  onRefreshSignatures: () => Promise<void>;
  onWorkspaceChanged: () => Promise<void>;
  onNavigateTab: (
    tab: 'alat-pdf' | 'brankas' | 'konversi' | 'riwayat' | 'bantuan',
    pdfMode?: PdfToolMode,
    docFile?: File,
  ) => void;
}

type QueueFilter = 'all' | 'waiting' | 'done';

const ACCEPTED_DOC_TYPES =
  '.pdf,.docx,.xlsx,.pptx,.ipynb,.png,.jpg,.jpeg,.webp,.svg,.bmp,.tiff,.txt,.md,.csv,.html,.json,.yaml,.yml';

const SUPPORTED_BADGES = [
  'PDF',
  'DOCX',
  'XLSX',
  'PPTX',
  'IPYNB',
  'PNG',
  'JPG',
  'WEBP',
  'SVG',
  'HTML',
  'MD',
  'CSV',
];

export function TandaTanganTab({
  signatures,
  workspaceDocs,
  history,
  activeDocId,
  onSelectDoc,
  onRefreshSignatures,
  onWorkspaceChanged,
  onNavigateTab,
}: TandaTanganTabProps) {
  const [queueFilter, setQueueFilter] = useState<QueueFilter>('all');
  const [pages, setPages] = useState<PageSurface[]>([]);
  const [currentPage, setCurrentPage] = useState(0);
  const [zoom, setZoom] = useState(1.0);
  const [exportFmt, setExportFmt] = useState<'pdf' | 'png'>('pdf');

  const [placements, setPlacements] = useState<StoredPlacement[]>([]);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragOverDoc, setDragOverDoc] = useState(false);
  const [showSigImporter, setShowSigImporter] = useState(false);
  const [showSharePanel, setShowSharePanel] = useState(false);

  const [signedShareBytes, setSignedShareBytes] = useState<Uint8Array | undefined>(undefined);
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

  const activeDoc = workspaceDocs.find((d) => d.id === activeDocId) ?? null;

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

  const hydrateDocPages = useCallback(async (doc: WorkspaceDoc | null) => {
    if (!doc) {
      setPages([]);
      setPlacements([]);
      setSelectedUid(null);
      setSignedShareBytes(undefined);
      setShowSharePanel(false);
      return;
    }

    setBusy(true);
    setFinalPreviewPages([]);
    setFinalSignedOut(null);
    setSelectedUid(null);
    try {
      const rawBytes = new Uint8Array(await doc.signableBytes.arrayBuffer());
      const rendered =
        doc.signableKind === 'pdf'
          ? await renderPdfBytesToPages(rawBytes, 1.75)
          : [await decodeImageBytesToSurface(rawBytes, 'image/png')];

      setPages(rendered);
      setCurrentPage(0);
      setZoom(1.0);
      setPlacements(doc.placements || []);

      if (doc.signedBytes) {
        setSignedShareBytes(new Uint8Array(await doc.signedBytes.arrayBuffer()));
      } else {
        setSignedShareBytes(undefined);
      }
      setShowSharePanel(doc.status === 'done');
    } catch (err) {
      setStatusMsg(`Gagal memuat pratinjau dokumen: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void hydrateDocPages(activeDoc);
  }, [activeDocId, hydrateDocPages]);

  async function persistPlacementsForActive(nextPlacements: StoredPlacement[]) {
    if (!activeDoc) return;
    await saveWorkspaceDoc({
      ...activeDoc,
      placements: nextPlacements,
      updatedAt: Date.now(),
    });
    await onWorkspaceChanged();
  }

  async function ingestManyFiles(files: FileList | File[]) {
    const arr = Array.from(files);
    if (arr.length === 0) return;

    setBusy(true);
    setStatusMsg(null);
    let firstCreatedId: string | null = null;
    let loadedCount = 0;

    try {
      for (const file of arr) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const loaded = await loadAnyDocumentForSigning(file.name, bytes);
        const signCopy = new Uint8Array(loaded.signableBytes.byteLength);
        signCopy.set(loaded.signableBytes);

        const newDoc: WorkspaceDoc = {
          id: `doc-${crypto.randomUUID()}`,
          name: loaded.docName,
          sourceFormat: loaded.sourceFormat.toUpperCase(),
          signableKind: loaded.signableKind,
          signableBytes: new Blob([signCopy], {
            type: loaded.signableKind === 'pdf' ? 'application/pdf' : 'image/png',
          }),
          pageCount: loaded.pages.length,
          fileSize: bytes.byteLength,
          status: 'waiting',
          placements: [],
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };

        await saveWorkspaceDoc(newDoc);
        await addActivityRecord({
          type: 'opened',
          docName: loaded.docName,
          sourceFormat: loaded.sourceFormat,
          fileSize: bytes.byteLength,
          pageCount: loaded.pages.length,
          workspaceDocId: newDoc.id,
        });

        if (!firstCreatedId) {
          firstCreatedId = newDoc.id;
        }
        loadedCount += 1;
      }

      await onWorkspaceChanged();
      if (firstCreatedId) {
        onSelectDoc(firstCreatedId);
      }
      setQueueFilter('all');
      setStatusMsg(
        loadedCount === 1
          ? `1 dokumen ditambahkan ke daftar Menunggu.`
          : `${loadedCount} dokumen berhasil diimpor ke daftar Menunggu.`,
      );
    } catch (err) {
      setStatusMsg(`Gagal membuka dokumen: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    if (e.target.files && e.target.files.length > 0) {
      await ingestManyFiles(e.target.files);
      e.target.value = '';
    }
  }

  function addPlacementFromVault(sig: SignatureItem) {
    if (!pages[currentPage]) return;
    const uid = `pl-${crypto.randomUUID()}`;
    const item: StoredPlacement = {
      uid,
      page: currentPage,
      x: 0.34,
      y: 0.64,
      w: 0.28,
      h: 0.12,
      rotation: 0,
      asset_id: sig.id,
    };
    const next = [...placements, item];
    setPlacements(next);
    setSelectedUid(uid);
    void persistPlacementsForActive(next);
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
    let latestList = placements;

    function onMove(ev: PointerEvent) {
      const dx = (ev.clientX - startX) / rect.width;
      const dy = (ev.clientY - startY) / rect.height;
      setPlacements((prev) => {
        latestList = prev.map((p) => {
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
        });
        return latestList;
      });
    }

    function onUp() {
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', onUp);
      target.removeEventListener('pointercancel', onUp);
      void persistPlacementsForActive(latestList);
    }
    target.addEventListener('pointermove', onMove);
    target.addEventListener('pointerup', onUp);
    target.addEventListener('pointercancel', onUp);
  }

  function rotateSelected(delta: number) {
    if (!selectedUid) return;
    const next = placements.map((p) =>
      p.uid === selectedUid ? { ...p, rotation: (p.rotation + delta + 360) % 360 } : p,
    );
    setPlacements(next);
    void persistPlacementsForActive(next);
  }

  function applyToAllPages() {
    const sel = placements.find((p) => p.uid === selectedUid);
    if (!sel || pages.length <= 1) return;
    const clones: StoredPlacement[] = [];
    for (let i = 0; i < pages.length; i++) {
      if (i === sel.page) continue;
      clones.push({ ...sel, uid: `pl-${crypto.randomUUID()}`, page: i });
    }
    const next = [...placements, ...clones];
    setPlacements(next);
    void persistPlacementsForActive(next);
    setStatusMsg(`Tanda tangan diterapkan ke seluruh ${pages.length} halaman.`);
  }

  function deleteSelected() {
    if (!selectedUid) return;
    const next = placements.filter((p) => p.uid !== selectedUid);
    setPlacements(next);
    setSelectedUid(null);
    void persistPlacementsForActive(next);
  }

  async function buildSignedOutput() {
    if (!activeDoc || placements.length === 0) return null;
    const docBytes = new Uint8Array(await activeDoc.signableBytes.arrayBuffer());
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
    const outType = activeDoc.signableKind === 'pdf' ? 'pdf' : exportFmt;
    const result =
      activeDoc.signableKind === 'pdf'
        ? await getEngine().signPdf(docBytes, cleanPlacements, assets)
        : await getEngine().signImage(docBytes, cleanPlacements, assets, outType);

    const ext = outType === 'png' ? 'png' : 'pdf';
    const mime = ext === 'png' ? 'image/png' : 'application/pdf';
    const outName = activeDoc.name.replace(/\.[^.]+$/, '') + `-signed.${ext}`;
    return {
      name: outName,
      mime,
      bytes: result.bytes,
      sha256: result.sha256,
      ext,
    };
  }

  async function commitDoneDocument(built: {
    name: string;
    mime: string;
    bytes: Uint8Array;
    sha256: string;
  }) {
    if (!activeDoc) return;
    const copy = new Uint8Array(built.bytes.byteLength);
    copy.set(built.bytes);
    const now = Date.now();
    await saveWorkspaceDoc({
      ...activeDoc,
      status: 'done',
      placements,
      signedBytes: new Blob([copy], { type: built.mime }),
      signedName: built.name,
      signedMime: built.mime,
      sha256: built.sha256,
      updatedAt: now,
      signedAt: now,
    });
    await addActivityRecord({
      type: 'signed',
      docName: activeDoc.name,
      sourceFormat: activeDoc.sourceFormat.toLowerCase(),
      targetFormat: built.mime.includes('png') ? 'png' : 'pdf',
      outputName: built.name,
      outputMime: built.mime,
      fileSize: built.bytes.byteLength,
      pageCount: activeDoc.pageCount,
      sha256: built.sha256,
      workspaceDocId: activeDoc.id,
      rawBytes: built.bytes,
    });
    setSignedShareBytes(built.bytes);
    setShowSharePanel(true);
    await onWorkspaceChanged();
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
    } catch (err) {
      setStatusMsg(`Gagal membuat pratinjau hasil akhir: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  }

  async function finalizeAndSave(alsoDownload = true) {
    setBusy(true);
    setStatusMsg(null);
    try {
      const built = await buildSignedOutput();
      if (!built) return;
      await commitDoneDocument(built);
      setStatusMsg(`Dokumen "${built.name}" selesai ditandatangani & masuk ke daftar Selesai.`);
      if (alsoDownload) {
        await saveFile(built.name, built.bytes, built.mime);
      }
    } catch (err) {
      setStatusMsg(`Gagal menandatangani dokumen: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  }

  async function handleRotateCurrentPageInPlace() {
    if (!activeDoc || activeDoc.signableKind !== 'pdf' || pages.length === 0) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const rawBytes = new Uint8Array(await activeDoc.signableBytes.arrayBuffer());
      const indices = new Uint32Array(pages.map((_, idx) => idx));
      const deltas = new Int32Array(pages.map((_, idx) => (idx === currentPage ? 90 : 0)));
      const rotatedBytes = await getEngine().transformPdfPages(rawBytes, indices, deltas);
      const copy = new Uint8Array(rotatedBytes.byteLength);
      copy.set(rotatedBytes);
      const updatedDoc: WorkspaceDoc = {
        ...activeDoc,
        signableBytes: new Blob([copy], { type: 'application/pdf' }),
        updatedAt: Date.now(),
      };
      await saveWorkspaceDoc(updatedDoc);
      await onWorkspaceChanged();
      const rendered = await renderPdfBytesToPages(copy, 1.75);
      setPages(rendered);
      setStatusMsg(`Halaman ${currentPage + 1} diputar +90°.`);
    } catch (err) {
      setStatusMsg(`Gagal memutar halaman: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  }

  async function sendActiveDocToPdfTools(targetMode: PdfToolMode) {
    if (!activeDoc) {
      onNavigateTab('alat-pdf', targetMode);
      return;
    }
    const buf = await activeDoc.signableBytes.arrayBuffer();
    const pdfName = activeDoc.name.toLowerCase().endsWith('.pdf')
      ? activeDoc.name
      : `${activeDoc.name}.pdf`;
    const file = new File([buf], pdfName, { type: 'application/pdf' });
    onNavigateTab('alat-pdf', targetMode, file);
  }

  async function handleRemoveWorkspaceDoc(doc: WorkspaceDoc) {
    await deleteWorkspaceDoc(doc.id);
    if (activeDocId === doc.id) {
      const remaining = workspaceDocs.filter((d) => d.id !== doc.id);
      onSelectDoc(remaining[0]?.id ?? null);
    }
    await onWorkspaceChanged();
  }

  const waitingCount = workspaceDocs.filter((d) => d.status === 'waiting').length;
  const doneCount = workspaceDocs.filter((d) => d.status === 'done').length;
  const visibleDocs = workspaceDocs.filter((d) =>
    queueFilter === 'all' ? true : d.status === queueFilter,
  );
  const recentHistory = history.slice(0, 3);

  const activePage = pages[currentPage];
  const pagePlacements = placements.filter((p) => p.page === currentPage);
  const baseRenderWidth = activePage
    ? Math.min(Math.min(760, activePage.width), stageAvailWidth)
    : 600;
  const stagePixelWidth = Math.round(baseRenderWidth * zoom);

  return (
    <div
      className="ttd-studio-root"
      onDragOver={(e) => {
        e.preventDefault();
        setDragOverDoc(true);
      }}
      onDragLeave={() => setDragOverDoc(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOverDoc(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          void ingestManyFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* Top Action Strip — Balanced left actions + right workspace metrics/controls */}
      <div className={`section-panel action-toolbar ${!activePage ? 'action-toolbar--empty-doc' : ''}`}>
        <div className="action-toolbar__group">
          <label className="para-btn action-toolbar__import-btn" style={{ cursor: 'pointer' }}>
            Import Dokumen
            <input
              type="file"
              multiple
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
          <button
            type="button"
            className="para-btn para-btn--secondary studio-desktop-extra"
            onClick={() => onNavigateTab('brankas')}
          >
            Gambar TTD di Kanvas
          </button>
          {activeDoc && (
            <span className={`para-badge ${activeDoc.status === 'done' ? 'para-badge--solid' : ''}`}>
              {activeDoc.status === 'done' ? 'Selesai' : 'Menunggu'} · {activeDoc.name}
            </span>
          )}
        </div>

        {activePage && activeDoc ? (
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
              disabled={busy || placements.length === 0}
            >
              Pratinjau Hasil
            </button>
            <button
              type="button"
              className="para-btn para-btn--warm"
              onClick={() => void finalizeAndSave(true)}
              disabled={busy || placements.length === 0}
            >
              {busy ? 'Memproses...' : 'Simpan & Unduh'}
            </button>
            {activeDoc.status === 'done' && (
              <button
                type="button"
                className={`para-btn para-btn--secondary ${showSharePanel ? 'para-tab--active' : ''}`}
                onClick={() => setShowSharePanel((v) => !v)}
              >
                Bagikan
              </button>
            )}
          </div>
        ) : (
          <div className="action-toolbar__metrics studio-desktop-extra">
            <span className="para-badge para-badge--warm">Menunggu: {waitingCount}</span>
            <span className="para-badge para-badge--warm">Selesai: {doneCount}</span>
            <span className="para-badge">Koleksi TTD: {signatures.length}</span>
            <button
              type="button"
              className="para-tab para-tab--sm"
              onClick={() => onNavigateTab('alat-pdf', 'merge')}
            >
              Alat PDF →
            </button>
            <button
              type="button"
              className="para-tab para-tab--sm"
              onClick={() => onNavigateTab('konversi')}
            >
              Konversi →
            </button>
          </div>
        )}
      </div>

      {/* Quick Share Panel for Completed Signed Document */}
      {activeDoc && activeDoc.status === 'done' && showSharePanel && (
        <div className="section-panel">
          <ShareDocActions
            docTitle={activeDoc.signedName || activeDoc.name}
            kind="signed"
            sha256={activeDoc.sha256}
            fileBytes={signedShareBytes}
            fileMime={activeDoc.signedMime}
          />
        </div>
      )}

      {/* Collapsible Smart Signature Importer */}
      {showSigImporter && (
        <div className="section-panel" style={{ borderColor: 'var(--accent-primary)' }}>
          <SmartSignatureImporter
            compact
            onClose={() => setShowSigImporter(false)}
            onSaved={async () => {
              setStatusMsg('Tanda tangan baru siap digunakan di panel Brankas.');
              await onRefreshSignatures();
            }}
          />
        </div>
      )}

      {statusMsg && (
        <div className="para-strip">
          <span style={{ fontSize: 13 }}>{statusMsg}</span>
          {activeDoc?.sha256 && (
            <span className="para-badge para-badge--solid" style={{ wordBreak: 'break-all' }}>
              SHA-256: {activeDoc.sha256.slice(0, 16)}
            </span>
          )}
        </div>
      )}

      {/* Full-Height 3-Column Studio Layout */}
      <div className="sign-workspace">
        {/* LEFT STUDIO RAIL: Antrean Dokumen + Daftar Halaman + Format Didukung */}
        <aside className={`studio-rail studio-rail--left ${pages.length === 0 && workspaceDocs.length === 0 ? 'studio-rail--empty-mobile' : ''}`}>
          {/* Panel 1: Antrean Multi-Dokumen (Selalu tampil proporsional di desktop) */}
          <div className="section-panel studio-panel">
            <div className="studio-panel__head">
              <h3 className="studio-panel__title">Antrean Dokumen</h3>
              <span className="para-badge para-badge--warm">{workspaceDocs.length}</span>
            </div>

            <div className="studio-filter-row">
              <button
                type="button"
                className={`para-tab para-tab--sm ${queueFilter === 'all' ? 'para-tab--active' : ''}`}
                onClick={() => setQueueFilter('all')}
              >
                Semua ({workspaceDocs.length})
              </button>
              <button
                type="button"
                className={`para-tab para-tab--sm ${queueFilter === 'waiting' ? 'para-tab--active' : ''}`}
                onClick={() => setQueueFilter('waiting')}
              >
                Menunggu ({waitingCount})
              </button>
              <button
                type="button"
                className={`para-tab para-tab--sm ${queueFilter === 'done' ? 'para-tab--active' : ''}`}
                onClick={() => setQueueFilter('done')}
              >
                Selesai ({doneCount})
              </button>
            </div>

            {workspaceDocs.length === 0 ? (
              <div className="studio-empty-slot">
                <p className="studio-empty-slot__text">
                  Buka beberapa berkas sekaligus untuk mengelola dokumen yang masih <strong>Menunggu</strong> dan yang sudah <strong>Selesai</strong>.
                </p>
                <label className="para-btn para-btn--secondary para-btn--sm" style={{ cursor: 'pointer', width: '100%' }}>
                  + Tambah ke Antrean
                  <input
                    type="file"
                    multiple
                    accept={ACCEPTED_DOC_TYPES}
                    onChange={(e) => void handleFileSelect(e)}
                    style={{ display: 'none' }}
                  />
                </label>
              </div>
            ) : visibleDocs.length === 0 ? (
              <div className="studio-empty-slot">
                <p className="studio-empty-slot__text">Tidak ada dokumen pada kelompok ini.</p>
              </div>
            ) : (
              <div className="studio-doc-list">
                {visibleDocs.map((doc) => {
                  const isSelected = doc.id === activeDoc?.id;
                  return (
                    <div
                      key={doc.id}
                      className={`studio-doc-item ${isSelected ? 'studio-doc-item--active' : ''}`}
                    >
                      <button
                        type="button"
                        className="studio-doc-item__main"
                        onClick={() => onSelectDoc(doc.id)}
                      >
                        <div className="studio-doc-item__top">
                          <span
                            className={`studio-doc-item__pill ${doc.status === 'done' ? 'studio-doc-item__pill--done' : ''}`}
                          >
                            {doc.status === 'done' ? 'Selesai' : 'Menunggu'}
                          </span>
                          <span className="studio-doc-item__meta">{doc.pageCount} hal</span>
                        </div>
                        <div className="studio-doc-item__name">{doc.name}</div>
                      </button>
                      <button
                        type="button"
                        className="studio-doc-item__del"
                        onClick={() => void handleRemoveWorkspaceDoc(doc)}
                        title={`Hapus ${doc.name}`}
                        aria-label={`Hapus ${doc.name}`}
                      >
                        ×
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Panel 2: Navigasi Halaman */}
          <div className={`section-panel studio-panel studio-panel--grow ${pages.length === 0 ? 'page-strip-panel--empty' : ''}`}>
            <div className="studio-panel__head">
              <h3 className="studio-panel__title">Halaman Dokumen</h3>
              <span className="para-badge para-badge--warm">{pages.length}</span>
            </div>

            {pages.length === 0 ? (
              <div className="studio-page-placeholder">
                <div className="studio-page-placeholder__sheet" aria-hidden="true">
                  <span className="studio-page-placeholder__line studio-page-placeholder__line--w70" />
                  <span className="studio-page-placeholder__line" />
                  <span className="studio-page-placeholder__line studio-page-placeholder__line--w85" />
                  <span className="studio-page-placeholder__sig" />
                </div>
                <span className="studio-empty-slot__text">
                  Pratinjau setiap lembar otomatis muncul setelah berkas dipilih.
                </span>
              </div>
            ) : (
              <div className="page-strip__list">
                {pages.map((pg, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className={`page-thumb-btn ${idx === currentPage ? 'page-thumb-btn--active' : ''}`}
                    onClick={() => setCurrentPage(idx)}
                  >
                    <img src={pg.dataUrl} alt={`Hal ${idx + 1}`} style={{ width: '100%', display: 'block' }} />
                    <div style={{ fontSize: 11, fontFamily: 'var(--font-mono)', marginTop: 4 }}>Hal {idx + 1}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Panel 3: Format Berkas Didukung */}
          <div className="section-panel studio-panel studio-desktop-extra">
            <div className="studio-panel__head">
              <h3 className="studio-panel__title">Format Didukung</h3>
            </div>
            <div className="studio-format-tags">
              {SUPPORTED_BADGES.map((fmt) => (
                <span key={fmt} className="studio-format-tag">
                  {fmt}
                </span>
              ))}
            </div>
          </div>
        </aside>

        {/* CENTER DOCUMENT PREVIEW DESK */}
        <div className="studio-center-col">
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
                {activeDoc?.signableKind === 'pdf' && (
                  <>
                    <button
                      type="button"
                      className="para-tab para-tab--sm"
                      disabled={busy}
                      onClick={() => void handleRotateCurrentPageInPlace()}
                      title="Putar halaman ini 90 derajat"
                    >
                      ↻ Putar Hal
                    </button>
                    <button
                      type="button"
                      className="para-tab para-tab--sm"
                      onClick={() => void sendActiveDocToPdfTools('compress')}
                      title="Kompres atau pisahkan halaman PDF ini"
                    >
                      Kompres / Pisah
                    </button>
                  </>
                )}
                {activeDoc?.signableKind === 'image' && (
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
            className={`doc-stage ${!activePage ? 'doc-stage--empty' : ''} ${dragOverDoc ? 'doc-stage--dragover' : ''}`}
          >
            {!activePage ? (
              <div className="studio-empty-desk">
                {/* Architectural Paper Sheet Dropzone */}
                <div className="doc-empty-dropzone">
                  <div className="doc-empty-dropzone__artwork" aria-hidden="true">
                    <svg width="136" height="88" viewBox="0 0 136 88" fill="none">
                      {/* Back stacked sheet */}
                      <rect x="28" y="6" width="76" height="72" fill="#F5EADB" stroke="#8C6D5E" strokeWidth="1.5" />
                      {/* Front A4 document sheet */}
                      <rect x="36" y="12" width="76" height="72" fill="#FFFFFF" stroke="#3D2117" strokeWidth="1.8" />
                      <line x1="46" y1="26" x2="88" y2="26" stroke="#3D2117" strokeWidth="2" />
                      <line x1="46" y1="35" x2="100" y2="35" stroke="#D5C4B4" strokeWidth="1.5" />
                      <line x1="46" y1="42" x2="96" y2="42" stroke="#D5C4B4" strokeWidth="1.5" />
                      <line x1="46" y1="49" x2="82" y2="49" stroke="#D5C4B4" strokeWidth="1.5" />
                      {/* Signature highlight frame + crisp ink stroke */}
                      <rect x="62" y="57" width="42" height="19" fill="#FCE8DD" stroke="#D94F2A" strokeWidth="1.4" strokeDasharray="3 2" />
                      <path
                        d="M66 70 C71 60, 75 72, 80 65 C84 59, 87 70, 92 64 C95 61, 98 67, 101 65"
                        stroke="#D94F2A"
                        strokeWidth="2.1"
                        strokeLinecap="round"
                        fill="none"
                      />
                    </svg>
                  </div>

                  <span className="para-badge" style={{ marginBottom: 10 }}>
                    MEJA KERJA DOKUMEN · MULTI-BERKAS
                  </span>
                  <h2 style={{ marginBottom: 8 }}>Buka Dokumen untuk Ditandatangani</h2>
                  <p style={{ color: 'var(--text-secondary)', fontSize: 14, maxWidth: 500, margin: '0 auto 20px', lineHeight: 1.55 }}>
                    Tarik satu atau beberapa berkas sekaligus ke area ini, atau klik kanan berkas langsung dari File Explorer untuk menandatangani PDF, Word, Excel, PowerPoint, Jupyter Notebook, dan gambar.
                  </p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
                    <label className="para-btn" style={{ cursor: 'pointer' }}>
                      Pilih Dokumen
                      <input
                        type="file"
                        multiple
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
                    <button
                      type="button"
                      className="para-btn para-btn--warm"
                      onClick={() => onNavigateTab('brankas')}
                    >
                      Gambar TTD Baru
                    </button>
                  </div>
                </div>

                {/* 3-Step Workflow Cards inside the Desk so the center never feels barren */}
                <div className="studio-steps-grid studio-desktop-extra">
                  <div className="studio-step-card">
                    <div className="studio-step-card__num">01 · IMPOR BANYAK BERKAS</div>
                    <div className="studio-step-card__title">Antrean Menunggu &amp; Selesai</div>
                    <p className="studio-step-card__desc">
                      Muat beberapa kontrak sekaligus. Dokumen baru masuk ke grup Menunggu dan otomatis berpindah ke Selesai seusai ditandatangani.
                    </p>
                  </div>
                  <div className="studio-step-card">
                    <div className="studio-step-card__num">02 · DETEKSI TINTA OTOMATIS</div>
                    <div className="studio-step-card__title">Bersihkan Latar Foto TTD</div>
                    <p className="studio-step-card__desc">
                      Unggah foto tanda tangan di kertas atau PDF; bayangan kertas dihapus otomatis menjadi goresan transparan yang tajam.
                    </p>
                  </div>
                  <div className="studio-step-card">
                    <div className="studio-step-card__num">03 · UNDUH &amp; KIRIM CEPAT</div>
                    <div className="studio-step-card__title">PDF Resmi &amp; Bagikan Pesan</div>
                    <p className="studio-step-card__desc">
                      Simpan hasil akhir bersegel hash SHA-256 atau teruskan langsung ke Email, WhatsApp, dan Telegram beserta judul dokumen.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div
                key={`${activeDoc?.id}-${currentPage}`}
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

        {/* RIGHT INSPECTOR RAIL: Koleksi TTD + Spesifikasi Ekspor + Aktivitas Terakhir */}
        <aside className="studio-rail studio-rail--right">
          {/* Panel 1: Pilih TTD dari Brankas */}
          <div className="section-panel studio-panel vault-picker-panel">
            <div className="studio-panel__head">
              <h3 className="studio-panel__title">Brankas TTD ({signatures.length})</h3>
              <button
                type="button"
                className="para-tab para-tab--sm"
                onClick={() => setShowSigImporter(true)}
              >
                + Import
              </button>
            </div>

            {signatures.length === 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div
                  className="warm-checkerboard"
                  style={{
                    height: 68,
                    border: '1px solid var(--border-hairline)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 4,
                    padding: 8,
                  }}
                >
                  <svg width="110" height="32" viewBox="0 0 110 32" fill="none" aria-hidden="true">
                    <path
                      d="M10 24 C22 6, 30 27, 42 15 C52 5, 58 24, 71 13 C80 6, 90 20, 100 14"
                      stroke="#3D2117"
                      strokeOpacity="0.45"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                  </svg>
                  <span style={{ fontSize: 10.5, fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)' }}>
                    PRATINJAU TRANSPARANSI PNG
                  </span>
                </div>

                <span style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  Brankas masih kosong. Impor foto/PDF tanda tangan Anda atau goreskan langsung pada kanvas.
                </span>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <button
                    type="button"
                    className="para-btn para-btn--warm para-btn--sm"
                    style={{ width: '100%' }}
                    onClick={() => setShowSigImporter(true)}
                  >
                    Import Foto / PDF TTD
                  </button>
                  <button
                    type="button"
                    className="para-btn para-btn--secondary para-btn--sm"
                    style={{ width: '100%' }}
                    onClick={() => onNavigateTab('brankas')}
                  >
                    Buka Kanvas &amp; Paraf
                  </button>
                </div>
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
                    title={activePage ? `Tempel ${sig.name} ke halaman aktif` : 'Buka dokumen terlebih dahulu untuk menempel TTD'}
                  >
                    <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {sig.name}
                    </div>
                    <div className="warm-checkerboard" style={{ height: 50, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 4 }}>
                      {sigUrls[sig.id] && (
                        <img src={sigUrls[sig.id]} alt={sig.name} style={{ maxHeight: 42, maxWidth: '100%', objectFit: 'contain' }} />
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Panel 2: Pintasan Cepat Alat PDF */}
          <div className="section-panel studio-panel studio-desktop-extra">
            <div className="studio-panel__head">
              <h3 className="studio-panel__title">Alat Cepat PDF</h3>
            </div>
            <div className="pdf-quick-grid">
              <button
                type="button"
                className="pdf-quick-btn"
                onClick={() => onNavigateTab('alat-pdf', 'merge')}
              >
                <strong>Gabung PDF</strong>
                <span>Merge berkas</span>
              </button>
              <button
                type="button"
                className="pdf-quick-btn"
                onClick={() => void sendActiveDocToPdfTools('split')}
              >
                <strong>Pisah Hal</strong>
                <span>Split / ekstrak</span>
              </button>
              <button
                type="button"
                className="pdf-quick-btn"
                onClick={() => void sendActiveDocToPdfTools('rotate')}
              >
                <strong>Putar Scan</strong>
                <span>Atur urutan</span>
              </button>
              <button
                type="button"
                className="pdf-quick-btn"
                onClick={() => void sendActiveDocToPdfTools('compress')}
              >
                <strong>Kompres</strong>
                <span>Kecilkan MB</span>
              </button>
            </div>
          </div>

          {/* Panel 3: Spesifikasi Keluaran & Segel */}
          <div className="section-panel studio-panel studio-desktop-extra">
            <div className="studio-panel__head">
              <h3 className="studio-panel__title">Pengaturan Keluaran</h3>
            </div>
            <div className="studio-spec-list">
              <div className="studio-spec-row">
                <span>Format Hasil</span>
                <strong>{activeDoc?.signableKind === 'image' ? exportFmt.toUpperCase() : 'PDF Resmi'}</strong>
              </div>
              <div className="studio-spec-row">
                <span>Segel Integritas</span>
                <strong>SHA-256</strong>
              </div>
              <div className="studio-spec-row">
                <span>Penyimpanan</span>
                <strong>Lokal Perangkat</strong>
              </div>
              <div className="studio-spec-row">
                <span>TTD Ditempel</span>
                <strong>{placements.length} posisi</strong>
              </div>
            </div>
          </div>

          {/* Panel 3: Aktivitas Terakhir & Pintasan */}
          <div className="section-panel studio-panel studio-panel--grow studio-desktop-extra">
            <div className="studio-panel__head">
              <h3 className="studio-panel__title">Aktivitas Terakhir</h3>
              <button
                type="button"
                className="para-tab para-tab--sm"
                onClick={() => onNavigateTab('riwayat')}
              >
                Semua
              </button>
            </div>

            {recentHistory.length === 0 ? (
              <div className="studio-empty-slot">
                <p className="studio-empty-slot__text">
                  Riwayat dokumen yang dibuka, ditandatangani, dan dikonversi akan tercatat otomatis di perangkat ini.
                </p>
                <button
                  type="button"
                  className="para-btn para-btn--secondary para-btn--sm"
                  style={{ width: '100%' }}
                  onClick={() => onNavigateTab('konversi')}
                >
                  Konversi Berkas (.ipynb / PDF)
                </button>
              </div>
            ) : (
              <div className="studio-recent-list">
                {recentHistory.map((item) => (
                  <div key={item.id} className="studio-recent-item">
                    <span className="studio-recent-item__type">
                      {item.type === 'signed' ? 'SELESAI TTD' : item.type === 'converted' ? 'KONVERSI' : 'DIBUKA'}
                    </span>
                    <strong className="studio-recent-item__name">
                      {item.outputName || item.docName}
                    </strong>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Modal Pratinjau Hasil Akhir + Kirim Langsung ke WhatsApp/Email/Telegram */}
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
                  onClick={async () => {
                    await commitDoneDocument(finalSignedOut);
                    await saveFile(finalSignedOut.name, finalSignedOut.bytes, finalSignedOut.mime);
                    setStatusMsg(`Dokumen "${finalSignedOut.name}" berhasil disimpan & ditandai Selesai.`);
                  }}
                >
                  Simpan &amp; Unduh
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

            <ShareDocActions
              compact
              docTitle={finalSignedOut.name}
              kind="signed"
              sha256={finalSignedOut.sha256}
              fileBytes={finalSignedOut.bytes}
              fileMime={finalSignedOut.mime}
            />

            {finalPreviewPages.length > 1 && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, padding: '6px 0' }}>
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
