import { useEffect } from 'react';
import { ScrollWorldHero } from './components/ScrollWorldHero';
import { InteractiveShowcase } from './components/InteractiveShowcase';

const RELEASE_URL = 'https://github.com/aarrrryyaaaaa/atsify/releases/tag/v1.0.0';
const WINDOWS_EXE_URL =
  'https://github.com/aarrrryyaaaaa/atsify/releases/download/v1.0.0/Atsify_1.0.0_x64-setup.exe';

export function App() {
  useEffect(() => {
    const items = Array.from(document.querySelectorAll('.reveal-item'));
    if (items.length === 0) return;

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed');
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12 },
    );

    items.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <div>
      <ScrollWorldHero />

      <div className="landing-body">
        <InteractiveShowcase />

        <section id="video-demo" className="section-wrap reveal-item" style={{ paddingTop: 12 }}>
          <div style={{ maxWidth: 680, marginBottom: 20 }}>
            <h2 style={{ fontSize: 'clamp(1.6rem, 2.8vw, 2.3rem)', marginBottom: 8 }}>
              Lihat Alur Kerja Atsify
            </h2>
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 15 }}>
              Dari membuka dokumen kontrak, membersihkan latar tanda tangan secara otomatis, hingga mengunduh berkas siap pakai.
            </p>
          </div>

          <div className="landing-video-frame">
            <video
              controls
              playsInline
              preload="metadata"
              poster="/videos/still-02.png"
              src="/videos/atsify-promo-16x9.mp4"
            />
          </div>
        </section>

        <section id="keunggulan" className="section-wrap" style={{ paddingTop: 12 }}>
          <h2 className="reveal-item" style={{ fontSize: 'clamp(1.7rem, 3vw, 2.4rem)', marginBottom: 22 }}>
            Dokumen Anda Tetap Milik Anda
          </h2>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="para-strip reveal-item">
              <div>
                <strong>Pratinjau Utuh Sebelum Menyimpan</strong>
                <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                  Tinjau posisi tanda tangan di setiap halaman dan periksa hasil akhir sebelum mengunduh berkas.
                </div>
              </div>
              <span className="para-badge">Pratinjau Penuh</span>
            </div>

            <div className="para-strip para-strip--tint reveal-item">
              <div>
                <strong>Pembersihan Latar Tanda Tangan Otomatis</strong>
                <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                  Ambil tanda tangan dari foto kertas atau berkas PDF; bayangan kertas dibersihkan menjadi PNG transparan.
                </div>
              </div>
              <span className="para-badge">Deteksi Otomatis</span>
            </div>

            <div className="para-strip reveal-item">
              <div>
                <strong>Berjalan Langsung di Perangkat Anda</strong>
                <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                  Seluruh pengolahan berkas dan brankas tanda tangan berjalan tanpa perlu akun maupun unggahan keluar.
                </div>
              </div>
              <span className="para-badge">Privasi Penuh</span>
            </div>
          </div>
        </section>

        <section id="unduh" className="section-wrap reveal-item" style={{ paddingTop: 12 }}>
          <div className="draft-box" style={{ padding: '32px 28px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 18 }}>
              <div>
                <h2 style={{ fontSize: 'clamp(1.7rem, 3vw, 2.4rem)', marginBottom: 8 }}>
                  Mulai Gunakan Atsify v1.0
                </h2>
                <p style={{ color: 'var(--text-secondary)', maxWidth: 620, marginBottom: 0 }}>
                  Unduh installer desktop Windows atau buka langsung aplikasi melalui browser Anda.
                </p>
              </div>
              <img src="/brand/atsify-horizontal-color.svg" alt="Atsify" style={{ height: 40 }} />
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 26 }}>
              <a className="para-btn" href={WINDOWS_EXE_URL} target="_blank" rel="noreferrer">
                Unduh untuk Windows (.exe)
              </a>
              <a className="para-btn para-btn--secondary" href="http://localhost:5173" target="_blank" rel="noreferrer">
                Buka Aplikasi Web
              </a>
              <a className="para-btn para-btn--secondary" href={RELEASE_URL} target="_blank" rel="noreferrer">
                Catatan Rilis v1.0
              </a>
            </div>
          </div>
        </section>

        <footer className="landing-footer">
          <div style={{ maxWidth: 'min(1440px, 92vw)', margin: '0 auto', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <img src="/brand/atsify-symbol-color.svg" alt="Atsify" style={{ height: 26 }} />
              <span style={{ fontWeight: 700 }}>Atsify</span>
              <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>v1.0</span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, fontSize: 13 }}>
              <a href="/privacy.html" style={{ color: 'var(--accent-primary)', fontWeight: 700, textDecoration: 'none' }}>
                Kebijakan Privasi
              </a>
              <a href={RELEASE_URL} target="_blank" rel="noreferrer" style={{ color: 'var(--text-primary)', fontWeight: 700, textDecoration: 'none' }}>
                Rilis v1.0
              </a>
              <a href="#top" style={{ color: 'var(--text-primary)', fontWeight: 700, textDecoration: 'none' }}>
                Kembali ke Atas ↑
              </a>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}

export default App;
