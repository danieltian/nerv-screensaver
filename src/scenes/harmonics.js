import { H, W, X } from '../core/canvas.js';
import { chance, clamp, cycle, hash, mkOnce, quant, rr } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, T } from '../core/type.js';
import { DS, FR, L, lbox, seven } from '../core/draw.js';
import { sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// Harmonics (v1-S43, v4-S02a, v4-S08, v4-S37). The bundle never travels: three flat-colour copies of one ribbon of
// ~16 phase-shifted strands slide apart and back together around a fixed core, then snap to one pale bundle.
const X0 = 60,
  UX = 148, // design px per axis unit: -5 at x 60, +5 at x 1540
  YT = 103,
  YB = 792,
  CY = 448,
  AMP = 252,
  NS = 15,
  DX = 0.22, // strand stagger in axis units
  GAP = 7; // the two lines of one strand
const ux = u => X0 + (u + 5) * UX;
// one strand: a flattened cosine, one period across the plot, plateau on the left (v1-S43)
const wave = u => {
  const k = 1.8;
  return Math.tanh(k * Math.cos(((u + 4.44) / 10) * Math.PI * 2)) / Math.tanh(k);
};
/* The whole bundle as ready-made paths, built once: all 15 strands' parallel line pairs in one Path2D, and their
   cross-ties as plain short segments, one Path2D per crawl phase (PH phases across the tie spacing). This used to be
   30 strokes per bundle, half of them dashed, redone every frame; dashing a long curve is slow to rasterise (the
   owner saw the scene stutter), so the ties are now explicit and a bundle is two strokes. */
const PH = 4;
function strandPaths() {
  const pts = [];
  for (let x = -520; x <= 1700; x += 5) {
    const u = (x - X0) / UX - 5;
    pts.push([x, CY - wave(u) * AMP]);
  }
  // the centre line by arc length
  const cum = [0];
  for (let i = 1; i < pts.length; i++)
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const len = cum[cum.length - 1];
  let seg = 0;
  const at = s => {
    if (s < cum[seg]) seg = 0;
    while (seg < pts.length - 2 && cum[seg + 1] < s) seg++;
    const a = pts[seg],
      b = pts[seg + 1],
      f = (s - cum[seg]) / (cum[seg + 1] - cum[seg] || 1);
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  };
  // the two lines of a strand: offsets of the centre line, thinned where it is nearly straight (the long plateaus):
  // a sample is dropped when the line through its neighbours passes within 0.3 units of it. Fewer vertices is most
  // of the saving, since the bundle is stroked up to four times a frame
  const keep = [0];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[keep[keep.length - 1]],
      b = pts[i + 1],
      p = pts[i],
      dx = b[0] - a[0],
      dy = b[1] - a[1],
      d = Math.abs(dy * (p[0] - a[0]) - dx * (p[1] - a[1])) / (Math.hypot(dx, dy) || 1);
    if (d > 0.3) keep.push(i);
  }
  keep.push(pts.length - 1);
  const one = new Path2D();
  for (const s of [-1, 1])
    keep.forEach((k, i) => {
      const p = pts[k],
        a = pts[Math.max(0, k - 1)],
        b = pts[Math.min(pts.length - 1, k + 1)],
        dx = b[0] - a[0],
        dy = b[1] - a[1],
        l = Math.hypot(dx, dy) || 1,
        x = p[0] - (dy / l) * GAP * 0.5 * s,
        y = p[1] + (dx / l) * GAP * 0.5 * s;
      i ? one.lineTo(x, y) : one.moveTo(x, y);
    });
  const two = new Path2D();
  for (let j = 0; j < NS; j++) two.addPath(one, new DOMMatrix().translate(j * DX * UX, 0));
  // ties: what setLineDash([on, period - on]) with lineDashOffset = phase + 5 j drew on strand j
  const ties = (on, period) =>
    Array.from({ length: PH }, (_, q) => {
      const P = new Path2D();
      for (let j = 0; j < NS; j++) {
        const o = ((((q * period) / PH + j * 5) % period) + period) % period,
          ox = j * DX * UX;
        seg = 0;
        for (let s = (period - o) % period; s < len; s += period) {
          const p0 = at(s),
            p1 = at(Math.min(len, s + on));
          P.moveTo(p0[0] + ox, p0[1]);
          P.lineTo(p1[0] + ox, p1[1] + (p1[0] === p0[0] && p1[1] === p0[1] ? 0.01 : 0));
        }
      }
      return P;
    });
  return [two, ties(1.4, 13.4), ties(0.1, 17.1)];
}
const TC = ['±0:14:12387', '±0:38:50909', '±0:01:97011', '±0:02:18875'],
  TC37 = ['+0:02:97011', '+0:14:12387', '+0:01:97011', '+0:02:12695', '+0:38:50909', '+0:02:18645', '+0:01:50911'];

