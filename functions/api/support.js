// Cloudflare Pages Function (/api/support) — keeps SUPPORT_EMAIL strictly inside
// server-side Environment Variables (never exposed in GitHub, HTML, or client JS bundles).

const RATE_WINDOW_MS = 10 * 60 * 1000;
const MAX_REQ_PER_WINDOW = 5;
const ipHits = new Map();

function buildCorsHeaders(origin) {
  const headers = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Atsify-Intent',
    'Cache-Control': 'no-store',
  };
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
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Vary'] = 'Origin';
  }
  return headers;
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

function jsonResp(status, body, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders,
    },
  });
}

export async function onRequest(context) {
  const { request, env } = context;
  const origin = request.headers.get('Origin') || '';
  const cors = buildCorsHeaders(origin);

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors });
  }

  if (request.method !== 'POST') {
    return jsonResp(405, { ok: false, error: 'Metode tidak diizinkan.' }, cors);
  }

  if (request.headers.get('x-atsify-intent') !== 'support-compose') {
    return jsonResp(400, { ok: false, error: 'Permintaan tidak valid.' }, cors);
  }

  const ip =
    request.headers.get('cf-connecting-ip') ||
    (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
    'unknown';

  if (isRateLimited(ip)) {
    return jsonResp(
      429,
      {
        ok: false,
        error: 'Terlalu banyak permintaan dalam waktu singkat. Coba lagi beberapa menit kemudian.',
      },
      cors,
    );
  }

  let payload;
  try {
    payload = await request.json();
  } catch {
    return jsonResp(400, { ok: false, error: 'Format data tidak valid.' }, cors);
  }

  const { category = '', subject = '', message = '', website = '', elapsedMs = 0 } = payload || {};

  if (String(website).trim() !== '' || Number(elapsedMs) < 800) {
    return jsonResp(200, { ok: true, blocked: true }, cors);
  }

  const destEmail = (env?.SUPPORT_EMAIL || '').trim();
  if (!destEmail) {
    return jsonResp(
      503,
      {
        ok: false,
        error: 'Alamat dukungan belum dikonfigurasi pada variabel lingkungan server (SUPPORT_EMAIL).',
      },
      cors,
    );
  }

  const cleanCat = String(category).trim().slice(0, 50) || 'Bantuan Aplikasi';
  const cleanSub = String(subject).trim().slice(0, 120) || 'Pertanyaan Pengguna Atsify';
  const cleanMsg = String(message).trim().slice(0, 2000);

  if (cleanMsg.length < 5) {
    return jsonResp(
      400,
      { ok: false, error: 'Mohon tuliskan detail pesan minimal 5 karakter.' },
      cors,
    );
  }

  const fullSubject = `[Atsify - ${cleanCat}] ${cleanSub}`;
  const fullBody = `${cleanMsg}\n\n---\nDikirim melalui menu Bantuan Atsify`;
  const mailtoUrl = `mailto:${destEmail}?subject=${encodeURIComponent(fullSubject)}&body=${encodeURIComponent(fullBody)}`;

  return jsonResp(200, { ok: true, mailtoUrl }, cors);
}
