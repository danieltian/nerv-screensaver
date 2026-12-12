// Where a portrait close-up looks (owner, 2026-12-11: "zoom in to a specific gauge or reading or element so that it
// looks like the camera is focusing on it"). The camera can't know a scene's layout, so it looks: a fresh copy of the
// scene is drawn small, at the screen's own shape and with sound and music cues muted, at three moments across the
// shot: 30 % in, the one its preview icon shows (ui/previews.js; halfway, up to 6 s, without one) and 80 % in. Each
// 4-px patch of each picture scores its edges (text, digits, traces, frames) weighted by brightness; the scores are
// pooled over part of the close-up's footprint (the middle counting most) and weighted by how much of the footprint
// has something in it, so a lone bright mark in an empty field scores low. The moments' maps are combined by their
// geometric mean, so an element that is there for much of the shot wins over one that only flashes, fills or
// passes for a moment. The best few separate peaks are kept; the camera takes the best one more often than not.
// The copy is made from the same random state as the scene on screen, so it has the same layout. Peaks are kept per
// showing (scene, random state, screen shape, era and font state).
import { retarget } from '../core/canvas.js';
import { state } from '../core/state.js';
import { E } from '../core/era.js';
import { rngState, setSeed } from '../core/util.js';
import { fontKey } from '../core/type.js';
import { AU } from '../audio/engine.js';
import { EVS } from '../scenes/registry.js';
import { AT } from '../ui/previews.js';

const PW = 220, // the probe's width (CSS px); its height follows the screen
  CELL = 4, // px per detail cell
  memo = new Map();
const work = document.createElement('canvas'),
  wx = work.getContext('2d', { willReadFrequently: true });
// the last probe drawn (for tools that show what the camera looked at)
export const focusProbe = () => work;

// the probe canvas's detail grid: per 4-px cell, its edges weighted by brightness
function detail(ph, gw, gh) {
  const d = wx.getImageData(0, 0, PW, ph).data,
    lum = new Float32Array(PW * ph),
    g = new Float32Array(gw * gh);
  for (let i = 0; i < PW * ph; i++) lum[i] = (0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2]) / 255;
  for (let y = 0; y < gh * CELL - 1; y++)
    for (let x = 0; x < gw * CELL - 1; x++) {
      const i = y * PW + x,
        e = Math.abs(lum[i + 1] - lum[i]) + Math.abs(lum[i + PW] - lum[i]);
      g[Math.floor(y / CELL) * gw + Math.floor(x / CELL)] += e * (0.4 + lum[i]);
    }
  return g;
}

// one copy of the scene drawn at three moments (one drawing each: the scenes are drawn from their clock); a detail
// grid per moment, or null if the scene failed
function probe(id, ph, gw, gh, seed) {
  work.width = PW;
  work.height = ph;
  const back = retarget(wx, PW, ph),
    keep = state.scene,
    sd = rngState();
  AU.hush = true;
  try {
    // the copy is made from the random state the scene on screen was made from, so it has the same layout (many
    // scenes place their parts at random); the show's own random sequence is restored afterwards
    if (seed !== undefined) setSeed(seed);
    const o = EVS[id].make(),
      d = o.dur || 8,
      at = AT[id] ?? Math.min(6, d * 0.5);
    // the camera holds for the whole scene, so the moments span it: early, the icon's moment, late
    return [Math.max(1, d * 0.3), at, d * 0.8]
      .sort((a, b) => a - b)
      .map(t => {
        wx.setTransform(1, 0, 0, 1, 0, 0);
        wx.globalAlpha = 1;
        wx.globalCompositeOperation = 'source-over';
        wx.filter = 'none';
        wx.fillStyle = E.bg;
        wx.fillRect(0, 0, PW, ph);
        o.draw(t, 1 / 12);
        return detail(ph, gw, gh);
      });
  } catch (e) {
    return null;
  } finally {
    setSeed(sd);
    AU.hush = false;
    state.scene = keep;
    back();
    wx.setTransform(1, 0, 0, 1, 0, 0);
  }
}

