import { H, W, X } from '../core/canvas.js';
import { R, chance, clamp, mkOnce, n2, ri, rr, strobe } from '../core/util.js';
import { E } from '../core/era.js';
import { FB, FC, MW, T } from '../core/type.js';
import { FR } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

const S3 = Math.sqrt(3);

// A.T. Field hex wall penetrated (v2-S14–S15), chained into PENETRATING (v2-S16); or, as a variant, PENETRATING
// alone (v4-S41). Every shot is one erosion arc on the anime-frame grid: the cells are eaten from the left edge
// by a ragged front, the drawing advancing every 2–3 frames, while the labels flash on single frames that carry
// a slightly older erosion state, so the holes flicker back and forth.
EV('hexpen', { tv: 2, eoe: 1.6, rb: 1.4 }, 'battle', () => {
  const once = mkOnce(),
    dur = 11,
    penOnly = chance(0.35);

  // cells are sized from SH: H in landscape; on a portrait screen a picture no taller than 4:3 upright, so a phone
  // still shows a wall of cells rather than a few giant ones
  const SH = Math.min(H, W * 1.33);
  // hex wall: pointy-topped cells, ≈15 across a 4:3 picture (v2-S14)
  const r = SH * 0.052,
    dx = r * S3,
    dy = r * 1.5,
    hx = [],
    hy = [];
  for (let j = 0; j * dy - dy < H + dy; j++)
    for (let i = 0; i * dx - dx < W + dx; i++) {
      hx.push(i * dx + (j % 2 ? dx / 2 : 0) - dx / 2);
      hy.push(j * dy - dy / 2);
    }
  // two riveted zig-zag seams in the right third, along column boundaries
  const seams = [0.72, 0.87].map(f => Math.round((W * f) / dx) * dx);
  // PENETRATING: tall cells ≈2.3 % × 13 % of a 4:3 frame, separator every 8 columns (v2-S16, v4-S41)
  const cw = SH * 0.031,
    ch = SH * 0.132,
    sep = SH * 0.036,
    px = [],
    py = [],
    pw = [];
  {
    let x = -rr(0, 4) * cw,
      c = ri(0, 7);
    const y0 = -rr(0.2, 0.8) * ch;
    while (x < W) {
      if (c % 8 === 7) x += sep;
      else {
        for (let y = y0; y < H; y += ch) {
          px.push(x);
          py.push(y);
        }
        pw.push(x);
        x += cw;
      }
      c++;
    }
  }

  // death maps: the front position at which each cell goes black
  const hexMap = () => {
    const sx = rr(0, 50),
      m = new Float32Array(hx.length);
    for (let i = 0; i < m.length; i++) {
      m[i] = hx[i] / W + n2(hx[i] * 0.006 + sx, hy[i] * 0.006) * 0.13 + R() * 0.06;
      if (chance(0.07)) m[i] -= rr(0.08, 0.35); // scattered single holes ahead of the front
    }
    return m;
  };
  const penMap = () => {
    const sx = rr(0, 50),
      m = new Float32Array(px.length);
    // a staircase: each row of cells has its own ragged lead
    for (let i = 0; i < m.length; i++) m[i] = px[i] / W + n2(sx, py[i] * 0.02) * 0.07 + R() * 0.035;
    return m;
  };

  // the shots: hex arc, its replay from 8 frames earlier (S15), then PENETRATING (S16); or v4-S41 arcs only.
  // Front speeds (black area per anime frame) follow the references: S14 ≈0.028, S16 ≈0.04, S41 ≈0.022–0.03.
  const shots = [];
  let t = 0;
  const add = o => {
    shots.push({ t0: t, ...o });
    t += o.len / 24;
  };
  while (t < dur) {
    if (penOnly) {
      const hold = ri(6, 12);
      add({ k: 'pen', len: hold + 52 + 12, hold, S: 26, af: 2, ease: 1.25, map: penMap(), lab: 'v4' });
      continue;
    }
    const map = hexMap(),
      hold = ri(8, 16),
      S = 18,
      cut = ri(11, 13); // the replay starts 3 steps (8 frames) before the cut
    add({ k: 'hex', len: hold + Math.ceil(cut * 2.5), hold, S, s0: 0, map, first: true });
    add({ k: 'hex', len: Math.ceil((S - cut + 3) * 2.5) + 10, hold: 0, S, s0: cut - 3, map });
    add({ k: 'pen', len: 4 + 35 + 12, hold: 4, S: 14, af: 2.5, ease: 1, map: penMap(), lab: 'v2' });
  }

  const LAB = E.id === 'rb' ? '#ffa040' : '#fbb056';
  return {
    dur,
    draw(lt) {
      FR(0, 0, W, H, '#000');
      let si = 0;
      while (si < shots.length - 1 && lt >= shots[si + 1].t0) si++;
      const sh = shots[si],
        k = Math.floor((lt - sh.t0) * 24);
      if (sh.k === 'hex') drawHex(sh, k, si);
      else drawPen(sh, k, si);
    },
  };

  // erosion step at frame k of a shot (the drawing advances every 2–3 anime frames), and the front it reaches
  function front(sh, k) {
    const s = clamp((sh.s0 || 0) + Math.floor(Math.max(0, k - sh.hold) / (sh.af || 2.5)), 0, sh.S);
    return -0.08 + Math.pow(s / sh.S, sh.ease || 1) * 1.4;
  }

  function drawHex(sh, k, si) {
    once('f' + si, sh.first, () => sfx('field'));
    // labels on single frames: hex, LABEL, hex, hex, LABEL … (v2-S14)
    const lab = strobe((k + 0.5) / 24, 24, [1, 1, 1, 2], true, true),
      e = front(sh, lab ? k - 3 : k), // flash frames carry an older erosion state
      m = sh.map;
    if (lab) once('a' + si, sh.first, () => sfx('alarm'));
    let gone = 0;
    // dark-maroon sockets, then flat cells with a left→right peach→red gradient, two fills for the whole wall
    X.beginPath();
    for (let i = 0; i < m.length; i++) if (m[i] > e) hexAt(hx[i], hy[i], r * 1.02);
    X.fillStyle = '#3c0602';
    X.fill();
    X.beginPath();
    for (let i = 0; i < m.length; i++)
      if (m[i] > e) hexAt(hx[i], hy[i], r * 0.87);
      else gone++;
    const g = X.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, '#a4683a');
    g.addColorStop(1, '#963218');
    X.fillStyle = g;
    X.fill();
    // the tally counter runs while the front is eating cells
    if (k >= sh.hold && gone && gone < m.length && k % 3 === 0) chatS('blip', 380 + (gone / m.length) * 160);
    // riveted seams: the dark gap stays drawn over live cells, the grey rivets survive the erosion
    for (const sx of seams) {
      X.strokeStyle = '#200000';
      X.lineWidth = r * 0.3;
      X.beginPath();
      for (let j = 0; j * dy - dy < H + dy; j++) {
        const x = sx + (j % 2 ? dx / 2 : 0),
          y = j * dy - dy / 2;
        j ? X.lineTo(x, y - r / 2) : X.moveTo(x, y - r / 2);
        X.lineTo(x, y + r / 2);
      }
      X.stroke();
      for (let j = 0; j * dy - dy < H + dy; j++) {
        const x = sx + (j % 2 ? dx / 2 : 0),
          y = j * dy - dy / 2;
        FR(x - r * 0.05, y - r * 0.3, r * 0.1, r * 0.1, '#9a8c84');
        FR(x - r * 0.05, y + r * 0.2, r * 0.1, r * 0.1, '#9a8c84');
      }
    }
    if (!lab) return;
    // both labels cut by the frame edges, outline and text only. Portrait: only the boxes run off the edges, the
    // words stay whole, at the largest size whose box fits the width
    const L1 = [
        ['PENETRATION', 1.2],
        ['BY FOREIGN A.T.FIELD', 0.95],
      ],
      L2 = [
        ['EVA-00', 1.05],
        ['A.T.FIELD IN OPERATION', 0.9],
        ['FIELD STRENGTH AT ABSOLUTE LEVEL', 0.5],
      ],
      por = W < H,
      fs = por ? Math.min(SH * 0.062, (W * 0.97) / (Math.max(oboxW(L1), oboxW(L2)) - 0.3)) : H * 0.062;
    obox(L1, -fs * (por ? 0.3 : 0.95), H * 0.06, fs, LAB, 'left');
    obox(L2, W + fs * (por ? 0.3 : 0.6), H * 0.975 - fs * 3.55, fs, LAB, 'right');
  }

  function drawPen(sh, k, si) {
    once('p' + si, true, () => sfx(sh.lab === 'v4' ? 'alarm3' : 'ng'));
    // v4-S41: PENETRATING on 1 frame, off 1 (12 Hz); v2-S16: single frames at intervals of 2, 3, 2, 3
    const lab = sh.lab === 'v4' ? k % 2 === 0 : strobe((k + 0.5) / 24, 24, [1, 1, 1, 2], true, true),
      e = front(sh, lab ? k - 2 : k),
      m = sh.map;
    let gone = 0;
    X.beginPath();
    for (let i = 0; i < m.length; i++)
      if (m[i] > e) X.rect(px[i] + cw * 0.08, py[i] + ch * 0.03, cw * 0.84, ch * 0.94);
      else gone++;
    const g = X.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, '#a87040');
    g.addColorStop(0.55, '#a0542c');
    g.addColorStop(1, '#922e16');
    X.fillStyle = g;
    X.fill();
    if (k >= sh.hold && gone && gone < m.length && k % 3 === 0) chatS('blip', 420 + (gone / m.length) * 160);
    // the right-hand stack of EVA-00 body-part boxes stays after the cells have gone. Portrait: a wider stack spread
    // down the whole height (boxes 005–008 whole, 004 above the top edge), evenly unless PENETRATING, fitted to the
    // width, needs a taller middle gap (gm); the other gaps (go) keep room for a LAYER pair at least
    const por = W < H,
      bw = por ? Math.min(W * 0.62, H * 0.42) : Math.min(H * 0.42, W * 0.36),
      bh = por ? bw * 0.274 : H * 0.115,
      bx = por ? W * 0.96 - bw : W - bw - H * 0.04,
      fs = bh * 0.3,
      pfw = por ? Math.min(H * 0.2, (W * 0.92) / ((MW('PENETRATING', FC(100, 700)) * 0.82) / 100 + 0.5)) : 0,
      room = H * 0.92 - bh * 4,
      go = Math.max(bh * 0.9, Math.min(room / 3, (room - (pfw * 1.6) / 0.86) / 2)),
      gm = room - go * 2,
      boxY = i => (por ? H * 0.04 + (i - 1) * (bh + go) + (i > 2 ? gm - go : 0) : H * (-0.09 + 0.26 * i)),
      parts = ['CHEST', 'TORSO', 'ABDOMEN', 'PELVIS', 'THIGH'];
    for (let i = 0; i < 5; i++) {
      const y = boxY(i);
      FR(bx, y, bw, bh, 'rgba(20,3,0,.9)');
      X.strokeStyle = '#f08a30';
      X.lineWidth = Math.max(1.5, bh * 0.035);
      X.strokeRect(bx + 1, y + 1, bw - 2, bh - 2);
      T('EVA-00-00' + (4 + i), bx + fs * 0.5, y + bh * 0.3, FC(fs, 700), '#f08a30', 'left', 'middle');
      const s = parts[i] + ' : BIOLOGICAL INTERSTICE' + (sh.lab === 'v4' ? ' 3' : ''),
        f = FC(fs * 1.35, 700);
      T(s, bx + fs * 0.4, y + bh * 0.7, f, '#f08a30', 'left', 'middle', Math.min(1, (bw - fs) / MW(s, f)));
    }
    if (!lab) return;
    // flash frame: LAYER pairs between the boxes, and the huge PENETRATING, both translucent over the cells
    X.globalAlpha = 0.85;
    for (let i = 0; i < 4; i++) {
      if (por && i === 2) continue; // PENETRATING's gap
      const y = por ? boxY(i) + bh + (go - bh * 0.42) / 2 : H * (0.065 + 0.26 * i),
        n = [1, 2, 4, 3][i];
      sbox('LAYER ' + n + ' : REAR', bx, y, bw * 0.48, bh * 0.42);
      sbox('LAYER ' + n + ' : FRONT', bx + bw * 0.52, y, bw * 0.48, bh * 0.42);
    }
    // as large as the space left of the label stack allows (portrait: the width, and the stack's middle gap)
    let pf, f, tw, bx2;
    if (por) {
      pf = Math.min(pfw, gm * 0.56);
      f = FC(pf, 700);
      tw = MW('PENETRATING', f) * 0.82;
      bx2 = (W - tw - pf * 0.5) / 2;
    } else {
      const p0 = H * 0.2,
        w0 = MW('PENETRATING', FC(p0, 700)) * 0.82 + p0 * 0.5;
      pf = p0 * Math.min(1, (bx - H * 0.1) / w0);
      f = FC(pf, 700);
      tw = MW('PENETRATING', f) * 0.82;
      bx2 = Math.max(H * 0.04, bx - tw - pf * 0.5 - H * 0.06);
    }
    const by = H * 0.5 - pf * 0.8;
    X.globalAlpha = sh.lab === 'v4' ? 1 : 0.7;
    if (sh.lab === 'v4') FR(bx2, by, tw + pf * 0.5, pf * 1.6, '#000');
    X.strokeStyle = '#fa9030';
    X.lineWidth = Math.max(2, pf * 0.04);
    rrect(bx2, by, tw + pf * 0.5, pf * 1.6, pf * 0.12);
    X.stroke();
    T('PENETRATING', bx2 + pf * 0.25, H * 0.5 + pf * 0.04, f, '#fa9030', 'left', 'middle', tw / MW('PENETRATING', f));
    X.globalAlpha = 1;
  }
});

