import { state } from '../core/state.js';
import { BOTH, H, TOPH, W, X } from '../core/canvas.js';
import { chance, clamp, pick, rr, sm, wpick } from '../core/util.js';
import { A, CEL, E } from '../core/era.js';
import { FT, FX, MW, T, clipT } from '../core/type.js';
import { FR, L, SR, blink, brackets, lbox } from '../core/draw.js';
import { LOCS, genCode, makeTick } from '../core/vocab.js';
import { chatS } from '../audio/sfx.js';
import { WID } from './widget.js';

/* ---------- panels + layout ---------- */
const STY = { tv: { cel: 7, tab: 2, bar: 1 }, eoe: { cel: 6, bar: 3, tab: 1 }, rb: { brk: 6, tab: 2, bar: 2 } };
const HERO = new Set([
  'wave',
  'sync',
  'hex',
  'bars',
  'rings',
  'city',
  'neural',
  'radar',
  'target',
  'contour',
  'magi',
  'spec',
  'kanji',
  'log',
  'dome',
  'slant',
  'bundle',
  'pillars',
  'warp',
  'tox',
  'vanish',
  'bigword',
  'penetrate',
  'osc',
  'capture',
  'blob',
  'table',
]);
function fitW(d, p) {
  const e = d.era[E.id] ?? 1;
  if (d.strip) return d.w * e;
  if (p.cw < d.minW || p.ch < d.minH) return 0;
  const ar = p.cw / p.ch;
  let f = 1;
  if (d.pref === 'wide') f = ar > 1.6 ? 2.2 : ar > 1.1 ? 1 : 0.2;
  else if (d.pref === 'tall') f = ar < 0.75 ? 2.6 : ar < 1.05 ? 0.9 : 0.15;
  else if (d.pref === 'sq') f = ar > 0.7 && ar < 1.45 ? 2.2 : 0.3;
  if (p.cw * p.ch > W * H * (CEL() ? 0.16 : 0.1) && !HERO.has(d.id)) f *= 0.2;
  return d.w * f * e;
}
export function makePanel(r, born, used) {
  const p = {
    x: r.x,
    y: r.y,
    w: r.w,
    h: r.h,
    strip: !!r.strip,
    born,
    ph: rr(0, 1),
    code: genCode(),
    showCode: chance(0.55),
    labFill: chance(0.25),
  };
  if (p.strip) {
    p.style = 'strip';
    p.hh = 0;
    p.cx = p.x + 2;
    p.cy = p.y + 2;
    p.cw = p.w - 4;
    p.ch = p.h - 4;
  } else {
    p.style = wpick(['tab', 'bar', 'brk', 'cel'], s => STY[E.id][s] || 0);
    const cel = p.style === 'cel';
    p.hh = Math.round(cel ? clamp(p.h * 0.085, 17, 24) : clamp(p.h * 0.1, 14, 19));
    const top = cel ? p.hh + 14 : p.hh + 5,
      side = cel ? 9 : 5;
    p.cx = p.x + side;
    p.cy = p.y + top;
    p.cw = p.w - side * 2;
    p.ch = p.h - top - (cel ? 9 : 5);
  }
  const pool = WID.filter(d => !!d.strip === p.strip);
  let d = wpick(pool, q => fitW(q, p) * Math.pow(0.25, used[q.id] || 0));
  if (!d) d = pool.find(q => q.id === (p.strip ? 'valrow' : 'kanji'));
  if (d.full && p.style === 'cel') {
    p.cx = p.x;
    p.cy = p.y;
    p.cw = p.w;
    p.ch = p.h;
  }
  used[d.id] = (used[d.id] || 0) + 1;
  p.def = d;
  p.wid = d.make(p);
  p.die = born + rr(14, 45);
  return p;
}
function bsp(a) {
  const cel = CEL(),
    gap = Math.round(cel ? clamp(W * 0.007, 5, 12) : clamp(W * 0.005, 4, 8)),
    mw = cel ? clamp(W * 0.17, 170, 340) : clamp(W * 0.12, 130, 220),
    mh = cel ? clamp(H * 0.2, 130, 260) : clamp(H * 0.14, 96, 170),
    sh = Math.round(clamp(H * 0.05, 32, 50));
  const target = clamp(
      Math.round((a.w * a.h) / (cel ? rr(470, 600) * rr(330, 420) : rr(360, 460) * rr(250, 310))),
      1,
      cel ? 12 : 20
    ),
    list = [Object.assign({}, a)];
  let strips = 0;
  for (let g = 0; g < 160 && list.length < target; g++) {
    const cand = list.filter(r => !r.strip && (r.w >= mw * 2 + gap || r.h >= mh * 2 + gap));
    if (!cand.length) break;
    const r = wpick(cand, q => Math.pow(q.w * q.h, 1.4)),
      i = list.indexOf(r),
      cV = r.w >= mw * 2 + gap,
      cH = r.h >= mh * 2 + gap;
    if (strips < 2 && r.h >= mh + sh + gap && r.w >= mw * 1.6 && chance(0.14)) {
      strips++;
      const top = chance(0.5);
      list.splice(
        i,
        1,
        { x: r.x, y: top ? r.y : r.y + r.h - sh, w: r.w, h: sh, strip: true },
        { x: r.x, y: top ? r.y + sh + gap : r.y, w: r.w, h: r.h - sh - gap }
      );
      continue;
    }
    let dir;
    if (cV && cH) {
      const ar = r.w / r.h;
      dir = ar > 1.25 ? (chance(0.85) ? 'v' : 'h') : ar < 0.8 ? (chance(0.85) ? 'h' : 'v') : chance(0.5) ? 'v' : 'h';
    } else dir = cV ? 'v' : 'h';
    const ratio = pick([0.5, 0.5, 0.5, 0.382, 0.618, 1 / 3, 2 / 3, 0.25, 0.75, 0.4, 0.6]);
    if (dir === 'v') {
      const s = clamp(Math.round((r.w - gap) * ratio), mw, r.w - gap - mw);
      list.splice(i, 1, { x: r.x, y: r.y, w: s, h: r.h }, { x: r.x + s + gap, y: r.y, w: r.w - s - gap, h: r.h });
    } else {
      const s = clamp(Math.round((r.h - gap) * ratio), mh, r.h - gap - mh);
      list.splice(i, 1, { x: r.x, y: r.y, w: r.w, h: s }, { x: r.x, y: r.y + s + gap, w: r.w, h: r.h - s - gap });
    }
  }
  return list;
}
export function makeDash() {
  const m = Math.round(clamp(W * 0.006, 4, 10)),
    bot = CEL() ? 0 : BOTH,
    a = { x: m, y: TOPH + m + 4, w: W - m * 2, h: H - TOPH - bot - m * 2 - 4 };
  const rs = bsp(a).sort((p, q) => p.y - q.y || p.x - q.x),
    used = {};
  const s = {
    type: 'dash',
    dur: rr(22, 36),
    used,
    alert: wpick(['normal', 'caution', 'alert'], k => ({ normal: 6, caution: 2.5, alert: 1.5 })[k]),
    org: E.id === 'rb' && chance(0.35) ? 'WILLE' : 'NERV',
    loc: pick(LOCS),
    magi: [0, 1, 2].map(() => !chance(0.07)),
    tick: makeTick(),
  };
  if (s.org === 'WILLE') s.loc = 'AAA WUNDER // MAIN BRIDGE';
  s.panels = rs.map((r, i) => makePanel(r, state.now + 0.15 + i * 0.09 + rr(0, 0.15), used));
  return s;
}
function frameDraw(p) {
  const { x, y, w, h, hh } = p,
    lab = p.wid.title || '',
    code = w > 190 ? p.code : '',
    room = Math.max(40, w - MW(code, FT(hh * 0.6)) - 40);
  if (p.style === 'strip') {
    X.strokeStyle = A('a', 0.55);
    X.lineWidth = 1.5;
    L(x, y + 0.5, x + w, y + 0.5);
    L(x, y + h - 0.5, x + w, y + h - 0.5);
    return;
  }
  if (p.style === 'cel') {
    FR(x, y, w, h, E.pan);
    if (p.def.full) return;
    X.strokeStyle = A('a', 0.22);
    X.lineWidth = 1;
    X.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    const fs = hh * 0.68,
      cf = FX(code, fs * 0.85, 700),
      cw2 = code && p.showCode ? MW(code, cf) + fs * 1.6 : 0;
    lbox(clipT(lab, Math.max(30, w - cw2 - 44), FX(lab, fs, 700)), x + 7, y + 7, fs, 'a', p.labFill);
    if (cw2) lbox(code, x + w - 7, y + 7, fs * 0.85, 'b', true, 'right');
    return;
  }
  if (p.style === 'tab') {
    SR(x + 0.5, y + 0.5, w - 1, h - 1, A('a', 0.7));
    const lf = FX(lab, hh * 0.78, 700),
      lw = Math.min(room, MW(lab, lf) + 14);
    FR(x, y, lw, hh, A('a'));
    T(clipT(lab, lw - 10, lf), x + 6, y + hh / 2 + 1, lf, '#000', 'left', 'middle');
    X.strokeStyle = A('a', 0.7);
    L(x + lw, y + hh - 0.5, x + w, y + hh - 0.5);
    T(code, x + w - 5, y + hh / 2 + 1, FT(hh * 0.6), A('a', 0.75), 'right', 'middle');
  } else if (p.style === 'bar') {
    SR(x + 0.5, y + 0.5, w - 1, h - 1, A('a', 0.45));
    SR(x + 2.5, y + 2.5, w - 5, h - 5, A('a', 0.18));
    FR(x + 7, y + hh / 2 - 2, 6, 6, A('r', blink(state.now + p.ph, 1.2, 0.6) ? 1 : 0.25));
    const lf = FX(lab, hh * 0.76, 600);
    T(clipT(lab, room - 14, lf), x + 18, y + hh / 2 + 2, lf, A('a'), 'left', 'middle');
    T(code, x + w - 6, y + hh / 2 + 2, FT(hh * 0.6), A('b', 0.8), 'right', 'middle');
    X.strokeStyle = A('a', 0.6);
    L(x + 4, y + hh + 1.5, x + w - 4, y + hh + 1.5);
  } else {
    brackets(x + 0.5, y + 0.5, w - 1, h - 1, Math.min(14, w * 0.08), A('w', 0.75), 1.5);
    FR(x + 7, y + hh / 2 - 1, 9, 4, A('b'));
    const lf = FX(lab, hh * 0.72, 500);
    T(clipT(lab, room - 18, lf), x + 21, y + hh / 2 + 2, lf, A('w', 0.9), 'left', 'middle');
    T(code, x + w - 7, y + hh / 2 + 2, FT(hh * 0.58), A('b', 0.85), 'right', 'middle');
    X.strokeStyle = A('w', 0.25);
    X.lineWidth = 1;
    X.beginPath();
    for (let i = 0; i < 8; i++) {
      const tx = Math.round(x + w * 0.45 + i * 6) + 0.5;
      X.moveTo(tx, y);
      X.lineTo(tx, y + (i % 4 ? 3 : 6));
    }
    X.stroke();
  }
}
export function drawPanel(p, dt) {
  const age = state.now - p.born;
  if (age < 0) return;
  const b = clamp(age / 0.35, 0, 1),
    dying = p.die - state.now < 0.3;
  if (age > 0.35 && !p.snd) {
    p.snd = 1;
    chatS('chatter');
  }
  X.save();
  if (b < 1) {
    X.beginPath();
    X.rect(p.x - 2, p.y - 2, (p.w + 4) * sm(b), p.h + 4);
    X.clip();
  }
  frameDraw(p);
  const vis = age < 0.35 ? 0 : age < 0.65 ? (chance(0.6) ? 1 : 0) : dying ? (chance(0.5) ? 1 : 0.15) : 1;
  if (vis > 0) {
    X.save();
    X.beginPath();
    X.rect(p.cx, p.cy, p.cw, p.ch);
    X.clip();
    X.globalAlpha = vis;
    try {
      p.wid.draw(p.cx, p.cy, p.cw, p.ch, state.now, dt);
    } catch (e) {
      console.error(p.def.id, e);
      p.die = state.now;
    }
    X.restore();
  }
  X.restore();
}
