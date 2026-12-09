import wasmUrl from 'esbuild-wasm/esbuild.wasm?url';
import BundlerWorker from './bundler.worker?worker';
import type { BuildMode, BuildResult, WorkerRequest, WorkerResponse } from './protocol';

/** Main-thread handle to the bundler worker. */
export class BundlerClient {
  private worker = new BundlerWorker();
  private nextId = 1;
  private pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  readonly ready: Promise<void>;

  constructor() {
    this.worker.onmessage = (ev: MessageEvent<WorkerResponse>) => {
      const p = this.pending.get(ev.data.id);
      if (!p) return;
      this.pending.delete(ev.data.id);
      if (ev.data.ok) p.resolve(ev.data.result);
      else p.reject(new Error(ev.data.error));
    };
    this.ready = this.call({ type: 'init', wasmUrl: new URL(wasmUrl, document.baseURI).href }) as Promise<void>;
  }

  private call(req: WorkerRequest, transfer: Transferable[] = []): Promise<unknown> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ ...req, id }, transfer);
    });
  }

  /** Sends file changes; `null` deletes. `reset` replaces the worker's whole file map. */
  write(files: [string, Uint8Array | string | null][], reset = false) {
    return this.call({ type: 'write', files, reset });
  }

  build(entry: string, mode: BuildMode) {
    return this.call({ type: 'build', entry, mode }) as Promise<BuildResult>;
  }
}