function hexAt(cx, cy, r) {
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + Math.PI / 6,
      x = cx + r * Math.cos(a),
      y = cy + r * Math.sin(a);
    i ? X.lineTo(x, y) : X.moveTo(x, y);
  }
  X.closePath();
}
function rrect(x, y, w, h, c) {
  X.beginPath();
  X.moveTo(x + c, y);
  X.arcTo(x + w, y, x + w, y + h, c);
  X.arcTo(x + w, y + h, x, y + h, c);
  X.arcTo(x, y + h, x, y, c);
  X.arcTo(x, y, x + w, y, c);
  X.closePath();
}
// obox's width in units of fs
const oboxW = lines => Math.max(...lines.map(s => MW(s[0], FB(100 * s[1], 800)) * 0.78)) / 100 + 1.1;
// outlined label box with no fill (v2-S14), anchored at its left or right edge so the frame can crop it
function obox(lines, x, y, fs, col, al) {
  const fo = lines.map(s => FB(fs * s[1], 800)),
    w = Math.max(...lines.map((s, i) => MW(s[0], fo[i]) * 0.78)) + fs * 1.1,
    h = lines.reduce((a, s) => a + fs * s[1] * 1.12, 0) + fs * 0.45,
    bx = al === 'right' ? x - w : x;
  X.strokeStyle = col;
  X.lineWidth = Math.max(2, fs * 0.08);
  rrect(bx, y, w, h, fs * 0.15);
  X.stroke();
  let yy = y + fs * 0.25;
  lines.forEach((s, i) => {
    const z = fs * s[1];
    T(s[0], bx + fs * 0.5, yy + z * 0.58, fo[i], col, 'left', 'middle', 0.78);
    yy += z * 1.12;
  });
}
// small LAYER box of the PENETRATING flash frames
function sbox(s, x, y, w, h) {
  FR(x, y, w, h, 'rgba(30,4,0,.55)');
  X.strokeStyle = '#f08a30';
  X.lineWidth = Math.max(1, h * 0.06);
  X.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  const f = FC(h * 0.62, 700);
  T(s, x + w / 2, y + h * 0.54, f, '#f08a30', 'center', 'middle', Math.min(1, (w * 0.9) / MW(s, f)));
}
