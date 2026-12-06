import { useState } from 'react';

const SUPPORT_FAQS = [
  {
    q: 'Apakah saya bisa membuka beberapa dokumen sekaligus untuk ditandatangani?',
    a: 'Bisa. Semua dokumen yang diimpor masuk ke grup Menunggu dan otomatis berpindah ke grup Selesai setelah ditandatangani, sehingga mudah dilacak.',
  },
  {
    q: 'Apakah riwayat dokumen dan tanda tangan tersimpan permanen di perangkat?',
    a: 'Ya. Riwayat dokumen yang dibuka, ditandatangani, dan dikonversi tersimpan di perangkat Anda dan tidak hilang saat aplikasi ditutup, kecuali Anda menghapus data atau mencopot aplikasi.',
  },
  {
    q: 'Bagaimana mengirim dokumen selesai lewat WhatsApp, Email, atau Telegram?',
    a: 'Gunakan tombol Bagikan pada dokumen Selesai, hasil Konversi, atau tab Riwayat. Aplikasi akan membuka WhatsApp, Email, Telegram, atau aplikasi pesan lain lengkap dengan template pesan berisi judul dokumen.',
  },
];

export function SupportSection() {
  const [openIdx, setOpenIdx] = useState(0);
  const [zoomQris, setZoomQris] = useState(false);

  return (
    <section id="dukungan" className="section-wrap reveal-item" style={{ paddingTop: 12 }}>
      <div style={{ maxWidth: 680, marginBottom: 24 }}>
        <h2 style={{ fontSize: 'clamp(1.7rem, 3vw, 2.4rem)', marginBottom: 8 }}>
          Bantuan &amp; Dukungan Pengguna
        </h2>
        <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 15 }}>
          Temukan jawaban cepat, hubungi bantuan melalui WhatsApp, atau dukung pengembangan berkelanjutan melalui QRIS.
        </p>
      </div>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div className="draft-box" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h3>Pertanyaan Umum &amp; Bantuan Cepat</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {SUPPORT_FAQS.map((item, idx) => {
              const open = openIdx === idx;
              return (
                <div key={item.q} style={{ border: '1.5px solid var(--border-hairline)', background: 'var(--bg-canvas)' }}>
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenIdx(open ? -1 : idx)}
                    style={{
                      width: '100%',
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--text-primary)',
                      padding: '12px 14px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 12,
                      textAlign: 'left',
                      fontFamily: 'var(--font-display)',
                      fontWeight: 700,
                      fontSize: 14,
                      cursor: 'pointer',
                    }}
                  >
                    <span>{item.q}</span>
                    <span style={{ color: 'var(--accent-primary)', fontSize: 18 }}>{open ? '−' : '+'}</span>
                  </button>
                  {open && (
                    <div style={{ padding: '0 14px 12px', fontSize: 13.5, lineHeight: 1.55, color: 'var(--text-secondary)' }}>
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="para-strip para-strip--tint" style={{ marginTop: 4 }}>
            <div>
              <strong style={{ display: 'block', fontSize: 14 }}>Kontak Bantuan WhatsApp</strong>
              <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                Tanyakan kendala instalasi Windows atau penggunaan fitur.
              </span>
            </div>
            <a
              className="para-btn para-btn--sm"
              href={`https://wa.me/?text=${encodeURIComponent('Halo Tim Atsify, saya membutuhkan bantuan terkait aplikasi Atsify.')}`}
              target="_blank"
              rel="noreferrer"
            >
              Chat WhatsApp
            </a>
          </div>
        </div>

        <div className="draft-box" style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <h3 style={{ marginBottom: 6 }}>Dukung Pengembangan (QRIS)</h3>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)' }}>
              Apresiasi sukarela untuk pemeliharaan dan pembaruan fitur Atsify selanjutnya.
            </p>
          </div>

          <div style={{ background: 'var(--bg-canvas)', border: '1.5px solid var(--border-strong)', padding: 14 }}>
            <img
              src="/support/qris-support.jpg"
              alt="QRIS Dukungan ATS CORP"
              style={{ width: '100%', maxWidth: 300, height: 'auto', display: 'block', margin: '0 auto' }}
            />
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
            <button type="button" className="para-btn para-btn--secondary para-btn--sm" onClick={() => setZoomQris(true)}>
              Perbesar QRIS
            </button>
            <a className="para-btn para-btn--sm" href="/support/qris-support.jpg" download="Atsify-Dukungan-QRIS.jpg">
              Simpan Gambar QRIS
            </a>
          </div>
        </div>
      </div>

      {zoomQris && (
        <div
          onClick={() => setZoomQris(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau QRIS Dukungan"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 120,
            background: 'rgba(61, 33, 23, 0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#FFFFFF',
              border: '2px solid #D98A5F',
              padding: 18,
              width: 'min(460px, 100%)',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>QRIS Dukungan</strong>
              <button type="button" className="para-btn para-btn--secondary para-btn--sm" onClick={() => setZoomQris(false)}>
                Tutup
              </button>
            </div>
            <img
              src="/support/qris-support.jpg"
              alt="QRIS Dukungan ATS CORP"
              style={{ width: '100%', maxHeight: '72dvh', objectFit: 'contain' }}
            />
          </div>
        </div>
      )}
    </section>
  );
}
