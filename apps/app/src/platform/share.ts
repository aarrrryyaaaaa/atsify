import { isTauri } from './save';

export interface ShareMessageInput {
  docTitle: string;
  kind: 'signed' | 'converted';
  sha256?: string;
  srcFormat?: string;
  targetFormat?: string;
}

export function buildShareMessage(input: ShareMessageInput): {
  subject: string;
  message: string;
} {
  const cleanTitle = input.docTitle.trim() || 'Dokumen';
  if (input.kind === 'signed') {
    const verifyLine = input.sha256 ? `\nKode verifikasi SHA-256: ${input.sha256.slice(0, 16)}` : '';
    return {
      subject: `Dokumen Tertandatangani: ${cleanTitle}`,
      message: `Halo,\n\nBerikut saya kirimkan dokumen "${cleanTitle}" yang telah selesai ditandatangani melalui Atsify.${verifyLine}\n\nTerima kasih.`,
    };
  }

  const fmtPair =
    input.srcFormat && input.targetFormat
      ? ` (${input.srcFormat.toUpperCase()} ke ${input.targetFormat.toUpperCase()})`
      : '';
  return {
    subject: `Berkas Hasil Konversi: ${cleanTitle}`,
    message: `Halo,\n\nBerikut saya kirimkan berkas "${cleanTitle}"${fmtPair} yang telah diproses melalui Atsify.\n\nTerima kasih.`,
  };
}

export function normalizeWhatsAppNumber(raw?: string): string {
  const digits = (raw ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) {
    return `62${digits.slice(1)}`;
  }
  return digits;
}

export async function openExternalUrl(url: string): Promise<void> {
  if (isTauri()) {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('open_external_url', { url });
    return;
  }
  if (url.startsWith('mailto:')) {
    window.location.href = url;
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export async function shareViaWhatsApp(message: string, phone?: string): Promise<void> {
  const num = normalizeWhatsAppNumber(phone);
  const base = num ? `https://wa.me/${num}` : 'https://wa.me/';
  await openExternalUrl(`${base}?text=${encodeURIComponent(message)}`);
}

export async function shareViaEmail(subject: string, message: string): Promise<void> {
  await openExternalUrl(
    `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`,
  );
}

export async function shareViaTelegram(message: string): Promise<void> {
  await openExternalUrl(`https://t.me/share/url?url=%20&text=${encodeURIComponent(message)}`);
}

export async function copyShareText(message: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(message);
    return true;
  } catch {
    return false;
  }
}

export async function shareViaSystemApps(opts: {
  title: string;
  text: string;
  fileName?: string;
  bytes?: Uint8Array;
  mime?: string;
}): Promise<'shared' | 'copied' | 'cancelled'> {
  try {
    if (typeof navigator !== 'undefined' && navigator.share) {
      if (opts.fileName && opts.bytes && opts.mime && typeof File !== 'undefined') {
        const copy = new Uint8Array(opts.bytes.byteLength);
        copy.set(opts.bytes);
        const file = new File([copy], opts.fileName, { type: opts.mime });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({
            title: opts.title,
            text: opts.text,
            files: [file],
          });
          return 'shared';
        }
      }
      await navigator.share({
        title: opts.title,
        text: opts.text,
      });
      return 'shared';
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return 'cancelled';
    }
  }

  await copyShareText(opts.text);
  return 'copied';
}
