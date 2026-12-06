import { useEffect, useRef, useState } from 'react';
import { saveFile } from '../platform/save';
import {
  addSignature,
  deleteSignature,
  exportEncryptedVault,
  importEncryptedVault,
  type SignatureItem,
} from '../vault/store';
import { SmartSignatureImporter } from './SmartSignatureImporter';

interface BrankasTabProps {
  signatures: SignatureItem[];
  onRefresh: () => Promise<void>;
}

interface Pt {
  x: number;
  y: number;
}

export function BrankasTab({ signatures, onRefresh }: BrankasTabProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const ptsRef = useRef<Pt[]>([]);
  const [hasStroke, setHasStroke] = useState(false);
  const [inkColor, setInkColor] = useState<'#1C120E' | '#3D2117' | '#D94F2A'>('#3D2117');
  const [sigName, setSigName] = useState('TTD Utama');

  // Initials generator state
  const [initialText, setInitialText] = useState('');

  // Vault export/import
  const [passphrase, setPassphrase] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [thumbUrls, setThumbUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    const urls: Record<string, string> = {};
    for (const item of signatures) {
      urls[item.id] = URL.createObjectURL(item.png);
    }
    setThumbUrls(urls);
    return () => {
      Object.values(urls).forEach((u) => URL.revokeObjectURL(u));
    };
  }, [signatures]);

  function getCanvasPoint(e: React.PointerEvent<HTMLCanvasElement>): Pt {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const p = getCanvasPoint(e);
    ptsRef.current = [p];
    const ctx = canvas.getContext('2d')!;
    ctx.strokeStyle = inkColor;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 1.6, 0, Math.PI * 2);
    ctx.fillStyle = inkColor;
    ctx.fill();
    setHasStroke(true);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d')!;
    const pts = ptsRef.current;
    const next = getCanvasPoint(e);
    const prev = pts[pts.length - 1];
    const dist = Math.hypot(next.x - prev.x, next.y - prev.y);
    if (dist < 1.5) return;

    pts.push(next);
    const len = pts.length;
    if (len >= 3) {
      const p0 = pts[len - 3];
      const p1 = pts[len - 2];
      const p2 = pts[len - 1];
      const mid1x = (p0.x + p1.x) / 2;
      const mid1y = (p0.y + p1.y) / 2;
      const mid2x = (p1.x + p2.x) / 2;
      const mid2y = (p1.y + p2.y) / 2;
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = Math.max(2.0, Math.min(4.2, 4.4 - dist * 0.08));
      ctx.beginPath();
      ctx.moveTo(mid1x, mid1y);
      ctx.quadraticCurveTo(p1.x, p1.y, mid2x, mid2y);
      ctx.stroke();
    }
  }

  function handlePointerUp() {
    drawingRef.current = false;
    ptsRef.current = [];
  }

  function clearPad() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.getContext('2d')!.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  }

  async function savePad() {
    const canvas = canvasRef.current;
    if (!canvas || !hasStroke) return;
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
    if (!blob) return;
    await addSignature(sigName, 'drawn', blob);
    clearPad();
    setStatusMsg('Tanda tangan berhasil disimpan.');
    await onRefresh();
  }

  async function saveInitials() {
    const text = initialText.trim();
    if (!text) return;
    const c = document.createElement('canvas');
    c.width = 480;
    c.height = 180;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.fillStyle = inkColor;
    ctx.font = '700 84px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, c.width / 2, c.height / 2);
    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/png'));
    if (!blob) return;
    await addSignature(`Paraf ${text}`, 'initial', blob);
    setStatusMsg(`Paraf "${text}" berhasil disimpan.`);
    await onRefresh();
  }

  async function handleExportVault() {
    if (!passphrase) {
      setStatusMsg('Isi passphrase terlebih dahulu untuk mengenkripsi brankas.');
      return;
    }
    try {
      const blob = await exportEncryptedVault(passphrase);
      await saveFile('atsify-backup.atsify-vault', blob, 'application/octet-stream');
      setStatusMsg('Brankas terenkripsi berhasil diekspor.');
    } catch (err) {
      setStatusMsg(`Gagal ekspor: ${String(err)}`);
    }
  }

  async function handleImportVault(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!passphrase) {
      setStatusMsg('Isi passphrase untuk membuka file .atsify-vault.');
      return;
    }
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const count = await importEncryptedVault(bytes, passphrase);
      setStatusMsg(`Berhasil mengimpor ${count} tanda tangan ke perangkat ini.`);
      await onRefresh();
    } catch (err) {
      setStatusMsg(`Gagal impor: ${String(err)}`);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {statusMsg && (
        <div className="para-strip">
          <span style={{ fontWeight: 600 }}>{statusMsg}</span>
          <button className="para-btn para-btn--secondary para-btn--sm" onClick={() => setStatusMsg(null)}>
            Tutup
          </button>
        </div>
      )}

      {/* Smart Importer (Gambar / PDF -> Deteksi TTD & Hapus Background Otomatis) */}
      <div className="section-panel">
        <SmartSignatureImporter
          onSaved={async () => {
            setStatusMsg('Tanda tangan hasil deteksi otomatis berhasil disimpan.');
            await onRefresh();
          }}
        />
      </div>

      <div className="grid-2">
        {/* Pad Gambar TTD */}
        <div className="section-panel">
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <h2>Gambar Tanda Tangan</h2>
          </div>

          <canvas
            ref={canvasRef}
            width={640}
            height={220}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{
              width: '100%',
              height: 185,
              background: '#FFFDF9',
              border: '1.5px solid var(--border-strong)',
              cursor: 'crosshair',
              touchAction: 'none',
              display: 'block',
            }}
          />

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12, alignItems: 'center' }}>
            <div className="para-input" style={{ flex: '1 1 150px' }}>
              <input
                value={sigName}
                onChange={(e) => setSigName(e.target.value)}
                placeholder="Nama TTD"
                aria-label="Nama tanda tangan"
              />
            </div>

            <button
              type="button"
              className={`para-tab para-tab--sm ${inkColor === '#1C120E' ? 'para-tab--active' : ''}`}
              onClick={() => setInkColor('#1C120E')}
            >
              Tinta Gelap
            </button>
            <button
              type="button"
              className={`para-tab para-tab--sm ${inkColor === '#3D2117' ? 'para-tab--active' : ''}`}
              onClick={() => setInkColor('#3D2117')}
            >
              Umber
            </button>
            <button
              type="button"
              className={`para-tab para-tab--sm ${inkColor === '#D94F2A' ? 'para-tab--active' : ''}`}
              onClick={() => setInkColor('#D94F2A')}
            >
              Vermilion
            </button>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 12 }}>
            <button type="button" className="para-btn" onClick={savePad} disabled={!hasStroke}>
              Simpan ke Brankas
            </button>
            <button type="button" className="para-btn para-btn--secondary" onClick={clearPad}>
              Bersihkan
            </button>
          </div>
        </div>

        {/* Paraf Cepat & Backup Terenkripsi */}
        <div className="section-panel" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div>
            <h3 style={{ marginBottom: 10 }}>Paraf / Inisial Cepat</h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
              <div className="para-input" style={{ flex: '1 1 140px' }}>
                <input
                  value={initialText}
                  onChange={(e) => setInitialText(e.target.value)}
                  maxLength={10}
                  placeholder="Ketik inisial"
                />
              </div>
              <button type="button" className="para-btn para-btn--secondary" onClick={saveInitials}>
                Buat Paraf
              </button>
            </div>
          </div>

          <div style={{ borderTop: '1.5px solid var(--border-hairline)', paddingTop: 16 }}>
            <h3 style={{ marginBottom: 8 }}>Cadangkan &amp; Pindahkan Brankas</h3>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 0, marginBottom: 10 }}>
              Simpan salinan koleksi tanda tangan dalam berkas terenkripsi untuk dipindahkan ke perangkat lain.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <div className="para-input" style={{ flex: '1 1 160px' }}>
                <input
                  type="password"
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  placeholder="Kata sandi berkas"
                />
              </div>
              <button type="button" className="para-btn para-btn--secondary para-btn--sm" onClick={handleExportVault}>
                Ekspor Brankas
              </button>
              <label className="para-btn para-btn--secondary para-btn--sm" style={{ cursor: 'pointer' }}>
                Impor Brankas
                <input type="file" accept=".atsify-vault" onChange={handleImportVault} style={{ display: 'none' }} />
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Daftar TTD Tersimpan */}
      <div className="section-panel">
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 14 }}>
          <h2>Koleksi Tanda Tangan Tersimpan ({signatures.length})</h2>
        </div>

        {signatures.length === 0 ? (
          <div className="para-strip para-strip--muted">
            <span>Belum ada tanda tangan tersimpan. Gunakan Import TTD di atas atau gambar TTD pada kanvas.</span>
          </div>
        ) : (
          <div className="sig-collection-grid">
            {signatures.map((item) => (
              <div key={item.id} className="para-card-wrap">
                <div className="para-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                    <strong style={{ fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.name}</strong>
                    <span className="para-badge">{item.kind.toUpperCase()}</span>
                  </div>
                  <div
                    className="warm-checkerboard"
                    style={{
                      height: 76,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      border: '1px solid var(--border-hairline)',
                      marginBottom: 10,
                      padding: 6,
                    }}
                  >
                    {thumbUrls[item.id] && (
                      <img src={thumbUrls[item.id]} alt={item.name} style={{ maxHeight: 62, maxWidth: '92%', objectFit: 'contain' }} />
                    )}
                  </div>
                  <button
                    type="button"
                    className="para-btn para-btn--secondary para-btn--sm"
                    onClick={async () => {
                      await deleteSignature(item.id);
                      await onRefresh();
                    }}
                  >
                    Hapus
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
