import * as Comlink from 'comlink';
import type { SimWorkerApi } from './worker';

let workerProxy: Comlink.Remote<SimWorkerApi> | null = null;

export function getSimWorker(): Comlink.Remote<SimWorkerApi> {
  if (!workerProxy) {
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    workerProxy = Comlink.wrap<SimWorkerApi>(worker);
  }
  return workerProxy;
}
