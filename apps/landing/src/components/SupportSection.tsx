import { useRef, useState } from 'react';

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
    q: 'Lisensi apa yang digunakan oleh Atsify?',
    a: 'Atsify dirilis secara terbuka dan gratis di bawah Apache License 2.0, sehingga aman digunakan untuk kebutuhan pribadi, akademik, maupun bisnis.',
  },
];

const SUPPORT_CATEGORIES = [
  'Pertanyaan Penggunaan',
  'Laporan Kendala Teknis',
  'Saran & Pengembangan Fitur',
  'Kerjasama & Lisensi',
];

export function SupportSection() {
  const [openIdx, setOpenIdx] = useState(0);
  const [zoomQris, setZoomQris] = useState(false);

  const [category, setCategory] = useState(SUPPORT_CATEGORIES[0]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const mountedAtRef = useRef<number>(Date.now());

  async function handleSupportEmail(e: React.FormEvent) {
    e.preventDefault();
    if (message.trim().length < 5) {
      setFeedback('Tuliskan isi pesan terlebih dahulu (minimal 5 karakter).');
      return;
    }

    setSending(true);
    setFeedback(null);
    const isLocal =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
    const apiBase =
      (import.meta.env.VITE_SUPPORT_API_BASE as string | undefined) ||
      (isLocal ? 'https://atsify-pink.vercel.app' : '');
    const endpoint = `${apiBase.replace(/\/$/, '')}/api/support`;

    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Atsify-Intent': 'support-compose',
        },
        body: JSON.stringify({
          category,
          subject: subject.trim() || category,
          message: message.trim(),
          website: honeypot,
          elapsedMs: Math.max(950, Date.now() - mountedAtRef.current),
        }),
      });
      const data = (await resp.json()) as { ok?: boolean; mailtoUrl?: string; error?: string };
      if (!resp.ok || !data.ok) {
        setFeedback(data.error || 'Layanan email bantuan sedang sibuk. Coba lagi sesaat lagi.');
        return;
      }
      if (data.mailtoUrl) {
        window.location.href = data.mailtoUrl;
        setFeedback('Membuka aplikasi email Anda dengan pesan bantuan siap kirim.');
      }
    } catch {
      setFeedback('Layanan bantuan memerlukan koneksi ke server rilis untuk membuka email resmi.');
    } finally {
      setSending(false);
    }
  }

  return (
    <section id="dukungan" className="section-wrap reveal-item" style={{ paddingTop: 12 }}>
      <div style={{ maxWidth: 680, marginBottom: 24 }}>
        <h2 style={{ fontSize: 'clamp(1.7rem, 3vw, 2.4rem)', marginBottom: 8 }}>
          Bantuan &amp; Dukungan Pengguna
        </h2>
        <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 15 }}>
          Temukan jawaban cepat, kirim pesan email ke tim dukungan resmi, atau dukung pengembangan berkelanjutan melalui QRIS.
        </p>
      </div>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div className="draft-box" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h3>Pertanyaan Umum &amp; Kontak Email</h3>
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

          <form
            onSubmit={(e) => void handleSupportEmail(e)}
            style={{
              borderTop: '1.5px solid var(--border-hairline)',
              paddingTop: 14,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div>
              <strong style={{ display: 'block', fontSize: 14.5 }}>Kirim Email ke Tim Dukungan</strong>
              <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                Alamat penerima diamankan di sisi server untuk mencegah pencurian alamat dan spam otomatis.
              </span>
            </div>

            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
              style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, opacity: 0 }}
              aria-hidden="true"
            />

            <div className="landing-select">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                aria-label="Kategori bantuan"
              >
                {SUPPORT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subjek pesan"
              maxLength={120}
              aria-label="Subjek pesan bantuan"
              style={{
                width: '100%',
                border: '1.5px solid var(--border-strong)',
                background: 'var(--bg-surface)',
                color: 'var(--text-primary)',
                padding: '9px 14px',
                fontFamily: 'var(--font-sans)',
                fontSize: 13.5,
              }}
            />

            <textarea
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Tuliskan pertanyaan atau kendala Anda di sini..."
              maxLength={2000}
              aria-label="Pesan bantuan"
              style={{
                width: '100%',
                resize: 'vertical',
                border: '1.5px solid var(--border-strong)',
                background: 'var(--bg-surface)',
                color: 'var(--text-primary)',
                padding: '9px 14px',
                fontFamily: 'var(--font-sans)',
                fontSize: 13.5,
              }}
            />

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
              <button type="submit" className="para-btn para-btn--sm" disabled={sending}>
                {sending ? 'Menghubungkan...' : 'Kirim via Email'}
              </button>
              {feedback && (
                <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--accent-primary)' }}>
                  {feedback}
                </span>
              )}
            </div>
          </form>
        </div>

        <div className="draft-box" style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <h3 style={{ marginBottom: 6 }}>Dukung Pengembangan (QRIS)</h3>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)' }}>
              Apresiasi sukarela untuk pemeliharaan dan pengembangan fitur Atsify di bawah lisensi terbuka Apache-2.0.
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
