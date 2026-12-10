// Shared scene-manager state. Every module reads it; app.js, the controls and a few scenes change it.
export const state = {
  scPend: null,
  now: 0,
  last: performance.now() / 1000,
  scene: null,
  trans: null,
  lastEv: '',
  dashN: 0,
  frameNo: 0,
  mg: 0,
  paused: false,
  glowOn: true,
  eraMode: 'auto',
  cyc: 0,
};
