/* ---------- widget library ---------- */
export const WID = [];
export function def(id, o, make) {
  WID.push(Object.assign({ id, minW: 120, minH: 80, pref: 'any', w: 1, era: {} }, o, { make }));
}
