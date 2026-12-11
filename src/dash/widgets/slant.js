import { X } from '../../core/canvas.js';
import { chance, clamp, hash, lerp, pad, pick, rr } from '../../core/util.js';
import { A, CEL } from '../../core/era.js';
import { FB, MW, T } from '../../core/type.js';
import { chatS } from '../../audio/sfx.js';
import { def } from '../widget.js';

/* --- the orange circuit slot board, "circuit disconnect" (v1-S10, v3-S07, v4-S03–S04, v4-S11c) ---
   Also drawn full-screen by scenes/slots.js, which imports slotBoard from here.
   Board units are 1600×900, the 16:9 framing of v1 (the 4:3 cel stretched, so v4's 45° block reads as ~34°).
   Every trace is the same Z, translated by TAU per row: in from the left edge, down-right along the slot axis,
   across under the staircase, down-right once more and out. Translated copies never cross. The 45° block of slots
   (00125–00138) sits on the diagonals and the staircase (00223–00240) on the horizontals: the slots are inline
   parts of their traces, so a broken slot leaves a real gap in the wire. */
export const BW = 1600,
  BH = 900;
const AN = 0.6,
  CO = Math.cos(AN),
  SI = Math.sin(AN),
  TAU = [-56, 49.6],
  AF = 1 / 24,
  // sampled from v1-S10 / v4-S03 (1080p frames)
  C = {
    b0: '#a84a0b',
    b1: '#953c0a',
    wire: '#4e1702',
    via: '#2e0c02',
    slot: '#170603',
    cut: '#380603',
    cutE: '#200402',
    lab: '#70f78c',
    yel: '#f0c040',
  },
  // break bursts (start offset, then intervals in s): v4-S03 (first shot), v4-S11c (second shot, 25/20/13 vf), then
  // a final rush at the 1–2 af rate v3-S07 ends on
  BURSTS = [
    [0, [0.38, 0.12, 0.25, 0.13, 0.12, 0.1, 0.09, 0.08, 0.07, 0.06, 0.06]],
    [2.9, [0.52, 0.42, 0.27, 0.2, 0.15, 0.12, 0.1, 0.08, 0.08, 0.06]],
    [5.6, [0.3, 0.15, 0.1, 0.08, 0.08, 0.06, 0.06, 0.06, 0.04, 0.04, 0.04]],
  ];

function mkRun(pts) {
  const seg = [];
  let s = 0;
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i][0] - pts[i - 1][0],
      dy = pts[i][1] - pts[i - 1][1],
      l = Math.hypot(dx, dy) || 1e-6;
    seg.push({ x: pts[i - 1][0], y: pts[i - 1][1], ux: dx / l, uy: dy / l, l, s });
    s += l;
  }
  return { pts, seg, len: s, kinks: [] };
}
// point at arclength s on a polyline (c = cumulative lengths), and the piece of it between arclengths a and b
function at(pts, c, s) {
  let i = 1;
  while (i < pts.length - 1 && c[i] < s) i++;
  const f = (s - c[i - 1]) / (c[i] - c[i - 1] || 1);
  return [lerp(pts[i - 1][0], pts[i][0], f), lerp(pts[i - 1][1], pts[i][1], f)];
}
function sub(pts, c, a, b) {
  const o = [at(pts, c, a)];
  for (let i = 1; i < pts.length - 1; i++) if (c[i] > a && c[i] < b) o.push(pts[i]);
  o.push(at(pts, c, b));
  return o;
}