EV('harmonics', { tv: 1.8, eoe: 1.2, rb: 1.4 }, 'plan', () => {
  const [two, tieA, tieN] = strandPaths(),
    rei = chance(0.35),
    once = mkOnce(),
    // v4-S08 then v4-S02a: diverge, hold, converge, pure magenta for ~0.2 s, then the hard switch to pale
    tD = rr(2.6, 3.2),
    tC0 = tD + rr(0.4, 0.8),
    tC1 = tC0 + rr(2.8, 3.4),
    tP = tC1 + 0.25,
    // v4-S37: the orange and blue bundles slide into phase with the pink one
    tM = rr(6.5, 7.5),
    OFF = rei ? rr(0.8, 1.1) : rr(0.6, 0.8);
  /* Even as two strokes a bundle, rasterising thousands of thin segments up to four times a frame held the scene
     near 35 fps on a 2× display. So the strands and each crawl phase of the ties are rasterised once, white, into
     masks covering the plot plus the bundles' sideways travel (in design units MX0 … MX0 + MW), at most 2048 px
     wide; each frame a bundle is its two masks tinted on a scratch canvas and blitted at its offset. */
  const MX0 = -180,
    MW = 1960,
    MY0 = YT + 5,
    MH = YB - YT - 5;
  let mk = null; // { k, strands, ties[q], nodes[q], tmp }
  const mask = (k, fn) => {
    const c = document.createElement('canvas');
    c.width = Math.ceil(MW * k);
    c.height = Math.ceil(MH * k);
    const g = c.getContext('2d');
    g.setTransform(k, 0, 0, k, -MX0 * k, -MY0 * k);
    g.strokeStyle = '#fff';
    fn(g);
    return c;
  };
  const masks = () => {
    // the pixels per design unit: portrait turns the plot a quarter-turn, where the scale is in b, not a
    const t = X.getTransform(),
      k = Math.min(t.b ? Math.hypot(t.a, t.b) : t.a, 2048 / MW);
    if (mk && Math.abs(mk.k - k) < 1e-3) return mk;
    const tmp = document.createElement('canvas');
    mk = {
      k,
      strands: mask(k, g => {
        g.lineWidth = 1.7;
        g.stroke(two);
      }),
      ties: [],
      nodes: [],
      tmp,
    };
    tmp.width = mk.strands.width;
    tmp.height = mk.strands.height;
    return mk;
  };
  const tieMask = (m, nodes, q) => {
    const arr = nodes ? m.nodes : m.ties;
    return (arr[q] ||= mask(m.k, g => {
      g.lineWidth = nodes ? 4 : GAP;
      g.lineCap = nodes ? 'round' : 'butt';
      g.stroke((nodes ? tieN : tieA)[q]);
    }));
  };
  // draw the whole bundle in one flat colour, shifted by `off` axis units
  const bundle = (off, col, lw, crawl, al = 1, nodes = false) => {
    // the cross-ties: short marks as wide as the strand, crawling along it on every field (v4-S02a)
    const per = nodes ? 17.1 : 13.4,
      q = Math.floor(((((crawl % per) + per) % per) / per) * PH) % PH;
    if (lw > 2.2) {
      // the opening's over-exposed white and its halo (2 anime frames): stroked directly
      X.globalAlpha = al;
      X.strokeStyle = col;
      X.save();
      X.translate(off * UX, 0);
      X.lineWidth = lw;
      X.stroke(two);
      X.lineWidth = nodes ? 4 : GAP;
      X.stroke((nodes ? tieN : tieA)[q]);
      X.restore();
      X.globalAlpha = 1;
      return;
    }
    const m = masks(),
      g = m.tmp.getContext('2d');
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, m.tmp.width, m.tmp.height);
    g.drawImage(m.strands, 0, 0);
    g.drawImage(tieMask(m, nodes, q), 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = col;
    g.fillRect(0, 0, m.tmp.width, m.tmp.height);
    g.globalCompositeOperation = 'source-over';
    X.globalAlpha = al;
    X.drawImage(m.tmp, MX0 + off * UX, MY0, MW, MH);
    X.globalAlpha = 1;
  };
  // the plot's rails along its top and bottom, and the ruler's ticks under it (design units)
  const rails = wc => {
    FR(0, YT, 1600, 5, wc);
    FR(0, YB, 1600, 5, wc);
    // ruler under the plot, -5 … 0 … +5
    X.strokeStyle = wc;
    X.lineWidth = 2;
    X.beginPath();
    for (let i = 0; i <= 50; i++) {
      const x = ux(-5 + i / 5);
      X.moveTo(x, 818);
      X.lineTo(x, 818 + (i % 5 ? 8 : 16));
    }
    X.stroke();
  };
  const rlab = i => (i > 0 ? '+' + i : String(i));
  // grid marks: 4×3 crosses, a dense ladder near -4.5, short dashes near +4.8
  const marks = () => {
    X.strokeStyle = rei ? 'rgba(200,200,200,.7)' : 'rgba(240,208,208,.75)';
    X.lineWidth = 2;
    for (const fx of [0.16, 0.395, 0.625, 0.855])
      for (const fy of [0.17, 0.48, 0.8]) {
        L(fx * 1600 - 11, fy * 900, fx * 1600 + 11, fy * 900);
        L(fx * 1600, fy * 900 - 11, fx * 1600, fy * 900 + 11);
      }
    X.lineWidth = 10;
    X.setLineDash([2, 3]);
    L(ux(-4.45), YT + 8, ux(-4.45), YB - 4);
    X.setLineDash([]);
    X.lineWidth = 2.5;
    for (let i = 0; i < 4; i++) {
      L(ux(4.72), 135 + i * 18, ux(4.88), 135 + i * 18);
      L(ux(4.72), 700 + i * 18, ux(4.88), 700 + i * 18);
    }
  };
  // the bundles (clipped to the plot)
  const bundles = lt => {
    X.save();
    X.beginPath();
    X.rect(0, YT + 5, 1600, YB - YT - 5);
    X.clip();
    const crawl = -quant(lt, 60) * 160;
    if (rei) {
      // v4-S37: redrawn on every anime frame with a small phase drift; copies step into phase
      const k = clamp(quant(lt, 24) / tM, 0, 1),
        off = OFF * (1 - k * k * (3 - 2 * k)),
        jit = (hash(Math.floor(lt * 24)) - 0.5) * 0.03;
      if (off > 0.01) {
        bundle(off + 0.06 + jit, '#a01020', 2, crawl, 0.8);
        bundle(off + jit, '#e08030', 1.6, crawl);
        bundle(-off + jit, '#3070e0', 1.6, crawl, 1, true);
      }
      bundle(jit, '#e070d0', 1.6, crawl);
      once('m', k >= 1, () => sfx('lock'));
    } else if (lt < 2 / 24) {
      // v4-S08: the screen opens on an over-exposed white bundle with a halo, for ~2 anime frames
      bundle(0, 'rgba(255,255,255,.25)', 12, crawl);
      bundle(0, '#fff', 2.5, crawl);
    } else if (lt < tP) {
      // copies step apart (v4-S08), then back together (v4-S02a), every 3 anime frames
      const q = quant(lt, 8),
        k = q < tD ? clamp(q / tD, 0, 1) : q < tC0 ? 1 : clamp(1 - (q - tC0) / (tC1 - tC0), 0, 1),
        off = OFF * k;
      if (off > 0.005) {
        bundle(off, '#b02020', 2, crawl, 0.6);
        bundle(-off, '#3070e0', 1.6, crawl);
      }
      bundle(0, '#c050c0', 1.6, crawl);
    } else {
      // the hard switch to pale pink-white: synchronised
      once('p', true, () => sfx('lock'));
      bundle(0, '#f0d8d8', 1.6, crawl);
    }
    X.restore();
  };
  // timecode: v4-S02a loops 4 fixed readings, one per anime frame; v4-S37 jumps every 2 anime frames
  const tcode = lt => [
    rei ? TC37[Math.floor(hash(Math.floor(lt * 12) * 1.7) * TC37.length)] : TC[cycle(lt, 24, 4)],
    rei ? '#f4f0ec' : '#d0b0b0',
  ];
  /* portrait (a phone held upright): a 16:9 plot fitted to the width was a thin strip, so the plot is turned a
     quarter-turn clockwise and the strands run down the tall frame (-5 at the top, the ruler on the left), in a
     design space 900 units wide whose height follows the window (1200 … 1800). The type stays upright: the timecode
     top right, Rei's labels top left, the ruler's numbers beside its ticks. The bundles' masks are the landscape
     ones, blitted through the turned transform */
  function portrait(lt) {
    const dh = clamp((900 * H) / W, 1200, 1800),
      s = Math.min(W / 900, H / dh),
      top = rei ? 226 : 110,
      kp = Math.min((dh - 24 - top) / 1600, 1.09),
      ox = 450 + 486 * kp, // landscape y 486 (the middle of the plot and its ruler) on the centre line
      wc = rei ? '#f0e0c8' : '#f0d0d0';
    X.save();
    X.translate((W - 900 * s) / 2, (H - dh * s) / 2);
    X.scale(s, s);
    X.save();
    // the quarter-turn as an exact matrix (rotate(π/2) leaves a 6e-17 cosine, which is not axis-aligned to the
    // canvas, so the clip and the mask blits would take the slow, anti-aliased paths)
    X.transform(0, kp, -kp, 0, ox, top);
    rails(wc);
    marks();
    bundles(lt);
    X.restore();
    for (let i = -5; i <= 5; i++) T(rlab(i), ox - 834 * kp - 8, top + ux(i) * kp, FB(28, 800), wc, 'right', 'middle');
    const [tc, tcc] = tcode(lt),
      tw = seven(tc.slice(1), 880, 22, 52, tcc, 'rgba(90,50,50,.12)', 'right');
    T(tc[0], 880 - tw - 8, 51, FB(44, 700), tcc, 'right', 'middle');
    if (rei) {
      lbox('EVA 01', 36, 22, 54, A('a'), false, 'left', '#000');
      T('SUBJECT:', 40, 134, FC(34, 700), A('a'), 'left', 'middle');
      T('REI AYANAMI', 38, 180, FB(52, 800), A('a'), 'left', 'middle', 0.88);
    }
    X.restore();
  }
  return {
    dur: 10,
    draw(lt) {
      FR(0, 0, W, H, '#000');
      if (W < H) {
        once('c', true, () => sfx('chatter'));
        return portrait(lt);
      }
      DS();
      once('c', true, () => sfx('chatter'));
      const wc = rei ? '#f0e0c8' : '#f0d0d0';
      rails(wc);
      for (let i = -5; i <= 5; i++) T(rlab(i), ux(i), 855, FB(22, 800), wc, 'center', 'middle');
      marks();
      bundles(lt);
      const [tc, tcc] = tcode(lt),
        tw = seven(tc.slice(1), 1592, 22, 40, tcc, 'rgba(90,50,50,.12)', 'right');
      T(tc[0], 1592 - tw - 6, 44, FB(34, 700), tcc, 'right', 'middle');
      if (rei) {
        lbox('EVA 01', 1236, 66, 46, A('a'), false, 'left', '#000');
        T('SUBJECT:', 1240, 160, FC(28, 700), A('a'), 'left', 'middle');
        T('REI AYANAMI', 1238, 198, FB(42, 800), A('a'), 'left', 'middle', 0.88);
      }
      X.restore();
    },
  };
});
