/* tslint:disable */
/* eslint-disable */

export function compressPdf(pdf_bytes: Uint8Array | number[], level: string): any;

export function convert(name: string, bytes: Uint8Array | number[], target: string): Array<any>;

export function convertMany(names: string[], files_js: Array<any>, target: string): Array<any>;

export function detect(name: string, bytes: Uint8Array | number[]): string;

export function engineVersion(): string;

export function init_panic_hook(): void;

export function knockoutBackground(img_bytes: Uint8Array | number[], threshold: number): Uint8Array;

export function mergePdfs(files_js: Array<any>): Uint8Array;

export function sha256Hex(bytes: Uint8Array | number[]): string;

export function signImage(img_bytes: Uint8Array | number[], placements_js: any, assets_js: any, out_fmt: string): any;

export function signPdf(pdf_bytes: Uint8Array | number[], placements_js: any, assets_js: any): any;

export function smartExtractSignature(img_bytes: Uint8Array | number[], sensitivity: number, ink_mode: string): any;

export function splitPdfEachPage(base_name: string, pdf_bytes: Uint8Array | number[]): Array<any>;

export function supportedTargets(src: string): any;

export function transformPdfPages(pdf_bytes: Uint8Array | number[], selected_pages: Uint32Array | number[], rotation_deltas: Int32Array | number[]): Uint8Array;

export function vaultDecrypt(blob: Uint8Array | number[], passphrase: string): Uint8Array;

export function vaultEncrypt(plain: Uint8Array | number[], passphrase: string): Uint8Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly compressPdf: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly convert: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number, number];
    readonly convertMany: (a: number, b: number, c: any, d: number, e: number) => [number, number, number];
    readonly detect: (a: number, b: number, c: number, d: number) => [number, number];
    readonly engineVersion: () => [number, number];
    readonly init_panic_hook: () => void;
    readonly knockoutBackground: (a: number, b: number, c: number) => [number, number, number];
    readonly mergePdfs: (a: any) => [number, number, number];
    readonly sha256Hex: (a: number, b: number) => [number, number];
    readonly signImage: (a: number, b: number, c: any, d: any, e: number, f: number) => [number, number, number];
    readonly signPdf: (a: number, b: number, c: any, d: any) => [number, number, number];
    readonly smartExtractSignature: (a: number, b: number, c: number, d: number, e: number) => [number, number, number];
    readonly splitPdfEachPage: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly supportedTargets: (a: number, b: number) => [number, number, number];
    readonly transformPdfPages: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number, number];
    readonly vaultDecrypt: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly vaultEncrypt: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __externref_drop_slice: (a: number, b: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
