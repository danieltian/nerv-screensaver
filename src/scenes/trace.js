import { H, W, X } from '../core/canvas.js';
import { R, chance, clamp, hash, mkOnce, pick, ri, rr } from '../core/util.js';
import { A, CEL } from '../core/era.js';
import { FB, FT, MW, T } from '../core/type.js';
import { DS } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

const mk = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
};
const D8 = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
];
// draw fn at y and one tile-height above and below, so a vertically scrolling tile wraps without a seam
const wrapY = (g, th, fn) => [-th, 0, th].forEach(o => fn(o));

/* --- the dense red board textures of the intrusion montage (v4-S27a): soft, dark-to-mid red, no labels ---
   u is one 160th of the texture width; a portrait texture passes its own u (see texU), so its boards are as dense
   and their parts as large for the screen as in landscape */
function pcb(g, w, h, P, n, u = w / 160) {
  g.lineCap = g.lineJoin = 'round';
  // bundles of parallel traces with 45° bends, light on dark and dark on light
  for (let i = 0; i < n; i++) {
    let x = rr(-10, w + 10),
      y = rr(-10, h + 10),
      d = ri(0, 7);
    const m = chance(0.5) ? 1 : ri(2, 6),
      lw = (m > 1 ? rr(0.5, 1.4) : rr(0.6, 3.2)) * u,
      sp = lw + rr(0.8, 2.2) * u,
      pts = [[x, y]];
    for (let k = ri(2, 5); k > 0; k--) {
      const l = rr(6, 45) * u;
      x += D8[d][0] * l;
      y += D8[d][1] * l;
      pts.push([x, y]);
      d = (d + pick([1, 7, 0, 1, 7])) % 8;
    }
    const d0 = D8[(d + 2) % 8],
      n0 = Math.hypot(d0[0], d0[1]);
    g.strokeStyle = pick([P.mid, P.mid, P.hi, P.dk]);
    g.lineWidth = lw;
    g.beginPath();
    for (let j = 0; j < m; j++) {
      const ox = (d0[0] / n0) * sp * j,
        oy = (d0[1] / n0) * sp * j;
      pts.forEach((p, q) => (q ? g.lineTo(p[0] + ox, p[1] + oy) : g.moveTo(p[0] + ox, p[1] + oy)));
    }
    g.stroke();
    if (m === 1 && chance(0.6)) {
      g.fillStyle = g.strokeStyle;
      g.beginPath();
      g.arc(x, y, lw * 1.6 + u, 0, 7);
      g.fill();
      g.fillStyle = P.dk;
      g.beginPath();
      g.arc(x, y, lw * 0.6 + u * 0.4, 0, 7);
      g.fill();
    }
  }
  // rows of pads with drilled holes
  for (let r = ri(1, 4); r > 0; r--) {
    const y = rr(0, h),
      x0 = rr(-20, w * 0.6),
      s = rr(3.5, 7) * u;
    for (let j = ri(6, 24); j > 0; j--) {
      g.fillStyle = P.hi;
      g.beginPath();
      g.arc(x0 + j * s, y, s * 0.34, 0, 7);
      g.fill();
      g.fillStyle = P.dk;
      g.beginPath();
      g.arc(x0 + j * s, y, s * 0.14, 0, 7);
      g.fill();
    }
  }
}
// uneven light: the montage boards are filmed half in shadow
function shade(g, w, h) {
  for (let k = ri(2, 4); k > 0; k--) {
    const x = rr(0, w),
      y = rr(0, h),
      r = rr(0.3, 0.8) * w,
      gr = g.createRadialGradient(x, y, r * 0.2, x, y, r);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(1, `rgba(0,0,0,${rr(0.15, 0.45).toFixed(2)})`);
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  }
}
function bars(g, w, y0, y1, P, u = w / 160) {
  for (let pass = 0; pass < 2; pass++)
    for (let x = rr(0, 2) * u; x < w;) {
      const bw = rr(0.3, pass ? 1 : 2.4) * u;
      g.fillStyle = pass ? P.dk : pick([P.mid, P.hi, P.dk, P.bg, P.mid]);
      g.fillRect(x, y0 + rr(-6, 30) * u, bw, (y1 - y0) * rr(0.4, 1));
      x += bw + rr(0.1, pass ? 6 : 1.4) * u;
    }
}
function tri(g, x, y, s, up, c) {
  g.fillStyle = c;
  g.beginPath();
  g.moveTo(x, y + (up ? -s : s));
  g.lineTo(x + s * 1.25, y);
  g.lineTo(x - s * 1.25, y);
  g.closePath();
  g.fill();
}
/* --- the red hex dump: the one legible frame at the end of the v4-S27a burst (still videoframe_72503) ---
   An 8-digit address column stepping 0x10 a row, then two-digit bytes: 24 columns across the 4:3 picture. Bright red
   condensed glyphs (#e92d2a) with a soft glow on a dark-red panel (#210301); drawn darker here (#d8261e on #120100)
   because the CRT pass lifts both. Measured in units of the picture height:
   rows 0.0322 apart from 0.074 down (the last one cut by the bottom edge), cap height 0.025, address 0.111 wide, bytes
   0.0296 wide at a 0.041 pitch, 0.028 after the address. Wider screens get more columns at the same density.
   The bytes read like 16-bit x86 code: an instruction stream, broken by rows of 00, little tables of repeating
   records and repeated runs. */
