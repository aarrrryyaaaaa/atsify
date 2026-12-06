import { useState } from 'react';
import { getEngine, type OutFile } from '../engine';
import { saveFile } from '../platform/save';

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

export function KonversiTab() {
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [busyAll, setBusyAll] = useState(false);

  async function enqueueFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const engine = getEngine();
    const added: QueueItem[] = [];
    for (const file of Array.from(fileList)) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const srcExt = await engine.detect(file.name, bytes);
      const targets = await engine.supportedTargets(srcExt);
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

  function setTarget(id: string, tgt: string) {
    setQueue((prev) =>
      prev.map((q) => (q.id === id ? { ...q, selectedTarget: tgt, status: 'siap', outputs: [], progress: 0 } : q)),
    );
  }

  async function convertAll() {
    setBusyAll(true);
    const engine = getEngine();
    for (const item of queue) {
      setQueue((prev) => prev.map((q) => (q.id === item.id ? { ...q, status: 'memproses', progress: 45 } : q)));
      try {
        const outputs = await engine.convert(item.name, item.bytes, item.selectedTarget);
        setQueue((prev) =>
          prev.map((q) => (q.id === item.id ? { ...q, status: 'selesai', progress: 100, outputs } : q)),
        );
      } catch (err) {
        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id ? { ...q, status: 'gagal', progress: 0, error: String(err) } : q,
          ),
        );
      }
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
        className="section-panel"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void enqueueFiles(e.dataTransfer.files);
        }}
        style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}
      >
        <div>
          <h2 style={{ marginBottom: 4 }}>Konversi Berkas</h2>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
            Ubah format dokumen kantor (DOCX, XLSX, PPTX), gambar (PNG, JPG, WEBP, SVG, TIFF, BMP, ICO), data teks (CSV, JSON, YAML, MD, HTML, TXT, PDF), dan arsip ZIP.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <label className="para-btn" style={{ cursor: 'pointer' }}>
            + Tambah File
            <input type="file" multiple onChange={(e) => void enqueueFiles(e.target.files)} style={{ display: 'none' }} />
          </label>
          <button type="button" className="para-btn para-btn--warm" onClick={convertAll} disabled={busyAll || queue.length === 0}>
            {busyAll ? 'Mengonversi...' : 'Konversi Semua'}
          </button>
          {doneCount > 0 && (
            <button type="button" className="para-btn para-btn--secondary" onClick={downloadAllZip}>
              Unduh semua (.zip)
            </button>
          )}
        </div>
      </div>

      {/* Queue list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {queue.length === 0 ? (
          <div className="para-strip para-strip--muted">
            <span>Tarik berkas ke area di atas atau pilih <strong>+ Tambah File</strong> untuk memulai konversi.</span>
          </div>
        ) : (
          queue.map((item) => (
            <div key={item.id} className="para-strip" style={{ flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 220, flex: '1 1 260px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 14 }}>{item.name}</strong>
                  <span className="para-badge">
                    .{item.srcExt.toUpperCase()} → .{item.selectedTarget.toUpperCase()}
                  </span>
                </div>
                <div className="para-progress">
                  <div className="para-progress__fill" style={{ width: `${item.progress}%` }} />
                </div>
                {item.error && <span style={{ fontSize: 12, color: 'var(--accent-primary)' }}>{item.error}</span>}
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {item.targets.map((tgt) => (
                  <button
                    key={tgt}
                    type="button"
                    className={`para-tab para-tab--sm ${item.selectedTarget === tgt ? 'para-tab--active' : ''}`}
                    onClick={() => setTarget(item.id, tgt)}
                  >
                    {tgt}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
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
                <button
                  type="button"
                  className="para-btn para-btn--secondary para-btn--sm"
                  onClick={() => setQueue((prev) => prev.filter((q) => q.id !== item.id))}
                >
                  Hapus
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
