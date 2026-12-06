import { useRef, useState } from 'react';

type FormatCategory = 'dokumen' | 'gambar' | 'data' | 'arsip';

const FORMAT_GROUPS: Record<
  FormatCategory,
  { label: string; summary: string; conversions: string[] }
> = {
  dokumen: {
    label: 'Dokumen',
    summary: 'Baca, tinjau tiap halaman, tanda tangani, atau ekspor ke format siap kirim.',
    conversions: ['DOCX ke PDF', 'XLSX ke PDF / CSV', 'PPTX ke PDF', 'PDF Gabung / Tanda Tangan'],
  },
  gambar: {
    label: 'Gambar',
    summary: 'Konversi ukuran dan format gambar sekaligus membersihkan latar tanda tangan.',
    conversions: ['PNG / JPG / WEBP', 'SVG ke PNG / ICO', 'TIFF / BMP ke PDF', 'Ekstraksi TTD Transparan'],
  },
  data: {
    label: 'Data & Teks',
    summary: 'Pertukaran data terstruktur yang rapi untuk kebutuhan administrasi dan laporan.',
    conversions: ['CSV ke JSON / YAML', 'JSON ke CSV / YAML', 'Markdown ke HTML / PDF', 'Teks Polos ke PDF'],
  },
  arsip: {
    label: 'Arsip',
    summary: 'Kemaskan banyak berkas hasil tanda tangan maupun konversi menjadi satu bundel.',
    conversions: ['Gabung ke ZIP', 'Ekstrak Berkas ZIP', 'Ekspor Massal', 'Cadangan Brankas'],
  },
};

const INK_SWATCHES = [
  { color: '#3D2117', label: 'Umber' },
  { color: '#1C120E', label: 'Gelap' },
  { color: '#D94F2A', label: 'Vermilion' },
] as const;

export function InteractiveShowcase() {
  const padRef = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);
  const [hasStroke, setHasStroke] = useState(false);
  const [inkColor, setInkColor] = useState<string>('#3D2117');
  const [activeGroup, setActiveGroup] = useState<FormatCategory>('dokumen');

  function pt(e: React.PointerEvent<HTMLCanvasElement>) {
    const c = padRef.current!;
    const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * c.width, y: ((e.clientY - r.top) / r.height) * c.height };
  }

  function down(e: React.PointerEvent<HTMLCanvasElement>) {
    const c = padRef.current;
    if (!c) return;
    c.setPointerCapture(e.pointerId);
    drawing.current = true;
    const p = pt(e);
    const ctx = c.getContext('2d')!;
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    setHasStroke(true);
  }

  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current || !padRef.current) return;
    const p = pt(e);
    const ctx = padRef.current.getContext('2d')!;
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }

  function clear() {
    const c = padRef.current;
    if (!c) return;
    c.getContext('2d')!.clearRect(0, 0, c.width, c.height);
    setHasStroke(false);
  }

  const currentGroup = FORMAT_GROUPS[activeGroup];

  return (
    <section id="fitur" className="section-wrap">
      <div style={{ maxWidth: 680, marginBottom: 32 }}>
        <h2 style={{ fontSize: 'clamp(1.8rem, 3.2vw, 2.5rem)', marginBottom: 10 }}>
          Dirancang untuk Pekerjaan Dokumen Sehari-hari
        </h2>
        <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 16, lineHeight: 1.6 }}>
          Dua kebutuhan utama dalam satu meja kerja: menyiapkan tanda tangan yang bersih serta mengubah format berkas tanpa ribet.
        </p>
      </div>

      <div className="grid-2">
        <div className="draft-box">
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <h3>Ruang Gores Tanda Tangan</h3>
            {hasStroke && (
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent-primary)' }}>
                Tersedia di Kanvas
              </span>
            )}
          </div>
          <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginTop: 0, marginBottom: 12 }}>
            Uji kehalusan goresan pena atau pilih warna tinta sebelum menandatangani dokumen di dalam aplikasi.
          </p>

          <canvas
            ref={padRef}
            width={520}
            height={160}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={() => { drawing.current = false; }}
            style={{
              width: '100%',
              height: 158,
              background: '#FBF7F0',
              border: '1.5px solid var(--border-strong)',
              cursor: 'crosshair',
              touchAction: 'none',
              display: 'block',
            }}
          />

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12, alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {INK_SWATCHES.map((sw) => (
                <button
                  key={sw.color}
                  type="button"
                  className={`para-tab ${inkColor === sw.color ? 'para-tab--active' : ''}`}
                  onClick={() => setInkColor(sw.color)}
                >
                  {sw.label}
                </button>
              ))}
            </div>
            <button type="button" className="para-btn para-btn--secondary para-btn--sm" onClick={clear}>
              Bersihkan
            </button>
          </div>
        </div>

        <div className="draft-box">
          <h3 style={{ marginBottom: 10 }}>Cakupan Format Berkas</h3>
          <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginTop: 0, marginBottom: 14 }}>
            Pilih kategori untuk melihat format yang langsung dapat dibuka dan dikonversi di dalam aplikasi.
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
            {(Object.keys(FORMAT_GROUPS) as FormatCategory[]).map((key) => (
              <button
                key={key}
                type="button"
                className={`para-tab ${activeGroup === key ? 'para-tab--active' : ''}`}
                onClick={() => setActiveGroup(key)}
              >
                {FORMAT_GROUPS[key].label}
              </button>
            ))}
          </div>

          <div className="para-strip para-strip--tint" style={{ alignItems: 'flex-start', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: 14, color: 'var(--text-primary)', fontWeight: 600 }}>
              {currentGroup.summary}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {currentGroup.conversions.map((item) => (
                <span key={item} className="para-badge">
                  {item}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
