// Build information, filled in by `define` in the Vite plugin (vite.ts).
declare const __APP_VERSION__: string;
declare const __APP_COMMIT__: string;
declare const __APP_COMMIT_URL__: string;
declare const __APP_BUILD_DATE__: string;

/** The editor's version, from package.json. */
export const APP_VERSION = __APP_VERSION__;
/** Short git commit the editor was built from ("-dirty" with uncommitted changes), or "". */
export const APP_COMMIT = __APP_COMMIT__;
/** The commit on GitHub (from package.json's "homepage"), or "". */
export const APP_COMMIT_URL = __APP_COMMIT_URL__;
/** When the editor was built, as an ISO date. */
export const APP_BUILD_DATE = __APP_BUILD_DATE__;
