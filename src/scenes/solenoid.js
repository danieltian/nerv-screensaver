import { H, W, X } from '../core/canvas.js';
import { chance, clamp, mkOnce, quant, rr } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, MW, T } from '../core/type.js';
import { DS, FR, L } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// Solenoid graph pattern A+ / A- (v4-S55): two tall panels side by side, each a thick ribbon helix of parallel
// double-line strands (green for the pilot, mirrored red for the entry plug), the field ruler between them.
// Strands are added (≈10 → 20 in 0.5 s) with a slight phase twist on every anime frame; the label blocks type in.
const PH = 900,
  OM = (Math.PI * 1.08) / PH, // a little over half a turn down the panel: the S-curve
  RAD = 250,
  DPH = 0.1, // phase step between strands
  GAP = 6;
// the strand drawn once (two parallel lines and the centre line that carries the ties); strand j is the same curve
// moved vertically, since a phase shift of a vertical sine is a vertical translation
function strand() {
  const pts = [];
  for (let y = -700; y <= PH + 700; y += 6) pts.push([Math.cos(y * OM) * RAD, y]);
  const two = new Path2D(),
    mid = new Path2D();
  for (const s of [-1, 1])
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)],
        b = pts[Math.min(pts.length - 1, i + 1)],
        dx = b[0] - a[0],
        dy = b[1] - a[1],
        l = Math.hypot(dx, dy) || 1,
        x = p[0] - (dy / l) * GAP * 0.5 * s,
        y = p[1] + (dx / l) * GAP * 0.5 * s;
      i ? two.lineTo(x, y) : two.moveTo(x, y);
    });
  pts.forEach((p, i) => (i ? mid.lineTo(p[0], p[1]) : mid.moveTo(p[0], p[1])));
  return [two, mid];
}
const LABS = [
  ['SELF-CONSCIOUSNESS PATTERN', 'F.A. : A10-A13', 'M.N. : P10-P19', 'S.C. : 0.0094', 'D.S. : NORMAL'],
  ['SELF-CONSCIOUSNESS PATTERN', 'F.A. : A10-A13', 'I.R. : 3.0074'],
  ['SELF-CONSCIOUSNESS PATTERN', 'F.A. : A14-A19', 'M.N. : P20-P26', 'S.C. : 0.0371'],
];

