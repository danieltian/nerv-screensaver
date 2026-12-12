// The app's own folder (the one holding index.html's styles, assets/ and src/), for files found by URL rather than
// imported. It is taken from this module's place in src/, which the GitHub Pages bundle keeps: its main.js and chunks
// sit in v/<hash>/src/ (tools/build-site.mjs), so a path relative to the importing file would point elsewhere there.
export const APP = new URL('../', import.meta.url).href;
