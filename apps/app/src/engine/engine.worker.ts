import * as Comlink from 'comlink';
import init, * as core from './pkg/atsify_wasm';

export interface Placement {
  page: number;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  asset_id: string;
}

export interface OutFile {
  name: string;
  mime: string;
  bytes: Uint8Array;
}

export interface ExtractedSignature {
  pngBytes: Uint8Array;
  bbox: [number, number, number, number];
  width: number;
  height: number;
}

export interface SignedOutput {
  bytes: Uint8Array;
  sha256: string;
}

export interface PdfCompressStats {
  bytes: Uint8Array;
  originalSize: number;
  compressedSize: number;
  pageCount: number;
}

let initialized = false;
async function ensureInit() {
  if (!initialized) {
    await init();
    initialized = true;
  }
}

const api = {
  async engineVersion(): Promise<string> {
    await ensureInit();
    return core.engineVersion();
  },
  async detect(name: string, bytes: Uint8Array): Promise<string> {
    await ensureInit();
    return core.detect(name, bytes);
  },
  async supportedTargets(src: string): Promise<string[]> {
    await ensureInit();
    return core.supportedTargets(src) as string[];
  },
  async convert(name: string, bytes: Uint8Array, target: string): Promise<OutFile[]> {
    await ensureInit();
    const res = core.convert(name, bytes, target) as OutFile[];
    return res;
  },
  async convertMany(names: string[], files: Uint8Array[], target: string): Promise<OutFile[]> {
    await ensureInit();
    return core.convertMany(names, files, target) as OutFile[];
  },
  async signPdf(
    pdfBytes: Uint8Array,
    placements: Placement[],
    assets: Record<string, Uint8Array>,
  ): Promise<SignedOutput> {
    await ensureInit();
    return core.signPdf(pdfBytes, placements, assets) as SignedOutput;
  },
  async signImage(
    imgBytes: Uint8Array,
    placements: Placement[],
    assets: Record<string, Uint8Array>,
    outFmt: string,
  ): Promise<SignedOutput> {
    await ensureInit();
    return core.signImage(imgBytes, placements, assets, outFmt) as SignedOutput;
  },
  async knockoutBackground(imgBytes: Uint8Array, threshold: number): Promise<Uint8Array> {
    await ensureInit();
    return core.knockoutBackground(imgBytes, threshold);
  },
  async smartExtractSignature(
    imgBytes: Uint8Array,
    sensitivity: number,
    inkMode: string,
  ): Promise<ExtractedSignature> {
    await ensureInit();
    return core.smartExtractSignature(imgBytes, sensitivity, inkMode) as ExtractedSignature;
  },
  async vaultEncrypt(plain: Uint8Array, passphrase: string): Promise<Uint8Array> {
    await ensureInit();
    return core.vaultEncrypt(plain, passphrase);
  },
  async vaultDecrypt(blob: Uint8Array, passphrase: string): Promise<Uint8Array> {
    await ensureInit();
    return core.vaultDecrypt(blob, passphrase);
  },
  async sha256Hex(bytes: Uint8Array): Promise<string> {
    await ensureInit();
    return core.sha256Hex(bytes);
  },
  async mergePdfs(files: Uint8Array[]): Promise<Uint8Array> {
    await ensureInit();
    return core.mergePdfs(files);
  },
  async transformPdfPages(
    pdfBytes: Uint8Array,
    selectedPages: Uint32Array,
    rotationDeltas: Int32Array,
  ): Promise<Uint8Array> {
    await ensureInit();
    return core.transformPdfPages(pdfBytes, selectedPages, rotationDeltas);
  },
  async splitPdfEachPage(baseName: string, pdfBytes: Uint8Array): Promise<OutFile[]> {
    await ensureInit();
    return core.splitPdfEachPage(baseName, pdfBytes) as OutFile[];
  },
  async compressPdf(pdfBytes: Uint8Array, level: string): Promise<PdfCompressStats> {
    await ensureInit();
    return core.compressPdf(pdfBytes, level) as PdfCompressStats;
  },
};

export type EngineApi = typeof api;
Comlink.expose(api);
