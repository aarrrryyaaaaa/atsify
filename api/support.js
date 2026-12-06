// Vercel Serverless Support Endpoint — keeps SUPPORT_EMAIL strictly inside
// server-side Environment Variables (never exposed in GitHub, HTML, or client JS bundles).

const RATE_WINDOW_MS = 10 * 60 * 1000;
const MAX_REQ_PER_WINDOW = 5;
const ipHits = new Map();

function setCorsHeaders(req, res) {
  const origin = req.headers.origin || '';
  const allowed =
    !origin ||
    origin.endsWith('.pages.dev') ||
    origin.endsWith('.vercel.app') ||
    origin.startsWith('http://localhost:') ||
    origin.startsWith('http://127.0.0.1:') ||
    origin === 'http://tauri.localhost' ||
    origin === 'https://tauri.localhost' ||
    origin === 'tauri://localhost';

  if (allowed && origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Atsify-Intent');
}

function isRateLimited(ip) {
  const now = Date.now();
  const prev = (ipHits.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (prev.length >= MAX_REQ_PER_WINDOW) {
    ipHits.set(ip, prev);
    return true;
  }
  prev.push(now);
  ipHits.set(ip, prev);
  return false;
}

export default async function handler(req, res) {
  setCorsHeaders(req, res);

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Metode tidak diizinkan.' });
  }

  if (req.headers['x-atsify-intent'] !== 'support-compose') {
    return res.status(400).json({ ok: false, error: 'Permintaan tidak valid.' });
  }

  const ip =
    (req.headers['x-forwarded-for'] || '').toString().split(',')[0].trim() ||
    req.socket?.remoteAddress ||
    'unknown';

  if (isRateLimited(ip)) {
    return res.status(429).json({
      ok: false,
      error: 'Terlalu banyak permintaan dalam waktu singkat. Coba lagi beberapa menit kemudian.',
    });
  }

  let payload = req.body;
  if (typeof payload === 'string') {
    try {
      payload = JSON.parse(payload);
    } catch {
      return res.status(400).json({ ok: false, error: 'Format data tidak valid.' });
    }
  }

  const { category = '', subject = '', message = '', website = '', elapsedMs = 0 } = payload || {};

  // Anti-bot honeypot & interaction timing guard
  if (String(website).trim() !== '' || Number(elapsedMs) < 800) {
    return res.status(200).json({ ok: true, blocked: true });
  }

  const destEmail = (process.env.SUPPORT_EMAIL || '').trim();
  if (!destEmail) {
    return res.status(503).json({
      ok: false,
      error: 'Alamat dukungan belum dikonfigurasi pada variabel lingkungan server (SUPPORT_EMAIL).',
    });
  }

  const cleanCat = String(category).trim().slice(0, 50) || 'Bantuan Aplikasi';
  const cleanSub = String(subject).trim().slice(0, 120) || 'Pertanyaan Pengguna Atsify';
  const cleanMsg = String(message).trim().slice(0, 2000);

  if (cleanMsg.length < 5) {
    return res.status(400).json({
      ok: false,
      error: 'Mohon tuliskan detail pesan minimal 5 karakter.',
    });
  }

  const fullSubject = `[Atsify - ${cleanCat}] ${cleanSub}`;
  const fullBody = `${cleanMsg}\n\n---\nDikirim melalui menu Bantuan Atsify`;
  const mailtoUrl = `mailto:${destEmail}?subject=${encodeURIComponent(fullSubject)}&body=${encodeURIComponent(fullBody)}`;

  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({ ok: true, mailtoUrl });
}