EV('solenoid', { tv: 1.8, eoe: 1.5, rb: 1.1 }, 'plan', () => {
  const [two, mid] = strand(),
    once = mkOnce(),
    ph0 = rr(-0.3, 0.3),
    tw = rr(0.004, 0.009) * (chance(0.5) ? -1 : 1),
    // label lines start typing one after another
    t0 = LABS.map((l, b) => l.map((_, i) => 0.25 + b * 0.35 + i * rr(0.45, 0.7)));
  // orange "+" markers behind the ribbon
  const markers = x0 => {
    X.strokeStyle = A('a', 0.75);
    X.lineWidth = 2;
    for (let c = 0; c < 4; c++)
      for (let r = 0; r < 6; r++) {
        const x = x0 + 80 + c * 170,
          y = 70 + r * 152;
        L(x - 9, y, x + 9, y);
        L(x, y - 9, x, y + 9);
      }
  };
  // one panel's ribbon, into context g (in design units)
  const ribbon = (g, x0, col, mir, n, af) => {
    g.save();
    g.beginPath();
    g.rect(x0, 0, 690, PH);
    g.clip();
    g.translate(x0 + 345, 0);
    if (mir) g.scale(-1, 1);
    g.strokeStyle = col;
    const crawl = -af * 3;
    for (let j = 0; j < n; j++) {
      g.save();
      // the ribbon is centred on the panel; each strand a phase step further, all twisting a little per frame
      g.translate(0, -(((j - 10) * DPH + ph0 + af * tw) / OM));
      g.lineWidth = 1.5;
      g.stroke(two);
      g.lineWidth = GAP;
      g.setLineDash([1.5, 13]);
      g.lineDashOffset = crawl + j * 4;
      g.stroke(mid);
      g.setLineDash([]);
      g.restore();
    }
    g.restore();
  };
  /* The ribbons change once an anime frame (twist, crawl and strand count all step on the anime-frame grid), but
     they were stroked again on every display frame: up to 104 long strokes, half of them dashed, which held the
     scene near 55 fps on a 2× display. They are now drawn into a layer of their own once an anime frame, at no more
     than one pixel per design unit, and that layer is copied on the frames between. */
  const lay = document.createElement('canvas');
  let layKey = '';
  // brings the layer up to date (1600 × PH design units, both panels as landscape places them) and returns it
  const layer = (n, af) => {
    const k = Math.min(1, X.getTransform().a),
      w = Math.ceil(1600 * k),
      h = Math.ceil(PH * k),
      key = [af, n, w, h].join('|');
    if (key !== layKey) {
      if (lay.width !== w || lay.height !== h) {
        lay.width = w;
        lay.height = h;
      }
      const g = lay.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, w, h);
      g.setTransform(k, 0, 0, k, 0, 0);
      ribbon(g, 0, '#58d890', false, n, af);
      ribbon(g, 910, '#d01410', true, n, af);
      layKey = key;
    }
    return lay;
  };
  // a label block: each line a solid bar of the panel colour with dark text typing in
  const block = (b, x, y, fs, col, lt) => {
    if (W < H) fs *= 1.3; // portrait: the stacked panels are smaller on screen, so their small type is enlarged
    LABS[b].forEach((s, i) => {
      if (lt < t0[b][i]) return;
      const k = Math.min(s.length, Math.floor((lt - t0[b][i]) * 36)),
        f = FC(fs, 700),
        w = (i ? MW(s, f) : MW(LABS[b][0], f)) + fs * 0.9,
        yy = y + i * fs * 1.25;
      once(`t${b}.${i}`, true, () => chatS('type'));
      FR(x, yy, w, fs * 1.2, col);
      T(s.slice(0, k), x + fs * 0.45, yy + fs * 0.62, f, '#041008', 'left', 'middle');
    });
  };
  // field ruler between the panels (design x 694 … 906): an orange tick line on each side, the scale between
  const ruler = o => {
    X.strokeStyle = o;
    X.fillStyle = o;
    X.lineWidth = 2;
    for (const [x, d] of [
      [716, -1],
      [884, 1],
    ]) {
      L(x, 0, x, PH);
      for (let y = 10; y < PH; y += 22) L(x, y, x - d * (y % 110 === 10 ? 12 : 6), y);
    }
    const cf = FB(22, 800),
      mx = 800;
    T('-100', mx - 36, 30, cf, o, 'center', 'middle');
    T('+100', mx + 36, 52, cf, o, 'center', 'middle');
    L(mx - 12, 41, mx + 12, 41);
    L(mx, 29, mx, 53);
    T('FIELD', mx, 118, FB(24, 800), o, 'center', 'middle', 0.9);
    T('NEGATIVE', mx, 146, FB(24, 800), o, 'center', 'middle', 0.9);
    T('±0', mx - 30, 440, cf, o, 'center', 'middle');
    T('±0', mx + 30, 462, cf, o, 'center', 'middle');
    L(mx - 12, 451, mx + 12, 451);
    L(mx, 439, mx, 463);
    // ⊣ ⊢ brackets at zero on the two tick lines
    L(716 - 22, 451, 716, 451);
    L(716 - 22, 437, 716 - 22, 465);
    L(884, 451, 884 + 22, 451);
    L(884 + 22, 437, 884 + 22, 465);
    T('FIELD', mx, 756, FB(24, 800), o, 'center', 'middle', 0.9);
    T('POSITIVE', mx, 784, FB(24, 800), o, 'center', 'middle', 0.9);
    T('+100', mx - 36, 850, cf, o, 'center', 'middle');
    T('-100', mx + 36, 872, cf, o, 'center', 'middle');
    L(mx - 12, 861, mx + 12, 861);
    L(mx, 849, mx, 873);
  };
  // a panel's title on black, over the ribbon
  const title = (x, sgn, obj, o) => {
    const tf = FB(34, 900),
      w = MW('SOLENOID GRAPH PATTERN A', tf) * 0.86;
    FR(x, 0, w + 46, 96, '#000');
    T('SOLENOID GRAPH PATTERN A', x + 14, 30, tf, o, 'left', 'middle', 0.86);
    T(sgn, x + 18 + w, 18, FB(22, 900), o, 'left', 'middle');
    T(obj, x + 14, 70, FB(22, 800), o, 'left', 'middle', 0.9);
  };
  /* portrait (a phone held upright): side by side, the panels shrank to a strip across the middle, so they are
     stacked, zig-zag, in a design space 910 × 1800: the pilot's panel with the ruler on its right, then the ruler
     again with the entry plug's panel on its right, each panel beside the ruler as in landscape. The second row is
     the landscape design moved left by 694 and down a panel; both rows cut their ribbon from the one layer. */
  function portrait(lt, n, af, o) {
    const s = Math.min(W / 910, H / (2 * PH));
    X.save();
    X.translate((W - 910 * s) / 2, (H - 2 * PH * s) / 2);
    X.scale(s, s);
    const lay = layer(n, af), // after the scale: the layer's resolution follows it
      k = lay.width / 1600;
    markers(0);
    X.drawImage(lay, 0, 0, 690 * k, lay.height, 0, 0, 690, PH);
    ruler(o);
    title(0, '+', 'OBJECT: EVA-01 PILOT', o);
    block(0, 10, 200, 18, '#58d890', lt);
    block(1, 330, 800, 15, '#58d890', lt);
    X.translate(-694, PH);
    markers(910);
    X.drawImage(lay, 910 * k, 0, 690 * k, lay.height, 910, 0, 690, PH);
    ruler(o);
    title(910, '-', 'OBJECT: EVA-01 ENTRY PLUG', o);
    block(2, 960, 510, 18, '#d01410', lt);
    X.restore();
  }
  return {
    dur: 11,
    draw(lt) {
      FR(0, 0, W, H, '#000');
      once('c', true, () => sfx('chatter'));
      const af = Math.floor(lt * 24),
        lq = quant(lt, 24),
        // ≈10 → 20 strands in the first half second, then a few more as the shot holds
        n = Math.round(10 + clamp(lq / 0.5, 0, 1) * 10 + clamp((lq - 0.5) / 4, 0, 1) * 6),
        o = A('a');
      once('n', lq > 0.5, () => sfx('relay'));
      if (W < H) return portrait(lt, n, af, o);
      DS();
      markers(0);
      markers(910);
      X.drawImage(layer(n, af), 0, 0, 1600, PH);
      ruler(o);
      title(0, '+', 'OBJECT: EVA-01 PILOT', o);
      title(910, '-', 'OBJECT: EVA-01 ENTRY PLUG', o);
      block(0, 10, 200, 18, '#58d890', lt);
      block(1, 330, 800, 15, '#58d890', lt);
      block(2, 960, 510, 18, '#d01410', lt);
      X.restore();
    },
  };
});
