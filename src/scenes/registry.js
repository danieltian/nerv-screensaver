/* ---------- full-screen events ---------- */
export const EVS = {};
export function EV(id, era, mood, make) {
  EVS[id] = { id, era, mood, make };
}
