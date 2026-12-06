import { useEffect, useState } from 'react';
import { getEngine, type OutFile } from '../engine';
import { saveFile } from '../platform/save';
import { renderPdfBytesToPages, type PageSurface } from '../utils/docLoader';
import { addActivityRecord } from '../vault/store';
import { ShareDocActions } from './ShareDocActions';

export type PdfToolMode = 'merge' | 'split' | 'rotate' | 'compress';

interface AlatPdfTabProps {
  initialMode?: PdfToolMode;
  initialPdfFile?: File | null;
  onInitialConsumed?: () => void;
  onSendToESign: (file: File) => Promise<void>;
  onHistoryChanged?: () => Promise<void>;
}

interface MergeItem {
  id: string;
  name: string;
  originalSize: number;
  pdfBytes: Uint8Array;
  pageCount: number;
  thumbUrl?: string;
}

interface OrgPageItem {
  uid: string;
  origIndex: number; // 0-based in source PDF
  rotationDelta: number; // 0, 90, 180, 270
  thumbUrl: string;
}

type CompressLevel = 'ringan' | 'sedang' | 'maksimal';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function parsePageRanges(input: string, maxPages: number): number[] {
  const result: number[] = [];
  const seen = new Set<number>();
  const parts = input
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const part of parts) {
    if (part.includes('-')) {
      const [aRaw, bRaw] = part.split('-').map((x) => parseInt(x.trim(), 10));
      if (!Number.isNaN(aRaw) && !Number.isNaN(bRaw)) {
        const start = Math.max(1, Math.min(aRaw, bRaw));
        const end = Math.min(maxPages, Math.max(aRaw, bRaw));
        for (let p = start; p <= end; p += 1) {
          if (!seen.has(p - 1)) {
            seen.add(p - 1);
            result.push(p - 1);
          }
        }
      }
    } else {
      const num = parseInt(part, 10);
      if (!Number.isNaN(num) && num >= 1 && num <= maxPages && !seen.has(num - 1)) {
        seen.add(num - 1);
        result.push(num - 1);
      }
    }
  }
  return result;
}

async function ensurePdfBytesFromAnyFile(file: File): Promise<Uint8Array> {
  const raw = new Uint8Array(await file.arrayBuffer());
  const engine = getEngine();
  const ext = await engine.detect(file.name, raw);
  if (ext === 'pdf') {
    return raw;
  }
  const converted = await engine.convert(file.name, raw, 'pdf');
  if (!converted[0]) {
    throw new Error(`Berkas "${file.name}" tidak dapat dikonversi ke PDF.`);
  }
  return converted[0].bytes;
}

/**
 * Fallback canvas rasterizer when a scanned PDF uses exotic filters (e.g. JBIG2/JPX)
 * and the user wants aggressive target-size reduction.
 */
async function rasterCompressPdfViaPages(
  pdfBytes: Uint8Array,
  level: CompressLevel,
): Promise<Uint8Array> {
  const scale = level === 'ringan' ? 1.55 : level === 'sedang' ? 1.2 : 0.92;
  const pages = await renderPdfBytesToPages(pdfBytes, scale);
  const engine = getEngine();
  const singlePagePdfs: Uint8Array[] = [];

  for (let i = 0; i < pages.length; i += 1) {
    const res = await fetch(pages[i].dataUrl);
    const pngBytes = new Uint8Array(await res.arrayBuffer());
    const conv = await engine.convert(`page-${i + 1}.png`, pngBytes, 'pdf');
    if (conv[0]) {
      const comp = await engine.compressPdf(conv[0].bytes, level);
      singlePagePdfs.push(comp.bytes);
    }
  }
  return engine.mergePdfs(singlePagePdfs);
}

