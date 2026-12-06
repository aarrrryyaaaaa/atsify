import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { getEngine } from '../engine';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface PageSurface {
  width: number;
  height: number;
  dataUrl: string;
}

export interface LoadedSignDocument {
  docName: string;
  signableBytes: Uint8Array;
  signableKind: 'pdf' | 'image';
  sourceFormat: string;
  pages: PageSurface[];
}

export async function renderPdfBytesToPages(
  pdfBytes: Uint8Array,
  scale = 1.75,
): Promise<PageSurface[]> {
  const copy = new Uint8Array(pdfBytes.byteLength);
  copy.set(pdfBytes);
  const pdf = await pdfjsLib.getDocument({ data: copy }).promise;
  const rendered: PageSurface[] = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const vp = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(vp.width));
    canvas.height = Math.max(1, Math.round(vp.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Gagal menginisialisasi kanvas 2D untuk pratinjau PDF');
    }
    // Paint pure white paper sheet beneath PDF vector/transparent layers
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, canvas, viewport: vp }).promise;
    rendered.push({
      width: canvas.width,
      height: canvas.height,
      dataUrl: canvas.toDataURL('image/png'),
    });
  }
  return rendered;
}

export async function decodeImageBytesToSurface(
  bytes: Uint8Array,
  mime = 'image/png',
): Promise<PageSurface> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: mime });
  const dataUrl = await blobToDataUrl(blob);
  const img = new Image();
  await new Promise<void>((res, rej) => {
    img.onload = () => res();
    img.onerror = () => rej(new Error('Gagal mendekode gambar dokumen'));
    img.src = dataUrl;
  });
  return {
    width: Math.max(1, img.naturalWidth || img.width),
    height: Math.max(1, img.naturalHeight || img.height),
    dataUrl,
  };
}

const PDF_CONVERTIBLE = new Set([
  'docx',
  'xlsx',
  'pptx',
  'ipynb',
  'txt',
  'md',
  'csv',
  'json',
  'yaml',
  'html',
]);

const RASTER_WEB_NATIVE = new Set(['png', 'jpg', 'webp']);
const RASTER_NEEDS_PNG = new Set(['bmp', 'tiff', 'gif', 'ico', 'svg']);

export async function loadAnyDocumentForSigning(
  name: string,
  bytes: Uint8Array,
): Promise<LoadedSignDocument> {
  const engine = getEngine();
  const detected = await engine.detect(name, bytes);

  if (detected === 'pdf') {
    const pages = await renderPdfBytesToPages(bytes, 1.75);
    return {
      docName: name,
      signableBytes: bytes,
      signableKind: 'pdf',
      sourceFormat: 'pdf',
      pages,
    };
  }

  if (RASTER_WEB_NATIVE.has(detected)) {
    const mime =
      detected === 'jpg'
        ? 'image/jpeg'
        : detected === 'webp'
          ? 'image/webp'
          : 'image/png';
    const page = await decodeImageBytesToSurface(bytes, mime);
    return {
      docName: name,
      signableBytes: bytes,
      signableKind: 'image',
      sourceFormat: detected,
      pages: [page],
    };
  }

  if (RASTER_NEEDS_PNG.has(detected)) {
    const out = await engine.convert(name, bytes, 'png');
    const pngBytes = out[0].bytes;
    const page = await decodeImageBytesToSurface(pngBytes, 'image/png');
    return {
      docName: name,
      signableBytes: pngBytes,
      signableKind: 'image',
      sourceFormat: detected,
      pages: [page],
    };
  }

  if (PDF_CONVERTIBLE.has(detected)) {
    const out = await engine.convert(name, bytes, 'pdf');
    const pdfBytes = out[0].bytes;
    const pages = await renderPdfBytesToPages(pdfBytes, 1.75);
    return {
      docName: name,
      signableBytes: pdfBytes,
      signableKind: 'pdf',
      sourceFormat: detected,
      pages,
    };
  }

  throw new Error(
    `Format .${detected} belum dapat dipratinjau di kanvas E-Sign. Gunakan PDF, DOCX, XLSX, PPTX, PNG, JPG, WEBP, SVG, TIFF, BMP, TXT, MD, CSV, HTML, JSON, atau YAML.`,
  );
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

export async function canvasCropToPngBytes(
  sourceDataUrl: string,
  crop: { x: number; y: number; w: number; h: number } | null,
): Promise<Uint8Array> {
  const img = new Image();
  await new Promise<void>((res, rej) => {
    img.onload = () => res();
    img.onerror = () => rej(new Error('Gagal memuat gambar sumber TTD'));
    img.src = sourceDataUrl;
  });
  const natW = Math.max(1, img.naturalWidth || img.width);
  const natH = Math.max(1, img.naturalHeight || img.height);

  const sx = crop ? Math.max(0, Math.round(crop.x * natW)) : 0;
  const sy = crop ? Math.max(0, Math.round(crop.y * natH)) : 0;
  const sw = crop ? Math.max(12, Math.min(natW - sx, Math.round(crop.w * natW))) : natW;
  const sh = crop ? Math.max(12, Math.min(natH - sy, Math.round(crop.h * natH))) : natH;

  const canvas = document.createElement('canvas');
  canvas.width = sw;
  canvas.height = sh;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, sw, sh);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
  if (!blob) throw new Error('Gagal mengonversi area seleksi TTD');
  return new Uint8Array(await blob.arrayBuffer());
}