// prettier-ignore
const OPS = [
  '55', '8B EC', '83 EC ??', 'FF 76 ??', '9A ?? ?? ?? ??', '9A FF FF 00 00', '8D 46 ??', '16', '50', '6A 00', '6A ??',
  '0E', 'E8 ?? ??', '8B E5', '5D', 'CA ?? 00', 'C3', 'CB', 'B8 ?? ??', '89 46 ??', '8B 46 ??', 'C4 5E ??', '26 8B 07',
  '9B DD ??', '9B DF ??', 'DE ??', 'DC ??', 'EB ??', '74 ??', '75 ??', '3D ?? ??', '1E', '1F', '56', '57', '5E', '5F',
  '33 C0', '0B C0', 'C7 46 ?? ?? ??', 'FF 36 ?? ??', 'A1 ?? ??', 'A3 ?? ??', '90', '47', '02', '07', 'FF FF', '00 00',
];
const hx = n => n.toString(16).toUpperCase().padStart(2, '0');
// n rows of `cols` bytes (two-digit strings), from the shared random stream (so a seeded capture repeats)
function hexRows(n, cols) {
  const rows = [];
  let q = [], // pending bytes of the instruction stream, which runs on from row to row
    zero = -1; // where the last run of 00 rows ended (two runs never touch)
  const code = () => {
    while (q.length < cols)
      for (const b of pick(OPS).split(' ')) q.push(b === '??' ? hx(chance(0.3) ? ri(0, 15) : ri(0, 255)) : b);
    return q.splice(0, cols);
  };
  while (rows.length < n) {
    const r = R();
    if (r < 0.62) rows.push(code());
    else if (r < 0.72) {
      if (zero !== rows.length) for (let k = ri(1, 2); k > 0; k--) rows.push(Array(cols).fill('00'));
      zero = rows.length;
    } else if (r < 0.88) {
      // a table: 4- or 8-byte records, mostly constant, the low bytes counting
      const rec = Array.from({ length: pick([4, 8]) }, (_, i) =>
        i % 2 ? hx(ri(0, 0x7f)) : hx(chance(0.7) ? 0 : ri(1, 6))
      );
      for (let k = ri(2, 3); k > 0; k--)
        rows.push(
          Array.from({ length: cols }, (_, i) =>
            i % rec.length === 1 && chance(0.4) ? hx(ri(0, 15)) : rec[i % rec.length]
          )
        );
    } else {
      const m = code().slice(0, ri(8, 12));
      rows.push(Array.from({ length: cols }, (_, i) => m[i % m.length]));
    }
  }
  return rows.slice(0, n);
}
let hexScr = null; // [canvas, context] the glyphs are drawn on before the glow pass
/* One page of the dump into context g (w×h), starting at address addr. Returns the address of the next page
   (the row cut by the bottom edge is shown again at its top). */
