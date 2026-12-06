import { useRef, useState } from 'react';
import { saveFile } from '../platform/save';
import { openExternalUrl } from '../platform/share';

const FAQ_ITEMS = [
  {
    q: 'Bagaimana cara membuka dan mengelola beberapa dokumen sekaligus?',
    a: 'Pada tab Tanda Tangan, pilih atau seret beberapa berkas sekaligus. Dokumen yang baru dibuka masuk ke grup Menunggu; setelah Anda klik Simpan & Unduh, dokumen otomatis berpindah ke grup Selesai.',
  },
  {
    q: 'Apakah dokumen, tanda tangan, dan riwayat tetap aman jika aplikasi ditutup?',
    a: 'Ya. Koleksi tanda tangan, daftar dokumen Menunggu/Selesai, dan riwayat aktivitas disimpan di penyimpanan perangkat masing-masing dan tidak hilang ketika halaman dimuat ulang atau aplikasi ditutup, kecuali Anda menghapus riwayat atau mencopot aplikasi.',
  },
  {
    q: 'Bagaimana cara mengirim hasil tanda tangan lewat aplikasi pesan?',
    a: 'Pada dokumen berstatus Selesai, pratinjau hasil akhir, hasil Konversi, maupun tab Riwayat, klik Bagikan lalu pilih saluran pengiriman yang diinginkan. Judul dokumen otomatis masuk ke dalam template pesan.',
  },
  {
    q: 'Apakah mendukung konversi notebook .ipynb ke HTML atau PDF dan sebaliknya?',
    a: 'Ya. Saat mengimpor berkas .ipynb di tab Konversi, format notebook dideteksi otomatis dan dapat dipilih lewat menu dropdown tujuan ke HTML, PDF, Markdown, teks polos, JSON, maupun dikonversi balik dari HTML, PDF, Markdown, DOCX, atau TXT ke .ipynb.',
  },
];

const SUPPORT_CATEGORIES = [
  'Pertanyaan Penggunaan',
  'Laporan Kendala Teknis',
  'Saran & Pengembangan Fitur',
  'Kerjasama & Lisensi',
];

