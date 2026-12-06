import { useEffect, useState } from 'react';
import {
  buildShareMessage,
  copyShareText,
  shareViaEmail,
  shareViaSystemApps,
  shareViaTelegram,
  shareViaWhatsApp,
} from '../platform/share';

interface ShareDocActionsProps {
  docTitle: string;
  kind: 'signed' | 'converted';
  sha256?: string;
  srcFormat?: string;
  targetFormat?: string;
  fileBytes?: Uint8Array;
  fileMime?: string;
  compact?: boolean;
}

export function ShareDocActions({
  docTitle,
  kind,
  sha256,
  srcFormat,
  targetFormat,
  fileBytes,
  fileMime,
  compact = false,
}: ShareDocActionsProps) {
  const initial = buildShareMessage({ docTitle, kind, sha256, srcFormat, targetFormat });
  const [message, setMessage] = useState(initial.message);
  const [subject, setSubject] = useState(initial.subject);
  const [waPhone, setWaPhone] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const next = buildShareMessage({ docTitle, kind, sha256, srcFormat, targetFormat });
    setMessage(next.message);
    setSubject(next.subject);
    setNotice(null);
  }, [docTitle, kind, sha256, srcFormat, targetFormat]);

  async function handleWhatsApp() {
    await shareViaWhatsApp(message, waPhone);
    setNotice('Membuka WhatsApp dengan template pesan dokumen.');
  }

  async function handleEmail() {
    await shareViaEmail(subject, message);
    setNotice('Membuka aplikasi email dengan isi pesan terisi.');
  }

  async function handleTelegram() {
    await shareViaTelegram(message);
    setNotice('Membuka Telegram dengan template pesan dokumen.');
  }

  async function handleOtherApps() {
    const outcome = await shareViaSystemApps({
      title: subject,
      text: message,
      fileName: docTitle,
      bytes: fileBytes,
      mime: fileMime,
    });
    if (outcome === 'shared') {
      setNotice('Berkas dan pesan dibagikan ke aplikasi pilihan.');
    } else if (outcome === 'copied') {
      setNotice('Menu berbagi tidak tersedia di peramban ini; pesan disalin ke papan klip.');
    }
  }

  async function handleCopy() {
    const ok = await copyShareText(message);
    setNotice(ok ? 'Template pesan berhasil disalin.' : 'Gagal menyalin pesan otomatis.');
  }

  return (
    <div className={`share-panel ${compact ? 'share-panel--compact' : ''}`}>
      <div className="share-panel__head">
        <div>
          <strong style={{ fontSize: 13.5, display: 'block' }}>Kirim Dokumen ke Aplikasi Pesan</strong>
          <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Pesan otomatis menyertakan judul dokumen <strong>{docTitle}</strong>. Pastikan berkas sudah tersimpan di perangkat untuk dilampirkan.
          </span>
        </div>
      </div>

      <div className="share-panel__fields">
        <textarea
          className="share-panel__textarea"
          rows={compact ? 2 : 3}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          aria-label="Template pesan pengiriman dokumen"
        />
        <div className="para-input" style={{ width: '100%' }}>
          <input
            value={waPhone}
            onChange={(e) => setWaPhone(e.target.value)}
            placeholder="Nomor WhatsApp tujuan (opsional, 0812...)"
            aria-label="Nomor WhatsApp tujuan"
          />
        </div>
      </div>

      <div className="share-panel__actions">
        <button type="button" className="para-btn para-btn--sm" onClick={() => void handleWhatsApp()}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M21 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20l1.2-5.1A8.5 8.5 0 1 1 21 11.5Z" />
          </svg>
          WhatsApp
        </button>
        <button
          type="button"
          className="para-btn para-btn--secondary para-btn--sm"
          onClick={() => void handleEmail()}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <rect x="3" y="5" width="18" height="14" />
            <path d="m3 7 9 6 9-6" />
          </svg>
          Email
        </button>
        <button
          type="button"
          className="para-btn para-btn--secondary para-btn--sm"
          onClick={() => void handleTelegram()}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M22 3 2 11l7 3 3 7 10-18Z" />
            <path d="M9 14 22 3" />
          </svg>
          Telegram
        </button>
        <button
          type="button"
          className="para-btn para-btn--secondary para-btn--sm"
          onClick={() => void handleOtherApps()}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="18" cy="5" r="2.5" />
            <circle cx="6" cy="12" r="2.5" />
            <circle cx="18" cy="19" r="2.5" />
            <path d="m8.3 10.9 7.4-4.8M8.3 13.1l7.4 4.8" />
          </svg>
          Aplikasi Lain
        </button>
        <button
          type="button"
          className="para-btn para-btn--secondary para-btn--sm"
          onClick={() => void handleCopy()}
        >
          Salin Pesan
        </button>
      </div>

      {notice && (
        <div style={{ fontSize: 12, color: 'var(--accent-primary)', fontWeight: 600 }}>{notice}</div>
      )}
    </div>
  );
}
