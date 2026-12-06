import { useEffect, useRef, useState } from 'react';
import { interpolate } from 'flubber';

const PATH_NIB =
  'M 128 22 L 35 110 L 59 152 L 37 234 L 84.7 234 L 96 192 L 160 192 L 171.3 234 L 219 234 L 197 152 L 221 110 Z';
const PATH_ARROW_DOWN =
  'M 102 32 L 154 32 L 154 128 L 214 128 L 128 224 L 42 128 L 102 128 Z';
const PATH_CHECK_SHIELD =
  'M 46 132 L 80 100 L 114 134 L 182 60 L 214 92 L 114 202 Z';

const morphNibToArrow = interpolate(PATH_NIB, PATH_ARROW_DOWN, { maxSegmentLength: 3 });
const morphArrowToCheck = interpolate(PATH_ARROW_DOWN, PATH_CHECK_SHIELD, { maxSegmentLength: 3 });

const WINDOWS_EXE_URL =
  'https://github.com/aarrrryyaaaaa/atsify/releases/download/v1.2.0/Atsify_1.2.0_x64-setup.exe';
const WINDOWS_MSI_URL =
  'https://github.com/aarrrryyaaaaa/atsify/releases/download/v1.2.0/Atsify_1.2.0_x64_en-US.msi';
const RELEASE_URL = 'https://github.com/aarrrryyaaaaa/atsify/releases/tag/v1.2.0';
const WEB_APP_URL = import.meta.env.DEV ? 'http://localhost:5173' : '/app/';

type PlatformTab = 'windows' | 'web' | 'android';
type DownloadState = 'idle' | 'preparing' | 'started';