export function hexPage(g, w, h, addr, ink = '#d8261e', panel = '#120100') {
  const ADW = 0.111,
    GAP = 0.028,
    BW = 0.0296,
    PITCH = 0.041,
    blk = n => ADW + GAP + (n - 1) * PITCH + BW;
  // the unit k is the picture height, shrunk if even 8 columns would not fit the width
  let k = h,
    cols = Math.round(((0.84 * w) / k - (ADW + GAP + BW)) / PITCH) + 1;
  if (cols < 8) {
    cols = 8;
    k = (0.84 * w) / blk(8);
  }
  cols = Math.min(cols, 48);
  const rp = 0.0322 * k,
    y0 = 0.074 * k,
    nr = Math.max(1, Math.ceil((h - y0) / rp + 0.5)),
    x0 = (w - blk(cols) * k) / 2 - 0.006 * w,
    fs = (0.025 * k) / 0.72,
    rows = hexRows(nr, cols);
  if (!hexScr || hexScr[0].width !== w || hexScr[0].height !== h) hexScr = mk(w, h);
  const [tc, t] = hexScr;
  t.clearRect(0, 0, w, h);
  t.font = FT(fs);
  t.fillStyle = ink;
  t.textAlign = 'left';
  t.textBaseline = 'middle';
  // squeeze the glyphs to the measured cell widths (the screen font is tall and narrow)
  const sB = Math.min(1, (BW * k) / t.measureText('8D').width),
    sA = Math.min(1, (ADW * k) / t.measureText('0000088D').width),
    put = (s, x, y, sx) => {
      t.setTransform(sx, 0, 0, 1, x, y);
      t.fillText(s, 0, 0);
    };
  rows.forEach((r, i) => {
    const y = y0 + i * rp;
    put((addr + i * 16).toString(16).toUpperCase().padStart(8, '0'), x0, y, sA);
    r.forEach((b, j) => put(b, x0 + (ADW + GAP + j * PITCH) * k, y, sB));
  });
  t.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = panel;
  g.fillRect(0, 0, w, h);
  // a soft glow under crisp glyphs, as the filmed screen shows it
  g.save();
  g.filter = `blur(${Math.max(0.6, fs * 0.1).toFixed(2)}px)`;
  g.globalAlpha = 0.35;
  g.drawImage(tc, 0, 0);
  g.restore();
  g.drawImage(tc, 0, 0);
  return addr + (nr - 1) * 16;
}
function montageTex(w, h, kind, P, u = w / 160) {
  const [c, g] = mk(w, h);
  g.fillStyle = P.bg;
  g.fillRect(0, 0, w, h);
  if (kind === 'noise') {
    const im = g.createImageData(w, h);
    for (let i = 0; i < im.data.length; i += 4) {
      const v = Math.random();
      im.data[i] = 60 + v * 150;
      im.data[i + 1] = v * 18;
      im.data[i + 2] = v * 12;
      im.data[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    return c;
  }
  if (kind === 'bars') {
    const yb = h * rr(0.5, 0.7);
    bars(g, w, -10 * u, yb, P, u);
    g.strokeStyle = P.dk;
    g.globalAlpha = 0.75;
    g.lineWidth = rr(3, 7) * u;
    g.beginPath();
    g.moveTo(rr(0, w * 0.4), -5);
    g.lineTo(rr(w * 0.5, w), yb);
    g.moveTo(rr(w * 0.6, w), -5);
    g.lineTo(rr(0, w * 0.5), yb);
    g.stroke();
    g.globalAlpha = 1;
    g.fillStyle = P.dk;
    g.fillRect(0, yb - 4 * u, w, rr(5, 12) * u);
    g.save();
    g.beginPath();
    g.rect(0, yb + 6 * u, w, h);
    g.clip();
    pcb(g, w, h, P, 70, u);
    g.restore();
  } else if (kind === 'tri') {
    // v4-S27c: vertical bars above a bead-chain rail, a ▲ on the rail and its dim ▼ reflection under it
    const yb = h * rr(0.45, 0.6);
    bars(g, w, -10 * u, yb, P, u);
    g.fillStyle = P.dk;
    g.fillRect(0, yb - 3 * u, w, 16 * u);
    g.fillStyle = P.hi;
    g.fillRect(0, yb + 9 * u, w, 1.6 * u);
    g.fillRect(0, yb + 12 * u, w, 1.2 * u);
    for (let x = rr(0, 4) * u; x < w; x += 5 * u) {
      g.beginPath();
      g.arc(x + 1.8 * u, yb + 3 * u, 1.8 * u, Math.PI, 0);
      g.lineTo(x + 3.6 * u, yb + 5.5 * u);
      g.lineTo(x, yb + 5.5 * u);
      g.fill();
    }
    for (let k = ri(1, 2); k > 0; k--) {
      const tx = rr(0.25, 0.75) * w,
        s = rr(8, 14) * u;
      tri(g, tx, yb - 3 * u, s, true, P.hi);
      tri(g, tx, yb + 26 * u, s * 0.8, false, P.mid);
    }
    g.save();
    g.globalAlpha = 0.6;
    g.beginPath();
    g.rect(0, yb + 15 * u, w, h);
    g.clip();
    pcb(g, w, h, { ...P, hi: P.mid }, 50, u);
    g.restore();
  } else {
    pcb(g, w, h, P, 120, u);
    if (chance(0.4)) {
      const tx = rr(0.3, 0.7) * w,
        ty = rr(0.3, 0.6) * h,
        s = rr(10, 16) * u;
      tri(g, tx, ty, s, false, P.dk);
      tri(g, tx, ty + s * 2.4, s, true, P.dk);
    }
  }
  shade(g, w, h);
  // filmed artwork: soften it
  const [c2, g2] = mk(w, h);
  g2.filter = `blur(${(u * 0.35).toFixed(2)}px)`;
  g2.drawImage(c, 0, 0);
  return c2;
}

/* --- the INTRUDER TRACE PATH background (v4-S34b): blood red, a black printed-circuit maze, ▼▲ pairs.
   A tile two screens tall that scrolls a quarter screen per anime frame; the vertical smear is baked in. */
function mazeTile(w, h, u = w / 160) {
  const [c, g] = mk(w, h);
  g.fillStyle = '#360002';
  g.fillRect(0, 0, w, h);
  // lighter vertical bands
  g.fillStyle = 'rgba(110,8,6,.32)';
  for (let i = 0; i < 18; i++) {
    const x = rr(0, w),
      y = rr(0, h),
      bw = rr(4, 26) * u,
      bh = rr(40, 160) * u;
    wrapY(g, h, o => g.fillRect(x, y + o, bw, bh));
  }
  g.strokeStyle = '#080000';
  g.lineCap = 'square';
  for (let i = 0; i < 70; i++) {
    // clusters of parallel vertical wires stepping sideways once at 45°
    const x = rr(-10, w),
      y = rr(0, h),
      len = rr(30, 160) * u,
      n = ri(1, 6),
      lw = rr(0.35, 0.8) * u,
      sp = lw + rr(0.6, 1.8) * u,
      a = len * rr(0.2, 0.7),
      dj = rr(-10, 10) * u;
    g.lineWidth = lw;
    wrapY(g, h, o => {
      g.beginPath();
      for (let j = 0; j < n; j++) {
        const xx = x + j * sp;
        g.moveTo(xx, y + o);
        g.lineTo(xx, y + a + o);
        g.lineTo(xx + dj, y + a + Math.abs(dj) + o);
        g.lineTo(xx + dj, y + len + o);
      }
      g.stroke();
    });
  }
  // long diagonal bundles crossing into big X and V shapes
  for (let i = 0; i < 5; i++) {
    const x = rr(0, w),
      y = rr(0, h),
      l = rr(40, 110) * u,
      s = i % 2 ? 1 : -1,
      lw = rr(0.4, 0.9) * u;
    g.lineWidth = lw;
    wrapY(g, h, o => {
      g.beginPath();
      for (let j = 0; j < 4; j++) {
        g.moveTo(x + j * 2.2 * u, y + o);
        g.lineTo(x + j * 2.2 * u + s * l, y + l + o);
      }
      g.stroke();
    });
  }
  g.fillStyle = '#080000';
  for (let i = 0; i < 14; i++) {
    const x = rr(0, w),
      y = rr(0, h),
      bw = rr(1.5, 6) * u,
      bh = rr(10, 50) * u;
    wrapY(g, h, o => g.fillRect(x, y + o, bw, bh));
  }
  // the smear of a quarter-screen-per-frame scroll
  const [c2, g2] = mk(w, h);
  g2.drawImage(c, 0, 0);
  [
    [0.035, 0.4],
    [0.07, 0.22],
  ].forEach(([d, a]) => {
    g2.globalAlpha = a;
    const dy = Math.round(d * h * 0.5);
    g2.drawImage(c, 0, dy);
    g2.drawImage(c, 0, dy - h);
  });
  g2.globalAlpha = 1;
  // ▼▲ pairs pointing at each other, solid black: they ride the scroll but read crisp
  for (let i = 0; i < 3; i++) {
    const x = rr(0.25, 0.75) * w,
      y = (i / 3 + rr(0, 0.1)) * h,
      s = rr(9, 12) * u,
      x2 = x + rr(-25, 25) * u,
      y2 = y + s * rr(6, 10);
    wrapY(g2, h, o => {
      tri(g2, x, y + o, s, false, '#030000');
      tri(g2, x2, y2 + o, s, true, '#030000');
    });
  }
  return c2;
}

// v4-S34b, read off the frames
const DIG = [
    '042253556807221779130792222468063049',
    '265067412428659248513068515212684151',
    '695365485221597542562569523487102851',
    '895630215796580129763365469215057195',
    '636951739654674120156489264956872036',
  ],
  TC = [
    ['25:86:47', '94:15:30'],
    ['30:94:15', '58:67:22'],
    ['22:58:67', '16:09:41'],
    ['41:16:09', '74:10:22'],
    ['65:38:61', '86:47:25'],
  ],
  RED = { bg: '#480000', dk: '#100000', mid: '#a00c08', hi: '#e01a12' },
  ORG = { bg: '#7a2804', dk: '#240800', mid: '#b8500c', hi: '#e8782a' };

/* Two screens from the intrusion sequences:
   - 'path' (v4-S34b): INTRUDER TRACE PATH. The orange overlay is on for 1 anime frame and off for 1 (12 Hz); each
     flash shows the next timecode pair from a fixed cycle of five (0.42 s round). The maze under it jumps a quarter
     screen every anime frame.
   - 'montage' (v4-S27a) chained in front of it: a different dense red board every anime frame for about a second,
     a last burst (the legible red hex dump, then noise, then one orange board), then the trace path. A shorter
     montage burst cuts in again later, as a second trace pass. */
EV('trace', { tv: 1.8, eoe: 2, rb: 1 }, 'battle', () => {
  // ?v=montage|path pins the variant for test captures
  const pin = new URLSearchParams(location.search).get('v'),
    v = ['montage', 'path'].includes(pin) ? pin : chance(0.6) ? 'montage' : 'path',
    // texU: the texture unit for a screen-shaped texture w×h. On a portrait screen one 160th of the width made the
    // boards sparse and their parts tiny (a narrow strip of a landscape board, stretched down the height); this unit
    // keeps a 16:9 screen's area in u², so the screen holds as much, as large, as in landscape
    texU = (w, h) => (W < H ? Math.sqrt(w * h) / 120 : undefined),
    tw = clamp(Math.round(W * 0.5), 160, 800),
    th = Math.max(90, Math.round((tw * H) / W)),
    maze = mazeTile(tw, th * 2, texU(tw, th)),
    once = mkOnce();
  let mont = [],
    fin = [],
    // [start, end) of montage bursts
    bursts = [];
  if (v === 'montage') {
    const mw = clamp(Math.round(W * 0.4), 120, 560),
      mh = Math.max(68, Math.round((mw * H) / W));
    mont = Array.from({ length: 8 }, (_, i) => montageTex(mw, mh, ['pcb', 'bars', 'tri'][i % 3], RED, texU(mw, mh)));
    // the hex dump is the one legible frame, so it is drawn at up to 1280 px wide, not at montage size
    const hw = clamp(Math.round(W), 320, 1280),
      [hc, hg] = mk(hw, Math.max(120, Math.round((hw * H) / W)));
    hexPage(hg, hc.width, hc.height, ri(0x20, 0x7ff) * 16);
    fin = [hc, montageTex(mw, mh, 'noise', RED), montageTex(mw, mh, 'pcb', ORG, texU(mw, mh))];
    const b2 = rr(5.2, 6.2);
    bursts = [
      [0, 1.0, 0],
      [b2, b2 + 0.5, 1],
    ];
  }
  const sd = rr(0, 99);
  function montage(lt, b) {
    const t = lt - b[0],
      f = Math.floor(t * 24),
      left = Math.floor((b[1] - lt) * 24);
    // the last frames of the burst: hex dump (1 af), noise (2 af), one orange board (1 af)
    let img;
    if (left < 4) img = fin[left === 3 ? 0 : left === 0 ? 2 : 1];
    else {
      const k = mont.length,
        a = Math.floor(hash(f * 3.17 + sd + b[2] * 50) * k),
        p = Math.floor(hash((f - 1) * 3.17 + sd + b[2] * 50) * k);
      img = mont[a === p ? (a + 1) % k : a];
    }
    X.drawImage(img, 0, 0, W, H);
  }
  return {
    dur: 10,
    variant: v,
    draw(lt) {
      const b = bursts.find(q => lt >= q[0] && lt < q[1]);
      if (b) {
        once('m' + b[2], true, () => sfx('stat'));
        montage(lt, b);
        return;
      }
      const f = Math.floor(lt * 24),
        py = ((f * 0.25 * H) % (2 * H)) - 2 * H;
      X.drawImage(maze, 0, py, W, 2 * H);
      X.drawImage(maze, 0, py + 2 * H, W, 2 * H);
      once('p' + bursts.filter(q => lt >= q[1]).length, true, () => sfx('lock'));
      // the timecode counters: one tally click every other round of the five pairs
      once('c' + Math.floor(lt / 0.84), true, () => chatS('blip', 1600));
      if (f % 2) return;
      const col = CEL() ? '#ec6a3a' : A('a'),
        pair = TC[Math.floor(lt * 12) % 5];
      const hf = FB(44, 800),
        hw = MW('INTRUDER TRACE PATH', hf) * 0.88 + 34;
      // where the timecodes start, in the 1600×900 design space
      let tx = 1160,
        ty = 690;
      if (W < H) {
        // portrait: letterboxing the 1600×900 overlay left it a tiny strip, so the design space is only as wide as
        // the title and the digit block (it fills the width) and as tall as the screen; the timecodes keep to the
        // lower right corner, starting where the widest of them still fits
        const tf = FB(86, 700),
          cw = Math.max(...TC.flat().map(q => MW(q, tf))) * 0.86,
          dw = Math.max(70 + hw, 84 + Math.max(...DIG.map(q => MW(q, FT(24)))) * 1.12) + 60,
          s = W / dw;
        X.save();
        X.scale(s, s);
        tx = dw - 60 - cw;
        ty = H / s - 210;
      } else DS();
      X.strokeStyle = col;
      X.lineWidth = 3.5;
      X.beginPath();
      if (X.roundRect) X.roundRect(70, 86, hw, 62, 9);
      else X.rect(70, 86, hw, 62);
      X.stroke();
      T('INTRUDER TRACE PATH', 87, 119, hf, col, 'left', 'middle', 0.88);
      DIG.forEach((s, i) => T(s, 84, 182 + i * 31, FT(24), col, 'left', 'middle', 1.12));
      T(pair[0], tx, ty, FB(86, 700), col, 'left', 'middle', 0.86);
      T(pair[1], tx, ty + 94, FB(86, 700), col, 'left', 'middle', 0.86);
      X.restore();
    },
  };
});