export function BantuanTab() {
  const [openFaq, setOpenFaq] = useState<number>(0);
  const [zoomQris, setZoomQris] = useState(false);

  const [category, setCategory] = useState(SUPPORT_CATEGORIES[0]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const mountedAtRef = useRef<number>(Date.now());

  const qrisSrc = `${import.meta.env.BASE_URL}support/qris-support.jpg`;

  async function handleSaveQris() {
    const res = await fetch(qrisSrc);
    const bytes = new Uint8Array(await res.arrayBuffer());
    await saveFile('Atsify-Dukungan-QRIS.jpg', bytes, 'image/jpeg');
  }

  async function handleSubmitSupportEmail(e: React.FormEvent) {
    e.preventDefault();
    if (message.trim().length < 5) {
      setFeedback('Mohon tuliskan isi pesan terlebih dahulu (minimal 5 karakter).');
      return;
    }

    setSending(true);
    setFeedback(null);
    const isLocalOrTauri =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1' ||
        window.location.hostname.endsWith('.localhost'));
    const apiBase =
      (import.meta.env.VITE_SUPPORT_API_BASE as string | undefined) ||
      (isLocalOrTauri ? 'https://atsify-pink.vercel.app' : '');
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
        setFeedback(data.error || 'Layanan email bantuan sedang sibuk. Silakan coba sesaat lagi.');
        return;
      }
      if (data.mailtoUrl) {
        await openExternalUrl(data.mailtoUrl);
        setFeedback('Aplikasi email Anda telah dibuka dengan pesan bantuan siap kirim.');
      }
    } catch {
      setFeedback('Pastikan koneksi internet aktif untuk menghubungkan formulir bantuan email.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="grid-2" style={{ alignItems: 'start' }}>
        {/* Left: Panduan & Formulir Email Bantuan Terlindungi */}
        <div className="section-panel" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <h2 style={{ marginBottom: 4 }}>Bantuan &amp; Dukungan</h2>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)' }}>
              Panduan cepat alur kerja Atsify serta formulir pesan email resmi ke tim dukungan.
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="faq-item">
                  <button
                    type="button"
                    className="faq-item__trigger"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                  >
                    <span>{item.q}</span>
                    <span className="faq-item__sign">{isOpen ? '−' : '+'}</span>
                  </button>
                  {isOpen && <div className="faq-item__body">{item.a}</div>}
                </div>
              );
            })}
          </div>

          <form
            onSubmit={(e) => void handleSubmitSupportEmail(e)}
            style={{
              borderTop: '1.5px solid var(--border-hairline)',
              paddingTop: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div>
              <h3 style={{ fontSize: 15, marginBottom: 4 }}>Hubungi Dukungan via Email</h3>
              <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                Alamat penerima dilindungi di sisi server untuk mencegah spam dan penyalahgunaan otomatis.
              </span>
            </div>

            {/* Hidden anti-bot honeypot */}
            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
              style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, opacity: 0 }}
              aria-hidden="true"
            />

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8 }}>
              <div className="para-select" style={{ width: '100%' }}>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  style={{ width: '100%', minWidth: 0 }}
                  aria-label="Kategori bantuan"
                >
                  {SUPPORT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="para-input" style={{ width: '100%' }}>
                <input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Subjek pesan"
                  maxLength={120}
                  aria-label="Subjek pesan bantuan"
                />
              </div>
            </div>

            <textarea
              className="share-panel__textarea"
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Tuliskan pertanyaan atau detail kendala yang Anda alami..."
              maxLength={2000}
              aria-label="Isi pesan bantuan"
            />

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <button type="button" style={{ display: 'none' }} aria-hidden="true" />
              <button type="submit" className="para-btn para-btn--sm" disabled={sending}>
                {sending ? 'Menghubungkan...' : 'Kirim Pesan via Email'}
              </button>
              {feedback && (
                <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent-primary)' }}>
                  {feedback}
                </span>
              )}
            </div>
          </form>
        </div>

        {/* Right: QRIS Dukungan Sukarela */}
        <div className="section-panel qris-card">
          <div>
            <h2 style={{ marginBottom: 4 }}>Dukung Pengembangan Atsify</h2>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)' }}>
              Seluruh fitur utama dapat digunakan bebas biaya di bawah lisensi sumber terbuka Apache-2.0. Anda dapat memberikan apresiasi sukarela melalui QRIS berikut.
            </p>
          </div>

          <div className="qris-card__frame">
            <img
              src={qrisSrc}
              alt="QRIS Dukungan ATS CORP"
              style={{ width: '100%', maxWidth: 320, height: 'auto', display: 'block', margin: '0 auto' }}
            />
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
            <button
              type="button"
              className="para-btn para-btn--secondary para-btn--sm"
              onClick={() => setZoomQris(true)}
            >
              Perbesar QRIS
            </button>
            <button
              type="button"
              className="para-btn para-btn--warm para-btn--sm"
              onClick={() => void handleSaveQris()}
            >
              Simpan Gambar QRIS
            </button>
          </div>
        </div>
      </div>

      {zoomQris && (
        <div
          className="preview-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau QRIS Dukungan"
          onClick={() => setZoomQris(false)}
        >
          <div
            className="preview-modal"
            style={{ width: 'min(480px, 100%)', alignItems: 'center' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: 16 }}>QRIS Dukungan</h3>
              <button
                type="button"
                className="para-btn para-btn--secondary para-btn--sm"
                onClick={() => setZoomQris(false)}
              >
                Tutup
              </button>
            </div>
            <img
              src={qrisSrc}
              alt="QRIS Dukungan ATS CORP"
              style={{ width: '100%', maxHeight: '72dvh', objectFit: 'contain', border: '1px solid var(--border-hairline)' }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
