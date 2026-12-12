// NERV emblem: the supplied logo (red on transparent, trimmed), used in the status bar, the start dialog and the settings button
import { APP } from '../paths.js';
export const LOGO = new Image();
LOGO.ok = false;
LOGO.ar = 1;
LOGO.onload = () => {
  LOGO.ok = true;
  LOGO.ar = LOGO.naturalWidth / LOGO.naturalHeight;
};
LOGO.src = new URL('assets/nerv-logo.png', APP).href;
