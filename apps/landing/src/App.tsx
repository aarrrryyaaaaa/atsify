import { useEffect, useState } from 'react';
import { ScrollWorldHero } from './components/ScrollWorldHero';
import { InteractiveShowcase } from './components/InteractiveShowcase';
import { DownloadShowcase } from './components/DownloadShowcase';
import { SupportSection } from './components/SupportSection';

const RELEASE_URL = 'https://github.com/aarrrryyaaaaa/atsify/releases/tag/v1.2.0';

export function App() {
  const [scrollPct, setScrollPct] = useState(0);

  useEffect(() => {
    const items = Array.from(document.querySelectorAll('.reveal-item'));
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

    function onScroll() {
      const docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      setScrollPct(Math.min(100, Math.round((window.scrollY / docH) * 100)));
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    return () => {
      io.disconnect();
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  return (
    <div>
      <div
        className="landing-scroll-progress"
        style={{ width: `${scrollPct}%` }}
        aria-hidden="true"
      />

      <ScrollWorldHero />

      <div className="landing-body">
        <InteractiveShowcase />

        <section id="video-demo" className="section-wrap reveal-item" style={{ paddingTop: 12 }}>
          <div style={{ maxWidth: 680, marginBottom: 20 }}>
            <h2 style={{ fontSize: 'clamp(1.6rem, 2.8vw, 2.3rem)', marginBottom: 8 }}>
              Lihat Alur Kerja Atsify
            </h2>
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 15 }}>
              Dari membuka dokumen kontrak, membersihkan latar tanda tangan secara otomatis, hingga mengunduh berkas siap kirim.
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
            Dirancang untuk Ketelitian dan Privasi
          </h2>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="para-strip reveal-item">
              <div>
                <strong>Kelola Antrean Banyak Dokumen Sekaligus</strong>
                <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                  Pisahkan otomatis dokumen berstatus Menunggu dan Selesai, serta buka kembali riwayat dokumen dan hasil konversi kapan pun di perangkat Anda.
                </div>
              </div>
              <span className="para-badge">Antrean &amp; Riwayat</span>
            </div>

            <div className="para-strip para-strip--tint reveal-item">
              <div>
                <strong>Kirim Langsung Lewat Pesan dengan Template Judul</strong>
                <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                  Akses cepat WhatsApp, Email, Telegram, dan aplikasi berbagi lainnya lengkap dengan teks pengantar yang mencantumkan nama dokumen.
                </div>
              </div>
              <span className="para-badge">Kirim Cepat</span>
            </div>

            <div className="para-strip reveal-item">
              <div>
                <strong>Konversi Bolak-Balik Termasuk Jupyter Notebook (.ipynb)</strong>
                <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                  Format berkas terdeteksi otomatis saat diimpor dan dapat diubah melalui pilihan dropdown ke HTML, PDF, atau kembali ke berkas notebook.
                </div>
              </div>
              <span className="para-badge">Multi-Format</span>
            </div>

            <div className="para-strip para-strip--tint reveal-item">
              <div>
                <strong>Studio Alat PDF: Gabung, Pisah Halaman, Putar Scan &amp; Kompres Ukuran</strong>
                <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                  Satukan banyak dokumen lampiran, ekstrak rentang halaman pilihan, perbaiki orientasi hasil scan miring, dan kecilkan ukuran MB PDF untuk syarat unggah portal secara instan.
                </div>
              </div>
              <span className="para-badge">Alat PDF</span>
            </div>
          </div>
        </section>

        <DownloadShowcase />

        <SupportSection />

        <footer className="landing-footer">
          <div style={{ maxWidth: 'min(1440px, 92vw)', margin: '0 auto', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <img src="/brand/atsify-symbol-color.svg" alt="Atsify" style={{ height: 26 }} />
              <span style={{ fontWeight: 700 }}>Atsify</span>
              <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>v1.2 · Apache-2.0</span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, fontSize: 13 }}>
              <a href="/privacy.html" style={{ color: 'var(--accent-primary)', fontWeight: 700, textDecoration: 'none' }}>
                Kebijakan Privasi
              </a>
              <a href="/license.txt" target="_blank" rel="noreferrer" style={{ color: 'var(--text-primary)', fontWeight: 700, textDecoration: 'none' }}>
                Lisensi Apache-2.0
              </a>
              <a href="#dukungan" style={{ color: 'var(--text-primary)', fontWeight: 700, textDecoration: 'none' }}>
                Bantuan &amp; Kontak
              </a>
              <a href={RELEASE_URL} target="_blank" rel="noreferrer" style={{ color: 'var(--text-primary)', fontWeight: 700, textDecoration: 'none' }}>
                Rilis v1.2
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
