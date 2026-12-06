import * as Comlink from 'comlink';
import type {
  EngineApi,
  ExtractedSignature,
  OutFile,
  PdfCompressStats,
  Placement,
  SignedOutput,
} from './engine.worker';

export type {
  EngineApi,
  ExtractedSignature,
  OutFile,
  PdfCompressStats,
  Placement,
  SignedOutput,
};

let remoteInstance: Comlink.Remote<EngineApi> | null = null;

export function getEngine(): Comlink.Remote<EngineApi> {
  if (!remoteInstance) {
    const worker = new Worker(new URL('./engine.worker.ts', import.meta.url), {
      type: 'module',
    });
    remoteInstance = Comlink.wrap<EngineApi>(worker);
  }
  return remoteInstance;
}
