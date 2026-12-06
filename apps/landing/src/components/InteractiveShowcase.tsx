import { useEffect, useState } from 'react';

type DocState = 'waiting' | 'done';

interface SampleQueueDoc {
  id: string;
  name: string;
  state: DocState;
}

const INITIAL_QUEUE: SampleQueueDoc[] = [
  { id: 'd1', name: 'Perjanjian-Kerja-2026.pdf', state: 'done' },
  { id: 'd2', name: 'Berita-Acara-Serah-Terima.docx', state: 'waiting' },
  { id: 'd3', name: 'Laporan-Eksperimen.ipynb', state: 'waiting' },
];

const CONV_PRESETS = [
  { id: 'ipynb-html', label: 'IPYNB ke HTML', detected: 'Jupyter Notebook (.ipynb)', out: 'notebook.html' },
  { id: 'ipynb-pdf', label: 'IPYNB ke PDF', detected: 'Jupyter Notebook (.ipynb)', out: 'notebook.pdf' },
  { id: 'html-ipynb', label: 'HTML ke IPYNB', detected: 'Halaman Web (.html)', out: 'halaman.ipynb' },
  { id: 'pdf-ipynb', label: 'PDF ke IPYNB', detected: 'Dokumen Portabel (.pdf)', out: 'dokumen.ipynb' },
  { id: 'docx-pdf', label: 'DOCX ke PDF', detected: 'Dokumen Word (.docx)', out: 'kontrak.pdf' },
  { id: 'png-webp', label: 'PNG ke WEBP', detected: 'Gambar PNG (.png)', out: 'gambar.webp' },
];