function easeOutExpo(t: number): number {
  return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

export function DownloadShowcase() {
  const [platform, setPlatform] = useState<PlatformTab>('windows');
  const [dlState, setDlState] = useState<DownloadState>('idle');
  const [dlProgress, setDlProgress] = useState(0);
  const [morphPath, setMorphPath] = useState(PATH_NIB);
  const frameRef = useRef<number>(0);

  useEffect(() => {
    return () => window.cancelAnimationFrame(frameRef.current);
  }, []);

  function startAnimatedWindowsDownload() {
    if (dlState === 'preparing') return;
    setDlState('preparing');
    setDlProgress(4);

    const start = performance.now();
    const PREP_MS = 1050;

    const tick = (now: number) => {
      const elapsed = now - start;
      const linear = Math.min(1, elapsed / PREP_MS);
      const eased = easeOutExpo(linear);
      setDlProgress(Math.max(5, Math.round(eased * 100)));

      if (linear < 0.48) {
        setMorphPath(morphNibToArrow(linear / 0.48));
      } else {
        setMorphPath(morphArrowToCheck((linear - 0.48) / 0.52));
      }

      if (linear < 1) {
        frameRef.current = window.requestAnimationFrame(tick);
      } else {
        setDlState('started');
        setMorphPath(PATH_CHECK_SHIELD);
        const link = document.createElement('a');
        link.href = WINDOWS_EXE_URL;
        link.download = 'Atsify_1.2.0_x64-setup.exe';
        document.body.appendChild(link);
        link.click();
        link.remove();
      }
    };

    frameRef.current = window.requestAnimationFrame(tick);
  }

  return (
    <section id="unduh" className="section-wrap reveal-item" style={{ paddingTop: 12 }}>
      <div className="draft-box download-showcase">
        <div className="download-showcase__left">
          <div>
            <h2 style={{ fontSize: 'clamp(1.75rem, 3vw, 2.45rem)', marginBottom: 8 }}>
              Unduh &amp; Pasang Atsify v1.2
            </h2>
            <p style={{ color: 'var(--text-secondary)', marginTop: 0, marginBottom: 18, lineHeight: 1.6 }}>
              Tersedia untuk aplikasi desktop Windows, peramban Web yang dapat dipasang langsung, serta perangkat Android.
            </p>
          </div>

          {/* Platform switcher */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 20 }}>
            <button
              type="button"
              className={`para-tab ${platform === 'windows' ? 'para-tab--active' : ''}`}
              onClick={() => setPlatform('windows')}
            >
              Windows Desktop
            </button>
            <button
              type="button"
              className={`para-tab ${platform === 'web' ? 'para-tab--active' : ''}`}
              onClick={() => setPlatform('web')}
            >
              Aplikasi Web
            </button>
            <button
              type="button"
              className={`para-tab ${platform === 'android' ? 'para-tab--active' : ''}`}
              onClick={() => setPlatform('android')}
            >
              Android
            </button>
          </div>

          {platform === 'windows' && (
            <div className="download-panel-anim" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Morphing Download Action Module */}
              <div className="download-cta-box">
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                  <div className="download-morph-badge" aria-hidden="true">
                    <svg width="34" height="34" viewBox="0 0 256 256" fill="none">
                      <path d={morphPath} fill="#D94F2A" />
                    </svg>
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 16 }}>
                      {dlState === 'idle' && 'Atsify untuk Windows (64-bit)'}
                      {dlState === 'preparing' && 'Menyiapkan pengunduhan...'}
                      {dlState === 'started' && 'Unduhan Dimulai — Atsify_1.2.0_x64-setup.exe'}
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                      Installer lengkap siap dipasang dengan pintasan Desktop &amp; Start Menu
                    </div>
                  </div>
                </div>

                {dlState !== 'idle' && (
                  <div className="landing-progress" style={{ marginTop: 12 }}>
                    <div className="landing-progress__fill" style={{ width: `${dlProgress}%` }} />
                  </div>
                )}

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 14 }}>
                  <button
                    type="button"
                    className="para-btn"
                    onClick={startAnimatedWindowsDownload}
                    disabled={dlState === 'preparing'}
                  >
                    {dlState === 'idle' && 'Unduh Installer (.exe)'}
                    {dlState === 'preparing' && `Menyiapkan ${dlProgress}%`}
                    {dlState === 'started' && 'Unduh Ulang (.exe)'}
                  </button>
                  <a className="para-btn para-btn--secondary" href={WINDOWS_MSI_URL} target="_blank" rel="noreferrer">
                    Paket MSI (.msi)
                  </a>
                  <a className="para-btn para-btn--secondary" href={RELEASE_URL} target="_blank" rel="noreferrer">
                    Halaman Rilis
                  </a>
                </div>
              </div>

              {/* 3-step install sequence revealed cleanly after or during download */}
              <div className={`install-steps ${dlState === 'started' ? 'install-steps--active' : ''}`}>
                <div className="install-step">
                  <span className="install-step__num">1</span>
                  <span>Buka <strong>Atsify_1.2.0_x64-setup.exe</strong></span>
                </div>
                <div className="install-step">
                  <span className="install-step__num">2</span>
                  <span>Klik Pasang hingga selesai</span>
                </div>
                <div className="install-step">
                  <span className="install-step__num">3</span>
                  <span>Jalankan Atsify dari Desktop</span>
                </div>
              </div>
            </div>
          )}

          {platform === 'web' && (
            <div className="download-panel-anim download-cta-box">
              <strong style={{ fontSize: 16, display: 'block', marginBottom: 6 }}>
                Gunakan Langsung dari Browser
              </strong>
              <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginTop: 0, marginBottom: 14 }}>
                Buka aplikasi web untuk menandatangani beberapa berkas sekaligus, menyimpan brankas tanda tangan, melihat riwayat perangkat, serta konversi .ipynb.
              </p>
              <a className="para-btn" href={WEB_APP_URL} target="_blank" rel="noreferrer">
                Buka Aplikasi Web
              </a>
            </div>
          )}

          {platform === 'android' && (
            <div className="download-panel-anim download-cta-box">
              <strong style={{ fontSize: 16, display: 'block', marginBottom: 6 }}>
                Desain Responsif Seluler &amp; Layar Sentuh
              </strong>
              <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginTop: 0, marginBottom: 14 }}>
                Tampilan seluler menyesuaikan layar di bawah maupun di atas 6 inci dengan ruang aman poni kamera serta pengiriman cepat ke WhatsApp &amp; Telegram.
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                <a className="para-btn" href={WEB_APP_URL} target="_blank" rel="noreferrer">
                  Buka Versi Seluler
                </a>
                <a className="para-btn para-btn--secondary" href={RELEASE_URL} target="_blank" rel="noreferrer">
                  Lihat Rilis GitHub
                </a>
              </div>
            </div>
          )}
        </div>

        {/* Right: Clean Architectural Product Frame Preview */}
        <div className="download-showcase__preview">
          <div className="device-frame" key={platform}>
            <div className="device-frame__bar">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <img src="/brand/atsify-symbol-color.svg" alt="" style={{ height: 18 }} />
                <strong style={{ fontSize: 13 }}>
                  {platform === 'windows' ? 'Atsify Desktop v1.2' : platform === 'web' ? 'Atsify Web' : 'Atsify Mobile'}
                </strong>
              </div>
              <span className="para-badge">{platform === 'windows' ? 'Menunggu / Selesai' : platform === 'web' ? 'Konversi IPYNB' : 'Kirim Cepat'}</span>
            </div>

            <div className="device-frame__body">
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                <span className="para-badge">Kontrak-2026.pdf · Selesai</span>
                <span className="para-badge" style={{ background: 'var(--bg-tint)', color: 'var(--text-primary)' }}>
                  Notebook.ipynb · Menunggu
                </span>
              </div>

              <div className="device-frame__sheet">
                <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 6 }}>
                  PERJANJIAN KERJASAMA DIGITAL
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                  Dokumen ini siap diperiksa setiap halaman, dibubuhi tanda tangan dari brankas pribadi, lalu dikirim melalui WhatsApp, Email, atau Telegram.
                </div>
                <div style={{ marginTop: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                  <div>
                    <svg width="110" height="36" viewBox="0 0 220 75" fill="none" aria-hidden="true">
                      <path
                        d="M 12 54 C 28 24, 48 12, 62 16 C 72 18, 56 46, 48 54 C 66 34, 88 26, 98 34 C 106 42, 86 58, 100 58 C 118 58, 136 34, 154 34 C 168 34, 162 56, 182 48"
                        stroke="#3D2117"
                        strokeWidth="4.5"
                        strokeLinecap="round"
                      />
                    </svg>
                    <div style={{ borderTop: '1px solid var(--umber)', fontSize: 10.5, paddingTop: 3 }}>
                      Tertandatangani
                    </div>
                  </div>
                  <span className="para-badge" style={{ background: '#D94F2A', color: '#FFFDF9' }}>
                    {dlState === 'started' ? 'Siap Dipasang' : 'Selesai TTD'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
