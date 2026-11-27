export type BuildMode = 'development' | 'production';

export interface BuildMessage {
  text: string;
  file?: string;
  line?: number;
  column?: number;
  lineText?: string;
}

export interface OutputFile {
  /** Path relative to the output root, e.g. "main-AB12.js" or "assets/logo-CD34.png". */
  path: string;
  contents: Uint8Array;
}

export interface BuildResult {
  ok: boolean;
  /** Entry JS and CSS paths among `files` (CSS is absent if nothing imports CSS). */
  js?: string;
  css?: string;
  files: OutputFile[];
  errors: BuildMessage[];
  warnings: BuildMessage[];
  timeMs: number;
}

export type WorkerRequest =
  | { type: 'init'; wasmUrl: string }
  | { type: 'write'; files: [path: string, content: Uint8Array | string | null][]; reset?: boolean }
  | { type: 'build'; entry: string; mode: BuildMode };

export type WorkerResponse = { id: number; ok: true; result: unknown } | { id: number; ok: false; error: string };