// vis = the part of the board on screen [x0, y0, x1, y1]; only slots in it take part in the break schedule
export function slotBoard(vis = [0, 0, BW, BH]) {
  const runs = [],
    slots = [],
    vias = [],
    L = 720,
    JL = 130,
    S2 = 186,
    SL = 292,
    ST = 37,
    DL = 215,
    DT = 50,
    E0 = 300;
  const via = (p, a) => vias.push([p[0], p[1], a]);
  for (let q = -2; q <= 49; q++) {
    const k = q / 2,
      main = q % 2 === 0, // fillers run about half a row between the main traces, in the gaps between the slots
      L1 = main ? L : L + rr(-22, 22),
      kk = main ? k : k + rr(-0.1, 0.1),
      p2 = [1343 + TAU[0] * kk, 47 + TAU[1] * kk],
      p1 = [p2[0] - L1 * CO, p2[1] - L1 * SI],
      j1 = [1850 + TAU[0] * kk, p2[1]],
      j2 = [j1[0] + JL * CO, j1[1] + JL * SI],
      pts = [[-80, p1[1]], p1, p2, j1, j2, [BW + 80, j2[1]]],
      c = [0];
    for (let i = 1; i < pts.length; i++)
      c.push(c[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    via(at(pts, c, c[2] - rr(28, 70)), AN);
    if (chance(0.5)) via(at(pts, c, c[1] - rr(30, 90)), 0);
    if (!main) {
      runs.push(mkRun(pts));
      continue;
    }
    // the diagonal pairs sit side by side at one height (00128 | 00129): alternate rows sit 88 further up the diagonal
    const od = ((k % 2) + 2) % 2,
      sD = c[2] - (E0 + od * 88),
      sS = c[2] + S2 + od * 134,
      dl = 122 + k,
      sl = 223 + k,
      cuts = [
        [sD, DL, AN, DT, dl >= 125 && dl <= 138 ? pad(dl, 5) : null],
        [sS, SL, 0, ST, sl >= 223 && sl <= 240 ? pad(sl, 5) : null],
      ];
    let s0 = 0,
      prev = null;
    for (const [s, len, ang, th, lab] of cuts) {
      const r = mkRun(sub(pts, c, s0, s - len / 2));
      runs.push(r);
      if (prev) prev.right = r;
      const m = at(pts, c, s);
      prev = { cx: m[0], cy: m[1], ang, len, th, lab, left: r, right: null, t: Infinity, yel: false };
      prev.vis = m[0] > vis[0] + 20 && m[0] < vis[2] - 20 && m[1] > vis[1] + th && m[1] < vis[3] - th;
      slots.push(prev);
      s0 = s + len / 2;
    }
    prev.right = mkRun(sub(pts, c, s0, c[c.length - 1]));
    runs.push(prev.right);
  }
  // each slot gets a kink waiting on one of its leads (v1-S10: "a small Λ-shaped spike on the nearest trace")
  let kid = 0;
  for (const q of slots) {
    const w = q.th * 1.15,
      want = q.len * rr(0.15, 0.7);
    for (const side of chance(0.6) ? ['right', 'left'] : ['left', 'right']) {
      const r = q[side],
        gi = side === 'right' ? 0 : r.seg.length - 1,
        g = r.seg[gi],
        room = g.l - w / 2 - 70;
      if (room < w / 2 + 10) continue;
      const d = Math.min(room, Math.max(w / 2 + 10, want)),
        s = side === 'right' ? d : r.len - d;
      if (r.kinks.some(o => Math.abs(o.s - s) < (o.w + w) / 2 + 12)) continue;
      r.kinks.push({ g, s, w, amp: q.th * rr(0.45, 0.7), sine: chance(0.5), slot: q, id: kid++ });
      r.kinks.sort((a, b) => a.s - b.s);
      break;
    }
  }
  const live = slots.filter(q => q.vis),
    starts = [];
  let end = 0;
  // a fresh break order; the first burst starts at t0. The staircase goes first, the diagonal block joins later.
  function reset(t0) {
    for (const q of slots) {
      q.t = Infinity;
      q.yel = false;
      q.flick = chance(0.5);
      q.c0 = rr(-0.08, 0.08);
    }
    const rest = live.slice(),
      order = [],
      n = Math.max(Math.min(1, live.length), live.length - Math.max(2, Math.round(live.length * 0.14)));
    end = t0 + 5;
    while (rest.length) {
      // of a few random candidates take the one farthest from the last two breaks, so the damage spreads
      let best = null,
        bd = -1;
      for (let c = 0; c < 4; c++) {
        const q = pick(rest),
          d =
            order.slice(-2).reduce((m, o) => Math.min(m, Math.hypot(o.cx - q.cx, o.cy - q.cy)), 1e4) *
            (q.ang && order.length < 7 ? 0.2 : 1);
        if (d > bd) {
          bd = d;
          best = q;
        }
      }
      order.push(best);
      rest.splice(rest.indexOf(best), 1);
    }
    let i = 0;
    starts.length = 0;
    BURSTS.forEach(([b0, iv], bi) => {
      let t = t0 + b0,
        wantY = bi > 0;
      if (i < n) starts.push(Math.round(t * 24) / 24);
      for (let j = 0; j <= iv.length && i < n; j++) {
        const q = order[i++];
        q.t = Math.round(t * 24) / 24;
        end = q.t;
        // v1-S10 / v4-S03: one slot per shot is caught mid-cut, its digits flashing yellow
        if (wantY && j >= 3 && !q.ang && q.lab) wantY = !(q.yel = true);
        if (j < iv.length) t += chance(0.15) ? 0 : iv[j] * rr(0.8, 1.25);
      }
    });
  }
  function strokeRun(r, lt) {
    X.moveTo(r.pts[0][0], r.pts[0][1]);
    for (const g of r.seg) {
      for (const k of r.kinks) {
        if (k.g !== g || lt < k.slot.t + 3 * AF) continue;
        // once its slot has split the spike holds still (owner's request; the footage re-draws it every anime frame).
        // Each spike keeps its own height, place and, for about one in five, a dip the other way.
        const a = k.amp * (hash(k.id * 7.3) < 0.2 ? -0.7 : 1) * (0.8 + 0.4 * hash(k.id * 3.1)),
          s0 = k.s - g.s - k.w / 2 + (hash(k.id * 1.7) - 0.5) * k.w * 0.4;
        X.lineTo(g.x + g.ux * s0, g.y + g.uy * s0);
        for (let i = 1; i <= 12; i++) {
          const u = i / 12,
            al = s0 + u * k.w,
            o = a * (k.sine ? Math.sin(u * Math.PI * 2) : 1 - Math.abs(2 * u - 1));
          X.lineTo(g.x + g.ux * al + g.uy * o, g.y + g.uy * al - g.ux * o);
        }
      }
      X.lineTo(g.x + g.ux * g.l, g.y + g.uy * g.l);
    }
  }
  function drawSlot(q, lt, lab, font) {
    const p = Math.floor((lt - q.t) * 24), // anime frames since this slot started to go
      l = q.len,
      h = q.th;
    X.save();
    X.translate(q.cx, q.cy);
    X.rotate(q.ang);
    if (p < 3) {
      // label off, (sometimes) back on for one frame, off, then the split (v4-S03 frame by frame)
      FR0(-l / 2, -h / 2, l, h, C.slot);
      const yel = q.yel && p >= -2 && p < 0;
      if (yel) FR0(-l / 2, -h / 2, l * 0.42, h, C.cut);
      if (q.lab && lab && (p < 0 || (p === 1 && q.flick))) {
        const x0 = -l / 2 + l * 0.1;
        if (yel) {
          T(q.lab.slice(0, 3), x0, 1, font, lab, 'left', 'middle');
          T(q.lab.slice(3), x0 + MW(q.lab.slice(0, 3), font), 1, font, C.yel, 'left', 'middle');
        } else T(q.lab, x0, 1, font, lab, 'left', 'middle');
      }
    } else {
      // two dark-maroon halves, plug and socket, sliding apart on the cel grid
      const tau = (p - 3) / 24,
        g = l * (0.14 + 0.3 * (1 - Math.exp(-tau / 0.9))),
        hh = h * 0.92,
        n = h * 0.34,
        m = q.c0 * l,
        a1 = m - g / 2,
        a0 = a1 - l * 0.47,
        b0 = m + g / 2,
        b1 = b0 + l * 0.42;
      X.beginPath();
      X.moveTo(a0, -hh / 2);
      X.lineTo(a1, -hh / 2);
      X.lineTo(a1, -n / 2);
      X.lineTo(a1 - n, -n / 2);
      X.lineTo(a1 - n, n / 2);
      X.lineTo(a1, n / 2);
      X.lineTo(a1, hh / 2);
      X.lineTo(a0, hh / 2);
      X.closePath();
      X.moveTo(b0, -hh / 2);
      X.lineTo(b1, -hh / 2);
      X.lineTo(b1, hh / 2);
      X.lineTo(b0, hh / 2);
      X.lineTo(b0, n / 2);
      X.lineTo(b0 - n * 0.9, n / 2);
      X.lineTo(b0 - n * 0.9, -n / 2);
      X.lineTo(b0, -n / 2);
      X.closePath();
      X.fillStyle = C.cut;
      X.fill();
      X.strokeStyle = C.cutE;
      X.lineWidth = 2;
      X.stroke();
    }
    X.restore();
  }
  return {
    get end() {
      return end;
    },
    reset,
    // breaks and bursts under way by board time lt
    count: lt => live.reduce((a, q) => a + (lt >= q.t), 0),
    bursts: lt => starts.reduce((a, t) => a + (lt >= t), 0),
    // draw in board units (the caller sets the transform); minPx: smallest label size worth drawing, in board units
    draw(lt, minPx = 0) {
      const gr = X.createLinearGradient(0, 0, 0, BH);
      gr.addColorStop(0, C.b0);
      gr.addColorStop(1, C.b1);
      FR0(-BW, -BH, BW * 3, BH * 3, gr);
      X.strokeStyle = C.wire;
      X.lineWidth = 2.6;
      X.lineJoin = 'miter';
      X.beginPath();
      for (const r of runs) strokeRun(r, lt);
      X.stroke();
      X.fillStyle = C.via;
      for (const [x, y, a] of vias) {
        X.save();
        X.translate(x, y);
        X.rotate(a);
        X.fillRect(-9, -5.5, 18, 11);
        X.restore();
      }
      const fs = ST * 0.62,
        lab = fs >= minPx ? (CEL() ? C.lab : A('g')) : null,
        font = FB(fs, 700);
      for (const q of slots) drawSlot(q, lt, lab, font);
    },
  };
}
function FR0(x, y, w, h, c) {
  X.fillStyle = c;
  X.fillRect(x, y, w, h);
}

// the monitor-wall version: a closer framing of the same board, its breaks looping with a fresh order
def('slant', { minW: 190, minH: 140, pref: 'any', w: 2, full: 1, era: { tv: 2, eoe: 1, rb: 0.4 } }, p => {
  // frames about 900×700 board units whatever the panel's shape, so the labels stay legible, but never past the wiring
  const ar = rr(800, 1000) * rr(600, 750),
    sc = (w, h) => Math.max(Math.sqrt((w * h) / ar), w / 1700, h / 1300),
    s0 = sc(p.cw, p.ch),
    hw = p.cw / 2 / s0,
    hh = p.ch / 2 / s0,
    fx = clamp(rr(650, 1000), hw - 80, BW + 80 - hw),
    fy = clamp(rr(380, 520), hh - 200, BH + 200 - hh),
    bd = slotBoard([fx - hw, fy - hh, fx + hw, fy + hh]);
  let t1 = null,
    n0 = 0;
  return {
    title: p.style === 'cel' ? '' : pick(['CIRCUIT DISCONNECT', '回線切断', 'BLOCK TRANSFER', 'LINE DISTRIBUTION']),
    draw(x, y, w, h, t) {
      if (t1 === null || t > bd.end + 1.8) {
        t1 = t;
        bd.reset(t + 0.9);
        n0 = 0;
      }
      const s = sc(w, h);
      X.save();
      X.beginPath();
      X.rect(x, y, w, h);
      X.clip();
      X.translate(x + w / 2, y + h / 2);
      X.scale(s, s);
      X.translate(-fx, -fy);
      bd.draw(t, 3 / s);
      X.restore();
      // one relay per burst, not per break
      const n = bd.bursts(t);
      if (n > n0) chatS('relay');
      n0 = n;
    },
  };
});
