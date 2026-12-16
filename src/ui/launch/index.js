/* The launch screens (owner, 2026-12-13: "add them all to the app but in a way that they can easily be removed").
   One file each in this folder; the page picks one at random on load (?launch=<id> picks one). While PICKER is on, a
   bar at the foot of the launch screen names the one showing, with buttons to step through them, for the owner to
   choose. To keep some and delete the rest: node tools/keep-launch.mjs <ids> (it also turns PICKER off; --list
   shows what is left). This file is rewritten by that tool: keep one entry per line. */
export const PICKER = false;
export const LAUNCHES = [
  ['signon', 'SIGN-ON', () => import('./signon.js')],
  ['emergency', 'EMERGENCY BAND', () => import('./emergency.js')],
  ['titlecard', 'TITLE CARD', () => import('./titlecard.js')],
  ['bootlog', 'BOOT LOG', () => import('./bootlog.js')],
  ['clock', 'ACTIVATION CLOCK', () => import('./clock.js')],
  ['split', 'SPLIT SCREEN', () => import('./split.js')],
  ['ribbons', 'RIBBONS', () => import('./ribbons.js')],
  ['tiles', 'TILE WALL', () => import('./tiles.js')],
  ['field', 'COLOUR FIELD', () => import('./field.js')],
  ['hazard', 'HAZARD SIGN', () => import('./hazard.js')],
  ['testcard', 'TEST CARD', () => import('./testcard.js')],
  ['flowchart', 'FLOWCHART', () => import('./flowchart.js')],
];