export function InteractiveShowcase() {
  const [wipePercent, setWipePercent] = useState(54);
  const [queueDocs, setQueueDocs] = useState<SampleQueueDoc[]>(INITIAL_QUEUE);
  const [queueTab, setQueueTab] = useState<'all' | DocState>('all');
  const [presetId, setPresetId] = useState(CONV_PRESETS[0].id);
  const [convStage, setConvStage] = useState<'idle' | 'working' | 'done'>('idle');

  useEffect(() => {
    if (convStage !== 'working') return;
    const t = window.setTimeout(() => setConvStage('done'), 900);
    return () => window.clearTimeout(t);
  }, [convStage]);

  const activePreset = CONV_PRESETS.find((p) => p.id === presetId) ?? CONV_PRESETS[0];
  const rightTop = Math.min(108, wipePercent * 1.08);
  const rightBot = Math.max(-8, wipePercent * 1.08 - 10);

  const visibleQueue = queueDocs.filter((d) =>
    queueTab === 'all' ? true : d.state === queueTab,
  );
  const doneItem = queueDocs.find((d) => d.state === 'done') ?? queueDocs[0];

  function toggleDocState(id: string) {
    setQueueDocs((prev) =>
      prev.map((d) =>
        d.id === id ? { ...d, state: d.state === 'done' ? 'waiting' : 'done' } : d,
      ),
    );
  }

  return (
    <section id="fitur" className="section-wrap">
      <div style={{ maxWidth: 720, marginBottom: 32 }}>
        <h2 style={{ fontSize: 'clamp(1.85rem, 3.2vw, 2.6rem)', marginBottom: 10 }}>
          Tiga Alur Kerja Utama yang Teruji Langsung
        </h2>
        <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 16, lineHeight: 1.6 }}>
          Coba penggeser pembersih tanda tangan, kelola antrean dokumen menunggu maupun selesai, serta uji alur konversi notebook dan berkas lainnya.
        </p>
      </div>

      <div className="showcase-3">
        {/* Card 1: Interactive Diagonal Wipe Signature Cleaner */}
        <div className="draft-box showcase-card">
          <div>
            <h3 style={{ marginBottom: 6 }}>Pembersih Latar Tanda Tangan</h3>
            <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginTop: 0, marginBottom: 14 }}>
              Geser pembatas di bawah untuk membandingkan foto kertas sebelum dan sesudah dibersihkan otomatis.
            </p>
          </div>

          <div className="wipe-stage">
            {/* Before layer */}
            <div className="wipe-stage__before">
              <span className="wipe-label wipe-label--left">Foto Kertas</span>
              <svg viewBox="0 0 320 110" style={{ width: '78%', height: 'auto' }} aria-hidden="true">
                <path
                  d="M 24 80 C 38 42, 62 16, 84 18 C 96 19, 82 58, 66 80 C 88 52, 114 36, 124 46 C 132 54, 110 78, 124 80 C 142 82, 160 46, 178 44 C 188 43, 180 72, 196 74 C 214 76, 232 46, 254 42 C 266 40, 260 68, 282 62 C 294 58, 302 48, 310 40"
                  stroke="#4B3429"
                  strokeWidth="5"
                  strokeLinecap="round"
                  fill="none"
                />
                <path d="M 40 94 C 120 88, 210 82, 296 76" stroke="#4B3429" strokeWidth="2.5" strokeLinecap="round" fill="none" />
              </svg>
            </div>

            {/* After layer */}
            <div
              className="wipe-stage__after"
              style={{
                clipPath: `polygon(-10% 0%, ${rightTop}% 0%, ${rightBot}% 100%, -10% 100%)`,
              }}
            >
              <span className="wipe-label wipe-label--right">PNG Transparan</span>
              <svg viewBox="0 0 320 110" style={{ width: '78%', height: 'auto' }} aria-hidden="true">
                <path
                  d="M 24 80 C 38 42, 62 16, 84 18 C 96 19, 82 58, 66 80 C 88 52, 114 36, 124 46 C 132 54, 110 78, 124 80 C 142 82, 160 46, 178 44 C 188 43, 180 72, 196 74 C 214 76, 232 46, 254 42 C 266 40, 260 68, 282 62 C 294 58, 302 48, 310 40"
                  stroke="#3D2117"
                  strokeWidth="5"
                  strokeLinecap="round"
                  fill="none"
                />
                <path d="M 40 94 C 120 88, 210 82, 296 76" stroke="#3D2117" strokeWidth="2.5" strokeLinecap="round" fill="none" />
              </svg>
            </div>

            <div className="wipe-divider" style={{ left: `${wipePercent}%` }} aria-hidden="true" />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>Geser</span>
            <input
              type="range"
              min={8}
              max={92}
              value={wipePercent}
              onChange={(e) => setWipePercent(Number(e.target.value))}
              aria-label="Geser pembanding sebelum dan sesudah"
              style={{ flex: 1, accentColor: '#D94F2A', cursor: 'ew-resize' }}
            />
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5 }}>{wipePercent}%</span>
          </div>
        </div>

        {/* Card 2: Multi-Document Menunggu / Selesai & Quick Share */}
        <div className="draft-box showcase-card">
          <div>
            <h3 style={{ marginBottom: 6 }}>Antrean Dokumen &amp; Kirim Pesan</h3>
            <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginTop: 0, marginBottom: 12 }}>
              Buka banyak dokumen sekaligus. Berkas yang selesai ditandatangani langsung siap dikirim dengan judul terisi otomatis.
            </p>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
            {(['all', 'waiting', 'done'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                className={`para-tab ${queueTab === tab ? 'para-tab--active' : ''}`}
                onClick={() => setQueueTab(tab)}
              >
                {tab === 'all' ? 'Semua' : tab === 'waiting' ? 'Menunggu' : 'Selesai'}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
            {visibleQueue.map((doc) => (
              <div
                key={doc.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '8px 10px',
                  border: '1px solid var(--border-hairline)',
                  background: doc.state === 'done' ? 'var(--bg-highlight)' : 'var(--bg-canvas)',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {doc.name}
                  </div>
                  <div style={{ fontSize: 11, color: doc.state === 'done' ? 'var(--accent-primary)' : 'var(--text-secondary)', fontWeight: 700 }}>
                    {doc.state === 'done' ? 'Selesai' : 'Menunggu'}
                  </div>
                </div>
                <button
                  type="button"
                  className="para-btn para-btn--secondary para-btn--sm"
                  onClick={() => toggleDocState(doc.id)}
                >
                  {doc.state === 'done' ? 'Batal' : 'Tandai Selesai'}
                </button>
              </div>
            ))}
          </div>

          <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--border-hairline)', display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            <span style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginRight: 4 }}>Kirim:</span>
            <a
              className="para-tab"
              style={{ textDecoration: 'none' }}
              href={`https://wa.me/?text=${encodeURIComponent(`Halo, berikut dokumen "${doneItem.name}" yang telah ditandatangani melalui Atsify.`)}`}
              target="_blank"
              rel="noreferrer"
            >
              WhatsApp
            </a>
            <a
              className="para-tab"
              style={{ textDecoration: 'none' }}
              href={`mailto:?subject=${encodeURIComponent(`Dokumen: ${doneItem.name}`)}&body=${encodeURIComponent(`Berikut dokumen "${doneItem.name}" dari Atsify.`)}`}
            >
              Email
            </a>
            <a
              className="para-tab"
              style={{ textDecoration: 'none' }}
              href={`https://t.me/share/url?url=%20&text=${encodeURIComponent(`Dokumen "${doneItem.name}" selesai ditandatangani di Atsify.`)}`}
              target="_blank"
              rel="noreferrer"
            >
              Telegram
            </a>
          </div>
        </div>

        {/* Card 3: Interactive Dropdown + IPYNB Conversion Animation */}
        <div className="draft-box showcase-card">
          <div>
            <h3 style={{ marginBottom: 6 }}>Deteksi Format &amp; Konversi .ipynb</h3>
            <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginTop: 0, marginBottom: 12 }}>
              Deteksi format otomatis saat berkas diimpor dan pilih hasil lewat dropdown, termasuk bolak-balik .ipynb, HTML, dan PDF.
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 1 }}>
            <div className="para-badge">{activePreset.detected}</div>

            <div className="landing-select">
              <select
                value={presetId}
                onChange={(e) => {
                  setPresetId(e.target.value);
                  setConvStage('idle');
                }}
                aria-label="Pilih jalur konversi"
              >
                {CONV_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div
              style={{
                padding: 12,
                background: 'var(--bg-canvas)',
                border: '1px solid var(--border-hairline)',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5, fontWeight: 700 }}>
                <span>{activePreset.out}</span>
                {convStage === 'working' && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-primary)' }}>
                    <svg className="landing-spin" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
                      <path d="M12 3a9 9 0 1 1-6.36 2.64" />
                    </svg>
                    Memproses
                  </span>
                )}
                {convStage === 'done' && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--accent-primary)' }}>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" aria-hidden="true">
                      <path className="landing-check-draw" d="M5 12.5 10 17.5 19 6.5" />
                    </svg>
                    Selesai
                  </span>
                )}
              </div>

              <div className="landing-progress">
                <div
                  className="landing-progress__fill"
                  style={{
                    width: convStage === 'done' ? '100%' : convStage === 'working' ? '64%' : '0%',
                  }}
                />
              </div>
            </div>
          </div>

          <div style={{ marginTop: 12, display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="para-btn para-btn--sm"
              disabled={convStage === 'working'}
              onClick={() => setConvStage('working')}
            >
              {convStage === 'working' ? 'Memproses...' : 'Jalankan Konversi'}
            </button>
            <button
              type="button"
              className="para-btn para-btn--secondary para-btn--sm"
              onClick={() => setConvStage('idle')}
            >
              Ulang
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