// a box blur of a gw×gh grid, radius rx×ry cells, by running sums (run twice it is a tent: the middle counts most)
function blur(g, gw, gh, rx, ry) {
  const t = new Float32Array(g.length),
    o = new Float32Array(g.length);
  for (let y = 0; y < gh; y++) {
    const r = y * gw;
    let s = 0;
    for (let x = 0; x <= Math.min(rx, gw - 1); x++) s += g[r + x];
    for (let x = 0; x < gw; x++) {
      t[r + x] = s;
      if (x + rx + 1 < gw) s += g[r + x + rx + 1];
      if (x - rx >= 0) s -= g[r + x - rx];
    }
  }
  for (let x = 0; x < gw; x++) {
    let s = 0;
    for (let y = 0; y <= Math.min(ry, gh - 1); y++) s += t[y * gw + x];
    for (let y = 0; y < gh; y++) {
      o[y * gw + x] = s;
      if (y + ry + 1 < gh) s += t[(y + ry + 1) * gw + x];
      if (y - ry >= 0) s -= t[(y - ry) * gw + x];
    }
  }
  return o;
}

// a detail grid's score map for a close-up showing 1/z of the screen, scaled so its best cell is 1
function score(g, gw, gh, z) {
  // pooled twice over a third of the footprint: a tent two thirds as wide, so a peak sits on one compact element
  // rather than between two
  const rx = Math.max(1, Math.round(gw / z / 6)),
    ry = Math.max(1, Math.round(gh / z / 6)),
    dens = blur(blur(g, gw, gh, rx, ry), gw, gh, rx, ry),
    // how much of the footprint has something in it: a lone bright mark in an empty field scores low
    mean = g.reduce((a, b) => a + b, 0) / g.length,
    rf = Math.max(1, Math.round(gw / z / 2)),
    sf = Math.max(1, Math.round(gh / z / 2)),
    cov = blur(
      g.map(v => (v > mean ? 1 : 0)),
      gw,
      gh,
      rf,
      sf
    ),
    area = (2 * rf + 1) * (2 * sf + 1),
    f = dens.map((v, i) => v * (0.25 + cov[i] / area));
  let top = 0;
  for (const v of f) top = Math.max(top, v);
  return top > 0 ? f.map(v => v / top) : f;
}

// up to four peaks [{ u, v, s }] (u, v: screen fractions; s: score against the best) for a close-up showing about
// 1/z of the screen, kept clear of the edges by the margin m (screen fractions); [] if the probe failed
export function focusPeaks(id, aspect, z, m, seed) {
  if (!EVS[id] || !EVS[id].make) return []; // unknown, or its code not loaded yet
  const ph = Math.round(PW / aspect),
    key = [id, ph, E.id, z, m, fontKey(), seed].join('|');
  if (memo.has(key)) return memo.get(key);
  const gw = Math.floor(PW / CELL),
    gh = Math.floor(ph / CELL),
    gs = probe(id, ph, gw, gh, seed);
  let peaks = [];
  if (gs) {
    const [a, b, c] = gs.map(g => score(g, gw, gh, z)),
      f = a.map((v, i) => Math.cbrt(v * b[i] * c[i])),
      x0 = Math.ceil(gw * m),
      x1 = Math.floor(gw * (1 - m)),
      y0 = Math.ceil(gh * m),
      y1 = Math.floor(gh * (1 - m)),
      taken = [];
    for (let k = 0; k < 4; k++) {
      let best = -1,
        bx = 0,
        by = 0;
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const v = f[y * gw + x];
          if (v <= best) continue;
          // separate peaks: not within a footprint of one already taken
          if (taken.some(p => Math.abs(p.x - x) < gw / z && Math.abs(p.y - y) < gh / z)) continue;
          best = v;
          bx = x;
          by = y;
        }
      if (best <= 0) break;
      taken.push({ x: bx, y: by, v: best });
    }
    const top = taken.length ? taken[0].v : 1;
    peaks = taken.map(p => ({ u: (p.x + 0.5) / gw, v: (p.y + 0.5) / gh, s: p.v / top }));
  }
  memo.set(key, peaks);
  if (memo.size > 400) memo.delete(memo.keys().next().value);
  return peaks;
}