export function AlatPdfTab({
  initialMode = 'merge',
  initialPdfFile,
  onInitialConsumed,
  onSendToESign,
  onHistoryChanged,
}: AlatPdfTabProps) {
  const [mode, setMode] = useState<PdfToolMode>(initialMode);
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [showShare, setShowShare] = useState(false);

  // Merge state
  const [mergeItems, setMergeItems] = useState<MergeItem[]>([]);

  // Single-PDF state (used by Split, Rotate/Organize, Compress)
  const [singleName, setSingleName] = useState<string>('');
  const [singleBytes, setSingleBytes] = useState<Uint8Array | null>(null);
  const [singlePages, setSinglePages] = useState<PageSurface[]>([]);

  // Split state
  const [splitSubMode, setSplitSubMode] = useState<'extract' | 'all-zip'>('extract');
  const [selectedSplitSet, setSelectedSplitSet] = useState<Set<number>>(new Set());
  const [rangeInput, setRangeInput] = useState<string>('');

  // Rotate & Reorder state
  const [orgPages, setOrgPages] = useState<OrgPageItem[]>([]);

  // Compress state
  const [compressLevel, setCompressLevel] = useState<CompressLevel>('sedang');
  const [forceDeepRaster, setForceDeepRaster] = useState<boolean>(false);

  // Output result state
  const [resultFile, setResultFile] = useState<{
    name: string;
    mime: string;
    bytes: Uint8Array;
    originalSize?: number;
    pageCount?: number;
  } | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (initialPdfFile) {
      void handleIncomingFiles([initialPdfFile]).finally(() => {
        onInitialConsumed?.();
      });
    }
  }, [initialPdfFile]);

  async function loadSinglePdfFile(file: File) {
    setBusy(true);
    setStatusMsg(null);
    setResultFile(null);
    setShowShare(false);
    try {
      const pdfBytes = await ensurePdfBytesFromAnyFile(file);
      const rendered = await renderPdfBytesToPages(pdfBytes, 0.9);
      const cleanName = file.name.endsWith('.pdf')
        ? file.name
        : file.name.replace(/\.[^.]+$/, '') + '.pdf';

      setSingleName(cleanName);
      setSingleBytes(pdfBytes);
      setSinglePages(rendered);

      // Initialize Split selection (all selected by default or page 1)
      const defaultSet = new Set<number>(rendered.map((_, i) => i));
      setSelectedSplitSet(defaultSet);
      setRangeInput(rendered.length > 1 ? `1-${rendered.length}` : '1');

      // Initialize Rotate/Organize items
      setOrgPages(
        rendered.map((pg, idx) => ({
          uid: `org-${idx}-${crypto.randomUUID()}`,
          origIndex: idx,
          rotationDelta: 0,
          thumbUrl: pg.dataUrl,
        })),
      );
    } catch (err) {
      setStatusMsg(`Gagal memuat berkas PDF: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  }

  async function addFilesToMergeQueue(files: File[]) {
    if (files.length === 0) return;
    setBusy(true);
    setStatusMsg(null);
    setResultFile(null);
    setShowShare(false);
    try {
      const added: MergeItem[] = [];
      for (const file of files) {
        const pdfBytes = await ensurePdfBytesFromAnyFile(file);
        const rendered = await renderPdfBytesToPages(pdfBytes, 0.65);
        added.push({
          id: `m-${crypto.randomUUID()}`,
          name: file.name,
          originalSize: file.size || pdfBytes.byteLength,
          pdfBytes,
          pageCount: rendered.length,
          thumbUrl: rendered[0]?.dataUrl,
        });
      }
      setMergeItems((prev) => [...prev, ...added]);
    } catch (err) {
      setStatusMsg(`Gagal menambahkan berkas ke daftar gabung: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  }

  async function handleIncomingFiles(fileList: FileList | File[] | null) {
    if (!fileList || fileList.length === 0) return;
    const arr = Array.from(fileList);
    if (mode === 'merge') {
      await addFilesToMergeQueue(arr);
    } else {
      await loadSinglePdfFile(arr[0]);
    }
  }

  function moveMergeItem(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= mergeItems.length) return;
    const next = [...mergeItems];
    const [picked] = next.splice(idx, 1);
    next.splice(target, 0, picked);
    setMergeItems(next);
    setResultFile(null);
  }

  function toggleSplitPage(idx: number) {
    setSelectedSplitSet((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) {
        next.delete(idx);
      } else {
        next.add(idx);
      }
      const sorted = Array.from(next)
        .sort((a, b) => a - b)
        .map((i) => i + 1);
      setRangeInput(sorted.join(', '));
      return next;
    });
    setResultFile(null);
  }

  function applyRangeText(val: string) {
    setRangeInput(val);
    if (!singlePages.length) return;
    const parsed = parsePageRanges(val, singlePages.length);
    setSelectedSplitSet(new Set(parsed));
    setResultFile(null);
  }

  function rotateOrgItem(idx: number, delta: number) {
    setOrgPages((prev) =>
      prev.map((item, i) =>
        i === idx
          ? { ...item, rotationDelta: (item.rotationDelta + delta + 360) % 360 }
          : item,
      ),
    );
    setResultFile(null);
  }

  function rotateAllOrgItems(delta: number) {
    setOrgPages((prev) =>
      prev.map((item) => ({
        ...item,
        rotationDelta: (item.rotationDelta + delta + 360) % 360,
      })),
    );
    setResultFile(null);
  }

  function moveOrgPage(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= orgPages.length) return;
    const next = [...orgPages];
    const [picked] = next.splice(idx, 1);
    next.splice(target, 0, picked);
    setOrgPages(next);
    setResultFile(null);
  }

  function removeOrgPage(idx: number) {
    if (orgPages.length <= 1) return;
    setOrgPages((prev) => prev.filter((_, i) => i !== idx));
    setResultFile(null);
  }

  async function runMerge() {
    if (mergeItems.length === 0) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const engine = getEngine();
      const mergedBytes = await engine.mergePdfs(mergeItems.map((m) => m.pdfBytes));
      const totalPages = mergeItems.reduce((acc, m) => acc + m.pageCount, 0);
      const outName =
        mergeItems.length === 1
          ? mergeItems[0].name.replace(/\.[^.]+$/, '') + '-merged.pdf'
          : `Gabungan-${mergeItems.length}-Berkas.pdf`;

      setResultFile({
        name: outName,
        mime: 'application/pdf',
        bytes: mergedBytes,
        pageCount: totalPages,
      });

      await addActivityRecord({
        type: 'converted',
        docName: mergeItems.map((m) => m.name).join(' + '),
        sourceFormat: 'pdf',
        targetFormat: 'pdf',
        outputName: outName,
        outputMime: 'application/pdf',
        fileSize: mergedBytes.byteLength,
        pageCount: totalPages,
        rawBytes: mergedBytes,
      });
      await onHistoryChanged?.();
      setStatusMsg(`${mergeItems.length} berkas berhasil digabungkan menjadi "${outName}".`);
    } catch (err) {
      setStatusMsg(`Gagal menggabungkan PDF: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  }

  async function runSplit() {
    if (!singleBytes || singlePages.length === 0) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const engine = getEngine();
      const stem = singleName.replace(/\.pdf$/i, '');

      if (splitSubMode === 'all-zip') {
        const parts: OutFile[] = await engine.splitPdfEachPage(singleName, singleBytes);
        const zipped = await engine.convertMany(
          parts.map((p) => p.name),
          parts.map((p) => p.bytes),
          'zip',
        );
        const zipOut = zipped[0];
        const outName = `${stem}-terpisah-${parts.length}-halaman.zip`;
        setResultFile({
          name: outName,
          mime: zipOut.mime,
          bytes: zipOut.bytes,
          pageCount: parts.length,
        });
        await addActivityRecord({
          type: 'converted',
          docName: singleName,
          sourceFormat: 'pdf',
          targetFormat: 'zip',
          outputName: outName,
          outputMime: zipOut.mime,
          fileSize: zipOut.bytes.byteLength,
          pageCount: parts.length,
          rawBytes: zipOut.bytes,
        });
        await onHistoryChanged?.();
        setStatusMsg(`Seluruh ${parts.length} halaman berhasil dipisah ke dalam arsip ZIP.`);
      } else {
        const ordered = Array.from(selectedSplitSet).sort((a, b) => a - b);
        if (ordered.length === 0) {
          setStatusMsg('Pilih minimal 1 halaman yang ingin diekstrak.');
          setBusy(false);
          return;
        }
        const outBytes = await engine.transformPdfPages(
          singleBytes,
          new Uint32Array(ordered),
          new Int32Array(ordered.map(() => 0)),
        );
        const outName = `${stem}-ekstrak-${ordered.length}-hal.pdf`;
        setResultFile({
          name: outName,
          mime: 'application/pdf',
          bytes: outBytes,
          pageCount: ordered.length,
        });
        await addActivityRecord({
          type: 'converted',
          docName: singleName,
          sourceFormat: 'pdf',
          targetFormat: 'pdf',
          outputName: outName,
          outputMime: 'application/pdf',
          fileSize: outBytes.byteLength,
          pageCount: ordered.length,
          rawBytes: outBytes,
        });
        await onHistoryChanged?.();
        setStatusMsg(`${ordered.length} halaman berhasil diekstrak menjadi "${outName}".`);
      }
    } catch (err) {
      setStatusMsg(`Gagal memisahkan halaman PDF: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  }

  async function runRotateAndOrder() {
    if (!singleBytes || orgPages.length === 0) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const engine = getEngine();
      const indices = new Uint32Array(orgPages.map((p) => p.origIndex));
      const deltas = new Int32Array(orgPages.map((p) => p.rotationDelta));
      const outBytes = await engine.transformPdfPages(singleBytes, indices, deltas);
      const stem = singleName.replace(/\.pdf$/i, '');
      const outName = `${stem}-tersusun.pdf`;

      setResultFile({
        name: outName,
        mime: 'application/pdf',
        bytes: outBytes,
        pageCount: orgPages.length,
      });

      await addActivityRecord({
        type: 'converted',
        docName: singleName,
        sourceFormat: 'pdf',
        targetFormat: 'pdf',
        outputName: outName,
        outputMime: 'application/pdf',
        fileSize: outBytes.byteLength,
        pageCount: orgPages.length,
        rawBytes: outBytes,
      });
      await onHistoryChanged?.();
      setStatusMsg(`Perubahan rotasi & urutan ${orgPages.length} halaman berhasil diterapkan.`);
    } catch (err) {
      setStatusMsg(`Gagal memutar/menyusun PDF: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  }

  async function runCompress() {
    if (!singleBytes) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const engine = getEngine();
      let stats = await engine.compressPdf(singleBytes, compressLevel);
      let bestBytes = stats.bytes;

      // If user enabled Deep Raster or lossless stream compression saved < 3% on a > 300 KB PDF, run page rasterizer fallback
      const savedRatio = (singleBytes.byteLength - bestBytes.byteLength) / singleBytes.byteLength;
      if (forceDeepRaster || (singleBytes.byteLength > 300 * 1024 && savedRatio < 0.03)) {
        const rasterCandidate = await rasterCompressPdfViaPages(singleBytes, compressLevel);
        if (rasterCandidate.byteLength < bestBytes.byteLength) {
          bestBytes = rasterCandidate;
        }
      }

      const stem = singleName.replace(/\.pdf$/i, '');
      const outName = `${stem}-compressed.pdf`;
      const savedPct = Math.max(
        0,
        Math.round(((singleBytes.byteLength - bestBytes.byteLength) / singleBytes.byteLength) * 100),
      );

      setResultFile({
        name: outName,
        mime: 'application/pdf',
        bytes: bestBytes,
        originalSize: singleBytes.byteLength,
        pageCount: singlePages.length || stats.pageCount,
      });

      await addActivityRecord({
        type: 'converted',
        docName: singleName,
        sourceFormat: 'pdf',
        targetFormat: 'pdf',
        outputName: outName,
        outputMime: 'application/pdf',
        fileSize: bestBytes.byteLength,
        pageCount: singlePages.length || stats.pageCount,
        rawBytes: bestBytes,
      });
      await onHistoryChanged?.();
      setStatusMsg(
        savedPct > 0
          ? `Ukuran PDF berhasil diperkecil ${savedPct}% (${formatBytes(singleBytes.byteLength)} → ${formatBytes(bestBytes.byteLength)}).`
          : `PDF sudah teroptimasi maksimal (${formatBytes(bestBytes.byteLength)}).`,
      );
    } catch (err) {
      setStatusMsg(`Gagal mengompres PDF: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  }

  const hasLoadedInput = mode === 'merge' ? mergeItems.length > 0 : Boolean(singleBytes);
  const totalMergePages = mergeItems.reduce((s, m) => s + m.pageCount, 0);
  const totalMergeBytes = mergeItems.reduce((s, m) => s + m.pdfBytes.byteLength, 0);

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
        if (e.dataTransfer.files?.length) {
          void handleIncomingFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* Top Mode & Action Bar */}
      <div className="section-panel action-toolbar">
        <div className="action-toolbar__group">
          <button
            type="button"
            className={`para-tab ${mode === 'merge' ? 'para-tab--active' : ''}`}
            onClick={() => {
              setMode('merge');
              setResultFile(null);
            }}
          >
            Gabung PDF
          </button>
          <button
            type="button"
            className={`para-tab ${mode === 'split' ? 'para-tab--active' : ''}`}
            onClick={() => {
              setMode('split');
              setResultFile(null);
            }}
          >
            Pisah Halaman
          </button>
          <button
            type="button"
            className={`para-tab ${mode === 'rotate' ? 'para-tab--active' : ''}`}
            onClick={() => {
              setMode('rotate');
              setResultFile(null);
            }}
          >
            Putar &amp; Susun
          </button>
          <button
            type="button"
            className={`para-tab ${mode === 'compress' ? 'para-tab--active' : ''}`}
            onClick={() => {
              setMode('compress');
              setResultFile(null);
            }}
          >
            Kompres PDF
          </button>
        </div>

        <div className="action-toolbar__group">
          <label className="para-btn para-btn--secondary" style={{ cursor: 'pointer' }}>
            {mode === 'merge' ? '+ Tambah Berkas' : singleBytes ? 'Ganti Berkas PDF' : 'Pilih Berkas PDF'}
            <input
              type="file"
              multiple={mode === 'merge'}
              accept={
                mode === 'merge'
                  ? '.pdf,.docx,.xlsx,.pptx,.ipynb,.png,.jpg,.jpeg,.webp,.md,.txt,.html'
                  : '.pdf'
              }
              onChange={(e) => {
                void handleIncomingFiles(e.target.files);
                e.target.value = '';
              }}
              style={{ display: 'none' }}
            />
          </label>

          {mode === 'merge' && (
            <button
              type="button"
              className="para-btn para-btn--warm"
              disabled={busy || mergeItems.length === 0}
              onClick={() => void runMerge()}
            >
              {busy ? 'Menggabungkan...' : `Gabungkan (${mergeItems.length})`}
            </button>
          )}
          {mode === 'split' && (
            <button
              type="button"
              className="para-btn para-btn--warm"
              disabled={busy || !singleBytes}
              onClick={() => void runSplit()}
            >
              {busy ? 'Memproses...' : splitSubMode === 'all-zip' ? 'Pisah Semua (.zip)' : 'Ekstrak Halaman'}
            </button>
          )}
          {mode === 'rotate' && (
            <button
              type="button"
              className="para-btn para-btn--warm"
              disabled={busy || !singleBytes}
              onClick={() => void runRotateAndOrder()}
            >
              {busy ? 'Menyimpan...' : 'Terapkan Rotasi & Urutan'}
            </button>
          )}
          {mode === 'compress' && (
            <button
              type="button"
              className="para-btn para-btn--warm"
              disabled={busy || !singleBytes}
              onClick={() => void runCompress()}
            >
              {busy ? 'Mengompres...' : 'Kompres Ukuran PDF'}
            </button>
          )}
        </div>
      </div>

      {statusMsg && (
        <div className="para-strip">
          <span style={{ fontSize: 13, fontWeight: 600 }}>{statusMsg}</span>
          {resultFile && (
            <span className="para-badge para-badge--solid">
              Hasil: {formatBytes(resultFile.bytes.byteLength)}
            </span>
          )}
        </div>
      )}

      {/* Full-Height 3-Column Studio */}
      <div className="sign-workspace">
        {/* LEFT RAIL: Tool Configuration & Source List */}
        <aside className="studio-rail studio-rail--left">
          {mode === 'merge' ? (
            <div className="section-panel studio-panel studio-panel--grow">
              <div className="studio-panel__head">
                <h3 className="studio-panel__title">Urutan Gabung</h3>
                <span className="para-badge para-badge--warm">{mergeItems.length} berkas</span>
              </div>

              {mergeItems.length === 0 ? (
                <div className="studio-empty-slot">
                  <p className="studio-empty-slot__text">
                    Tambahkan 2 atau lebih berkas PDF, Word, maupun gambar lampiran untuk disatukan menjadi satu PDF berurutan.
                  </p>
                </div>
              ) : (
                <div className="studio-doc-list" style={{ maxHeight: 380 }}>
                  {mergeItems.map((m, idx) => (
                    <div key={m.id} className="studio-doc-item">
                      <div className="studio-doc-item__main" style={{ cursor: 'default' }}>
                        <div className="studio-doc-item__top">
                          <span className="studio-doc-item__pill studio-doc-item__pill--done">
                            #{idx + 1}
                          </span>
                          <span className="studio-doc-item__meta">{m.pageCount} hal</span>
                        </div>
                        <div className="studio-doc-item__name">{m.name}</div>
                      </div>
                      <button
                        type="button"
                        className="studio-doc-item__del"
                        disabled={idx === 0}
                        onClick={() => moveMergeItem(idx, -1)}
                        title="Naikkan urutan"
                      >
                        ▲
                      </button>
                      <button
                        type="button"
                        className="studio-doc-item__del"
                        disabled={idx === mergeItems.length - 1}
                        onClick={() => moveMergeItem(idx, 1)}
                        title="Turunkan urutan"
                      >
                        ▼
                      </button>
                      <button
                        type="button"
                        className="studio-doc-item__del"
                        onClick={() => setMergeItems((prev) => prev.filter((x) => x.id !== m.id))}
                        title="Hapus"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="studio-spec-list" style={{ marginTop: 'auto' }}>
                <div className="studio-spec-row">
                  <span>Total Halaman</span>
                  <strong>{totalMergePages} hal</strong>
                </div>
                <div className="studio-spec-row">
                  <span>Total Ukuran</span>
                  <strong>{formatBytes(totalMergeBytes)}</strong>
                </div>
              </div>
            </div>
          ) : (
            <div className="section-panel studio-panel studio-panel--grow">
              <div className="studio-panel__head">
                <h3 className="studio-panel__title">Pengaturan Alat</h3>
              </div>

              {singleBytes ? (
                <div className="studio-spec-list">
                  <div className="studio-spec-row">
                    <span>Berkas</span>
                    <strong style={{ maxWidth: 130, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {singleName}
                    </strong>
                  </div>
                  <div className="studio-spec-row">
                    <span>Ukuran Asli</span>
                    <strong>{formatBytes(singleBytes.byteLength)}</strong>
                  </div>
                  <div className="studio-spec-row">
                    <span>Jumlah Halaman</span>
                    <strong>{singlePages.length} hal</strong>
                  </div>
                </div>
              ) : (
                <div className="studio-empty-slot">
                  <p className="studio-empty-slot__text">
                    Pilih satu berkas PDF terlebih dahulu untuk mengatur halaman atau kompresi.
                  </p>
                </div>
              )}

              {mode === 'split' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 6 }}>
                  <div className="studio-filter-row">
                    <button
                      type="button"
                      className={`para-tab para-tab--sm ${splitSubMode === 'extract' ? 'para-tab--active' : ''}`}
                      onClick={() => setSplitSubMode('extract')}
                    >
                      Rentang Pilihan
                    </button>
                    <button
                      type="button"
                      className={`para-tab para-tab--sm ${splitSubMode === 'all-zip' ? 'para-tab--active' : ''}`}
                      onClick={() => setSplitSubMode('all-zip')}
                    >
                      Pisah Semua (.zip)
                    </button>
                  </div>

                  {splitSubMode === 'extract' && (
                    <>
                      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)' }}>
                          Nomor / Rentang Halaman
                        </span>
                        <div className="para-input" style={{ width: '100%' }}>
                          <input
                            value={rangeInput}
                            onChange={(e) => applyRangeText(e.target.value)}
                            placeholder="Misal: 1-3, 5"
                            disabled={!singleBytes}
                          />
                        </div>
                      </label>
                      {singlePages.length > 0 && (
                        <div className="studio-filter-row">
                          <button
                            type="button"
                            className="para-tab para-tab--sm"
                            onClick={() => applyRangeText(`1-${singlePages.length}`)}
                          >
                            Semua
                          </button>
                          <button
                            type="button"
                            className="para-tab para-tab--sm"
                            onClick={() =>
                              applyRangeText(
                                singlePages
                                  .map((_, i) => i + 1)
                                  .filter((n) => n % 2 === 1)
                                  .join(', '),
                              )
                            }
                          >
                            Ganjil
                          </button>
                          <button
                            type="button"
                            className="para-tab para-tab--sm"
                            onClick={() =>
                              applyRangeText(
                                singlePages
                                  .map((_, i) => i + 1)
                                  .filter((n) => n % 2 === 0)
                                  .join(', '),
                              )
                            }
                          >
                            Genap
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {mode === 'rotate' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 6 }}>
                  <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)' }}>
                    Putar Seluruh Halaman Sekaligus
                  </span>
                  <button
                    type="button"
                    className="para-btn para-btn--secondary para-btn--sm"
                    disabled={!singleBytes}
                    onClick={() => rotateAllOrgItems(-90)}
                  >
                    ↺ Putar Semua Kiri (-90°)
                  </button>
                  <button
                    type="button"
                    className="para-btn para-btn--secondary para-btn--sm"
                    disabled={!singleBytes}
                    onClick={() => rotateAllOrgItems(90)}
                  >
                    ↻ Putar Semua Kanan (+90°)
                  </button>
                  <button
                    type="button"
                    className="para-btn para-btn--secondary para-btn--sm"
                    disabled={!singleBytes}
                    onClick={() => rotateAllOrgItems(180)}
                  >
                    ⇅ Balik 180°
                  </button>
                </div>
              )}

              {mode === 'compress' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 6 }}>
                  <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)' }}>
                    Tingkat Kompresi Ukuran
                  </span>
                  {(
                    [
                      ['ringan', 'Ringan · Kualitas Cetak', '~180 DPI · Teks & gambar tajam'],
                      ['sedang', 'Standar · Syarat Portal (< 2 MB)', '~140 DPI · Seimbang ukuran & detail'],
                      ['maksimal', 'Maksimal · Ukuran Terkecil', '~100 DPI · Penghematan ruang tinggi'],
                    ] as const
                  ).map(([lvl, title, desc]) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => {
                        setCompressLevel(lvl);
                        setResultFile(null);
                      }}
                      className={`pdf-preset-card ${compressLevel === lvl ? 'pdf-preset-card--active' : ''}`}
                    >
                      <strong>{title}</strong>
                      <span>{desc}</span>
                    </button>
                  ))}

                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 12, color: 'var(--text-secondary)', marginTop: 4, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={forceDeepRaster}
                      onChange={(e) => {
                        setForceDeepRaster(e.target.checked);
                        setResultFile(null);
                      }}
                      style={{ marginTop: 2, accentColor: 'var(--accent-primary)' }}
                    />
                    <span>Kompresi paksa halaman scan berat (ratakan gambar halaman agar ukuran turun drastis)</span>
                  </label>
                </div>
              )}
            </div>
          )}
        </aside>

        {/* CENTER VISUAL DESK */}
        <div className="studio-center-col">
          <div className={`doc-stage doc-stage--empty ${dragOver ? 'doc-stage--dragover' : ''}`}>
            {!hasLoadedInput ? (
              <div className="studio-empty-desk">
                <div className="doc-empty-dropzone">
                  <span className="para-badge" style={{ marginBottom: 10 }}>
                    STUDIO ALAT PDF · DIPROSES LOKAL DI PERANGKAT
                  </span>
                  <h2 style={{ marginBottom: 8 }}>
                    {mode === 'merge' && 'Gabungkan Beberapa PDF & Lampiran jadi Satu'}
                    {mode === 'split' && 'Pisahkan atau Ekstrak Halaman Tertentu dari PDF'}
                    {mode === 'rotate' && 'Putar Hasil Scan Miring & Susun Ulang Halaman'}
                    {mode === 'compress' && 'Kecilkan Ukuran File PDF untuk Syarat Unggah'}
                  </h2>
                  <p style={{ color: 'var(--text-secondary)', fontSize: 14, maxWidth: 500, margin: '0 auto 20px', lineHeight: 1.55 }}>
                    {mode === 'merge'
                      ? 'Tarik beberapa berkas PDF, DOCX, atau foto scan sekaligus ke meja kerja ini. Atur urutannya lalu satukan dalam 1 klik.'
                      : 'Tarik berkas PDF Anda ke meja kerja ini untuk melihat pratinjau setiap halaman dan memprosesnya seketika.'}
                  </p>
                  <label className="para-btn" style={{ cursor: 'pointer' }}>
                    {mode === 'merge' ? 'Pilih Beberapa Berkas' : 'Pilih Berkas PDF'}
                    <input
                      type="file"
                      multiple={mode === 'merge'}
                      accept={
                        mode === 'merge'
                          ? '.pdf,.docx,.xlsx,.pptx,.ipynb,.png,.jpg,.jpeg,.webp,.md,.txt,.html'
                          : '.pdf'
                      }
                      onChange={(e) => {
                        void handleIncomingFiles(e.target.files);
                        e.target.value = '';
                      }}
                      style={{ display: 'none' }}
                    />
                  </label>
                </div>

                <div className="conv-matrix-grid studio-desktop-extra">
                  <button type="button" className="section-panel pdf-tool-tile" onClick={() => setMode('merge')}>
                    <span className="studio-step-card__num">01 · MERGE</span>
                    <strong>Gabung PDF</strong>
                    <span className="studio-step-card__desc">Satukan banyak dokumen &amp; lampiran secara berurutan.</span>
                  </button>
                  <button type="button" className="section-panel pdf-tool-tile" onClick={() => setMode('split')}>
                    <span className="studio-step-card__num">02 · SPLIT</span>
                    <strong>Pisah Halaman</strong>
                    <span className="studio-step-card__desc">Ambil halaman pilihan atau pecah per lembar ke ZIP.</span>
                  </button>
                  <button type="button" className="section-panel pdf-tool-tile" onClick={() => setMode('rotate')}>
                    <span className="studio-step-card__num">03 · ROTATE</span>
                    <strong>Putar &amp; Susun</strong>
                    <span className="studio-step-card__desc">Perbaiki orientasi scan miring, geser, atau buang halaman.</span>
                  </button>
                  <button type="button" className="section-panel pdf-tool-tile" onClick={() => setMode('compress')}>
                    <span className="studio-step-card__num">04 · COMPRESS</span>
                    <strong>Kompres Ukuran</strong>
                    <span className="studio-step-card__desc">Perkecil MB berkas PDF agar lolos batas ukuran unggahan.</span>
                  </button>
                </div>
              </div>
            ) : mode === 'merge' ? (
              <div className="pdf-visual-grid">
                {mergeItems.map((item, idx) => (
                  <div key={item.id} className="pdf-page-card">
                    <div className="pdf-page-card__head">
                      <span className="para-badge para-badge--solid">#{idx + 1}</span>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-secondary)' }}>
                        {item.pageCount} hal · {formatBytes(item.pdfBytes.byteLength)}
                      </span>
                    </div>
                    <div className="pdf-page-card__Stage">
                      {item.thumbUrl && (
                        <img src={item.thumbUrl} alt={item.name} className="pdf-page-card__img" />
                      )}
                    </div>
                    <strong className="pdf-page-card__title" title={item.name}>
                      {item.name}
                    </strong>
                    <div className="pdf-page-card__actions">
                      <button
                        type="button"
                        className="para-tab para-tab--sm"
                        disabled={idx === 0}
                        onClick={() => moveMergeItem(idx, -1)}
                      >
                        ◀
                      </button>
                      <button
                        type="button"
                        className="para-tab para-tab--sm"
                        disabled={idx === mergeItems.length - 1}
                        onClick={() => moveMergeItem(idx, 1)}
                      >
                        ▶
                      </button>
                      <button
                        type="button"
                        className="para-tab para-tab--sm"
                        onClick={() => setMergeItems((prev) => prev.filter((x) => x.id !== item.id))}
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : mode === 'split' ? (
              <div className="pdf-visual-grid">
                {singlePages.map((pg, idx) => {
                  const selected = splitSubMode === 'all-zip' || selectedSplitSet.has(idx);
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        if (splitSubMode === 'extract') toggleSplitPage(idx);
                      }}
                      className={`pdf-page-card pdf-page-card--clickable ${selected ? 'pdf-page-card--selected' : ''}`}
                    >
                      <div className="pdf-page-card__head">
                        <span className={`para-badge ${selected ? 'para-badge--solid' : 'para-badge--warm'}`}>
                          Hal {idx + 1}
                        </span>
                        <span style={{ fontSize: 11, fontWeight: 700, color: selected ? 'var(--accent-primary)' : 'var(--text-secondary)' }}>
                          {selected ? 'TERPILIH' : 'DILEWATI'}
                        </span>
                      </div>
                      <div className="pdf-page-card__Stage">
                        <img src={pg.dataUrl} alt={`Halaman ${idx + 1}`} className="pdf-page-card__img" />
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : mode === 'rotate' ? (
              <div className="pdf-visual-grid">
                {orgPages.map((item, idx) => (
                  <div key={item.uid} className="pdf-page-card">
                    <div className="pdf-page-card__head">
                      <span className="para-badge para-badge--warm">
                        Urutan #{idx + 1} (Asli Hal {item.origIndex + 1})
                      </span>
                      {item.rotationDelta !== 0 && (
                        <span className="para-badge para-badge--solid">{item.rotationDelta}°</span>
                      )}
                    </div>
                    <div className="pdf-page-card__Stage">
                      <img
                        src={item.thumbUrl}
                        alt={`Halaman ${item.origIndex + 1}`}
                        className="pdf-page-card__img"
                        style={{
                          transform: `rotate(${item.rotationDelta}deg)`,
                          transition: 'transform 180ms ease',
                        }}
                      />
                    </div>
                    <div className="pdf-page-card__actions">
                      <button type="button" className="para-tab para-tab--sm" onClick={() => rotateOrgItem(idx, -90)} title="Putar kiri 90°">
                        ↺
                      </button>
                      <button type="button" className="para-tab para-tab--sm" onClick={() => rotateOrgItem(idx, 90)} title="Putar kanan 90°">
                        ↻
                      </button>
                      <button type="button" className="para-tab para-tab--sm" disabled={idx === 0} onClick={() => moveOrgPage(idx, -1)} title="Geser kiri">
                        ◀
                      </button>
                      <button type="button" className="para-tab para-tab--sm" disabled={idx === orgPages.length - 1} onClick={() => moveOrgPage(idx, 1)} title="Geser kanan">
                        ▶
                      </button>
                      {orgPages.length > 1 && (
                        <button type="button" className="para-tab para-tab--sm" onClick={() => removeOrgPage(idx)} title="Buang halaman ini">
                          ×
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              /* Compress Mode Visual Comparison */
              <div className="studio-empty-desk" style={{ justifyContent: 'flex-start' }}>
                <div className="section-panel" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <div>
                      <h3 style={{ margin: 0, fontSize: 17 }}>{singleName}</h3>
                      <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                        {singlePages.length} halaman · Tingkat kompresi: <strong>{compressLevel.toUpperCase()}</strong>
                      </span>
                    </div>
                    <button
                      type="button"
                      className="para-btn para-btn--warm"
                      disabled={busy}
                      onClick={() => void runCompress()}
                    >
                      {busy ? 'Mengompres...' : 'Jalankan Kompresi Sekarang'}
                    </button>
                  </div>

                  {/* Size comparison meter */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 14, background: 'var(--bg-canvas)', border: '1px solid var(--border-hairline)' }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 4 }}>
                        <span>Ukuran Awal</span>
                        <strong style={{ fontFamily: 'var(--font-mono)' }}>
                          {formatBytes(singleBytes?.byteLength || 0)}
                        </strong>
                      </div>
                      <div className="para-progress">
                        <div className="para-progress__fill" style={{ width: '100%', background: 'var(--border-strong)' }} />
                      </div>
                    </div>

                    {resultFile && (
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 4 }}>
                          <span style={{ fontWeight: 700, color: 'var(--accent-primary)' }}>
                            Ukuran Setelah Kompresi
                          </span>
                          <strong style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-primary)' }}>
                            {formatBytes(resultFile.bytes.byteLength)} (
                            {Math.max(
                              0,
                              Math.round(
                                (((singleBytes?.byteLength || 1) - resultFile.bytes.byteLength) /
                                  (singleBytes?.byteLength || 1)) *
                                  100,
                              ),
                            )}
                            % lebih hemat)
                          </strong>
                        </div>
                        <div className="para-progress">
                          <div
                            className="para-progress__fill"
                            style={{
                              width: `${Math.max(
                                8,
                                Math.min(
                                  100,
                                  Math.round(
                                    (resultFile.bytes.byteLength / (singleBytes?.byteLength || 1)) * 100,
                                  ),
                                ),
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {singlePages[0] && (
                  <div className="pdf-visual-grid">
                    {singlePages.slice(0, 6).map((pg, idx) => (
                      <div key={idx} className="pdf-page-card">
                        <div className="pdf-page-card__head">
                          <span className="para-badge para-badge--warm">Hal {idx + 1}</span>
                        </div>
                        <div className="pdf-page-card__Stage">
                          <img src={pg.dataUrl} alt={`Hal ${idx + 1}`} className="pdf-page-card__img" />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT INSPECTOR & OUTPUT RAIL */}
        <aside className="studio-rail studio-rail--right">
          <div className="section-panel studio-panel">
            <div className="studio-panel__head">
              <h3 className="studio-panel__title">Hasil Pemrosesan</h3>
            </div>

            {!resultFile ? (
              <div className="studio-empty-slot">
                <p className="studio-empty-slot__text">
                  Setelah menekan tombol proses di atas, berkas PDF hasil olahan siap diunduh, dibagikan, atau langsung dikirim ke ruang kerja <strong>Tanda Tangan (E-Sign)</strong>.
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="studio-spec-list">
                  <div className="studio-spec-row">
                    <span>Nama Berkas</span>
                    <strong style={{ maxWidth: 155, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {resultFile.name}
                    </strong>
                  </div>
                  <div className="studio-spec-row">
                    <span>Ukuran Hasil</span>
                    <strong>{formatBytes(resultFile.bytes.byteLength)}</strong>
                  </div>
                  {resultFile.pageCount && (
                    <div className="studio-spec-row">
                      <span>Halaman</span>
                      <strong>{resultFile.pageCount} hal</strong>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  className="para-btn"
                  style={{ width: '100%' }}
                  onClick={() => void saveFile(resultFile.name, resultFile.bytes, resultFile.mime)}
                >
                  Unduh {resultFile.mime === 'application/pdf' ? 'PDF' : 'ZIP'}
                </button>

                {resultFile.mime === 'application/pdf' && (
                  <button
                    type="button"
                    className="para-btn para-btn--warm"
                    style={{ width: '100%' }}
                    onClick={async () => {
                      const copy = new ArrayBuffer(resultFile.bytes.byteLength);
                      new Uint8Array(copy).set(resultFile.bytes);
                      const file = new File([copy], resultFile.name, { type: 'application/pdf' });
                      await onSendToESign(file);
                    }}
                  >
                    Lanjut Tanda Tangani →
                  </button>
                )}

                <button
                  type="button"
                  className={`para-btn para-btn--secondary para-btn--sm ${showShare ? 'para-tab--active' : ''}`}
                  style={{ width: '100%' }}
                  onClick={() => setShowShare((v) => !v)}
                >
                  Bagikan ke Email / Pesan
                </button>

                {showShare && (
                  <ShareDocActions
                    compact
                    docTitle={resultFile.name}
                    kind="converted"
                    srcFormat="pdf"
                    targetFormat={resultFile.mime === 'application/pdf' ? 'pdf' : 'zip'}
                    fileBytes={resultFile.bytes}
                    fileMime={resultFile.mime}
                  />
                )}
              </div>
            )}
          </div>

          <div className="section-panel studio-panel studio-panel--grow studio-desktop-extra">
            <div className="studio-panel__head">
              <h3 className="studio-panel__title">Keunggulan Alat PDF</h3>
            </div>
            <div className="studio-spec-list">
              <div className="studio-spec-row">
                <span>Teks Vektor</span>
                <strong>Tetap Tajam</strong>
              </div>
              <div className="studio-spec-row">
                <span>Batas Ukuran</span>
                <strong>Tanpa Kuota</strong>
              </div>
              <div className="studio-spec-row">
                <span>Kerahasiaan</span>
                <strong>100% di Perangkat</strong>
              </div>
            </div>
            <p className="studio-empty-slot__text" style={{ marginTop: 4 }}>
              Seluruh proses penggabungan, pemisahan halaman, rotasi hasil scan, dan kompresi ukuran PDF berjalan langsung di perangkat Anda tanpa mengunggah dokumen ke server pihak ketiga.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
