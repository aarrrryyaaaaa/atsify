import { useState } from 'react';
import { saveFile } from '../platform/save';
import { shareViaWhatsApp } from '../platform/share';

const FAQ_ITEMS = [
  {
    q: 'Bagaimana cara membuka dan mengelola beberapa dokumen sekaligus?',
    a: 'Pada tab Tanda Tangan, pilih atau seret beberapa berkas sekaligus. Dokumen yang baru dibuka masuk ke grup Menunggu; setelah Anda klik Simpan & Unduh atau Selesaikan TTD, dokumen otomatis berpindah ke grup Selesai.',
  },
  {
    q: 'Apakah dokumen, tanda tangan, dan riwayat tetap aman jika aplikasi ditutup?',
    a: 'Ya. Koleksi tanda tangan, daftar dokumen Menunggu/Selesai, dan riwayat aktivitas disimpan di penyimpanan perangkat masing-masing dan tidak hilang ketika halaman dimuat ulang atau aplikasi ditutup, kecuali Anda menghapus riwayat atau mencopot aplikasi.',
  },
  {
    q: 'Bagaimana cara mengirim hasil tanda tangan lewat WhatsApp, Email, atau Telegram?',
    a: 'Pada dokumen berstatus Selesai, pratinjau hasil akhir, hasil Konversi, maupun tab Riwayat, klik Bagikan lalu pilih WhatsApp, Email, Telegram, atau Aplikasi Lain. Judul dokumen otomatis masuk ke dalam template pesan.',
  },
  {
    q: 'Apakah mendukung konversi notebook .ipynb ke HTML atau PDF dan sebaliknya?',
    a: 'Ya. Saat mengimpor berkas .ipynb di tab Konversi, format notebook dideteksi otomatis dan dapat dipilih lewat menu dropdown tujuan ke HTML, PDF, Markdown, teks polos, JSON, maupun dikonversi balik dari HTML, PDF, Markdown, DOCX, atau TXT ke .ipynb.',
  },
];

export function BantuanTab() {
  const [openFaq, setOpenFaq] = useState<number>(0);
  const [zoomQris, setZoomQris] = useState(false);

  async function handleSaveQris() {
    const res = await fetch('/support/qris-support.jpg');
    const bytes = new Uint8Array(await res.arrayBuffer());
    await saveFile('Atsify-Dukungan-QRIS.jpg', bytes, 'image/jpeg');
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="grid-2" style={{ alignItems: 'start' }}>
        {/* Left: Panduan & Bantuan Langsung */}
        <div className="section-panel" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <h2 style={{ marginBottom: 4 }}>Bantuan &amp; Dukungan</h2>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)' }}>
              Panduan cepat alur kerja Atsify serta jalur bantuan langsung bila Anda menemui kendala.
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

          <div
            className="para-strip para-strip--tint"
            style={{ marginTop: 4 }}
          >
            <div>
              <strong style={{ display: 'block', fontSize: 14 }}>Butuh Bantuan Lebih Lanjut?</strong>
              <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                Kirim pesan langsung melalui WhatsApp untuk pertanyaan penggunaan atau laporan kendala.
              </span>
            </div>
            <button
              type="button"
              className="para-btn para-btn--sm"
              onClick={() =>
                void shareViaWhatsApp(
                  'Halo Tim Atsify, saya ingin berkonsultasi mengenai penggunaan aplikasi Atsify.',
                )
              }
            >
              Chat WhatsApp Bantuan
            </button>
          </div>
        </div>

        {/* Right: QRIS Dukungan Sukarela */}
        <div className="section-panel qris-card">
          <div>
            <h2 style={{ marginBottom: 4 }}>Dukung Pengembangan Atsify</h2>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)' }}>
              Seluruh fitur utama dapat digunakan bebas biaya. Jika Atsify membantu pekerjaan Anda, Anda dapat memberi dukungan sukarela melalui QRIS di bawah ini.
            </p>
          </div>

          <div className="qris-card__frame">
            <img
              src="/support/qris-support.jpg"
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
              src="/support/qris-support.jpg"
              alt="QRIS Dukungan ATS CORP"
              style={{ width: '100%', maxHeight: '72dvh', objectFit: 'contain', border: '1px solid var(--border-hairline)' }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
