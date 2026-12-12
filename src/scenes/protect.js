import { H, VM, W, X } from '../core/canvas.js';
import { CHIP, onLayer, putLayer, viewKey } from '../core/layer.js';
import { TAU, chance, hash, mkOnce, pad, pick, ri } from '../core/util.js';
import { FB, MW, T } from '../core/type.js';
import { FR, banner } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// v1-S31 / v2-S18 / v3-S22 / v4-S48: DANANG TYPE-B DEFENSE SCREEN / PROTECT NO. 666 in the footage; ours reads 696
// (owner's request, 2026-12-10). Nothing rotates. The picture holds, then once a second a dark ripple crosses the
// mint "696" field from left to right by sector groups, and the two counters blank their last two digits for one
// anime frame and step by one (223,231 → 230 …, 000,007 → 008 …). Inner rings shade olive at the top to red at the
// bottom; a static three-armed trefoil sits on top.
const OR = '#ff8a1a',
  MINT = '#5ce8a0',
  ARMS = [
    [0, 'BALTHASAR-2'],
    [(-2 * Math.PI) / 3, 'MELCHIOR-1'],
    [(2 * Math.PI) / 3, 'CASPER-3'],
  ],
  ROWS = ['CELEBRUM', 'CELEBELLUM', 'CALLOSUM', 'OBLONGATE'],
  RD = 425, // the black disc of inner rings
  B0 = 440, // first band of the glyph field
  BW = 92, // band width
  CH = 34; // half-height of the horizontal channel at 3 and 9 o'clock
const up = a => (Math.cos(a) < -1e-6 ? a + Math.PI : a);

EV('protect', { tv: 0.8, eoe: 3, rb: 0.7 }, 'plan', () => {
  const once = mkOnce(),
    since0 = pick([7, 7, ri(3, 60)]),
    cache = {};
  // geometry follows the window: centre, unit (the ring disc is ~47 % of the height) and the field's outer radius
  function geo() {
    const u = Math.min(H / 900, W / 1250),
      cx = W * 0.505,
      cy = H * 0.5,
      rmax = Math.hypot(W / 2 + 20, H / 2 + 20) / u + BW;
    return { u, cx, cy, rmax, nb: Math.ceil((rmax - B0) / BW) };
  }
  /* the mint "696" field, pre-rendered: glyphs laid along two lanes per band, pointing outwards in the upper half
     and inwards in the lower. It is the canvas's own pixels, under its root transform: the canvas may hold only part
     of the screen (core/canvas.js, the view), so only the glyphs on it are set, and a glyph magnified past CHIP is
     set as text rather than kept as a picture */
  function tiles(G) {
    const c = X.canvas,
      key = `${c.width}x${c.height}/${W}x${H}/${viewKey()}`;
    if (cache.key === key) return cache.c;
    // drawn into a cleared canvas, as new (setting its size clears it and its state)
    if (cache.c) cache.c.width = 0;
    onLayer(cache, () => fill(G));
    cache.key = key;
    return cache.c;
  }
  function fill(G) {
    const { u, cx, cy, rmax } = G,
      c = X.canvas,
      [d, , , dy, ex, ey] = VM,
      gs = Math.max(4, Math.round(40 * u * d)),
      font = `900 ${gs}px "Archivo","Arial Black",sans-serif`,
      big = gs > CHIP,
      // one small canvas per digit: the 6s at the ends of a group, the 9 in its middle
      [six, nine] = big
        ? []
        : ['6', '9'].map(n => {
            const gl = document.createElement('canvas');
            gl.width = Math.ceil(gs * 0.8);
            gl.height = Math.ceil(gs * 0.95);
            const gg = gl.getContext('2d');
            gg.font = font;
            gg.fillStyle = MINT;
            gg.textAlign = 'center';
            gg.textBaseline = 'middle';
            gg.fillText(n, gl.width / 2, gl.height * 0.54);
            return gl;
          }),
      gw = Math.ceil(gs * 0.8) / d,
      gh = Math.ceil(gs * 0.95) / d,
      // the part of the screen on the canvas
      x0 = -ex / d,
      y0 = -ey / dy,
      x1 = x0 + c.width / d,
      y1 = y0 + c.height / dy,
      put = (x, y, a, k) => {
        if (x < x0 - gh || y < y0 - gh || x > x1 + gh || y > y1 + gh) return;
        X.save();
        X.translate(x, y);
        X.rotate(a);
        if (big) {
          X.scale(1 / d, 1 / d);
          X.font = font;
          X.fillStyle = MINT;
          X.textAlign = 'center';
          X.textBaseline = 'middle';
          X.fillText(k === 1 ? '9' : '6', 0, gh * d * 0.04);
        } else X.drawImage(k === 1 ? nine : six, -gw / 2, -gh / 2, gw, gh);
        X.restore();
      };
    for (let r0 = B0; r0 < rmax; r0 += BW)
      [r0 + 25, r0 + 67].forEach((r, li) => {
        const step = 25 / r,
          gapH = Math.asin(Math.min(1, (CH + 16) / r)),
          gapV = Math.asin(Math.min(1, 30 / r));
        // groups of three glyphs with a one-glyph gap, the lanes of a band offset from each other
        for (let k = 0, a = li * step * 2; a < TAU; k++, a += step) {
          if (k % 4 === 3) continue;
          const d0 = Math.abs(Math.asin(Math.sin(a))),
            dV = Math.abs(Math.asin(Math.cos(a)));
          if (d0 < gapH || dV < gapV) continue;
          // the lower half turns its glyphs upright (pointing inwards): upside down, 696 would read 969
          put(cx + Math.cos(a) * r * u, cy + Math.sin(a) * r * u, up(a + Math.PI / 2), k % 4);
        }
      });
    // a few glyphs lie in the horizontal channel itself
    [-1, 1].forEach(sg => {
      for (let k = 0; k < 3; k++) put(cx + sg * (RD + 78 + k * 22) * u, cy, Math.PI / 2, k);
    });
  }
  return {
    dur: 13,
    cam: chance(0.4) ? 'ev' : null,
    draw(lt) {
      FR(0, 0, W, H, '#000');
      const G = geo(),
        { u, cx, cy, rmax, nb } = G,
        n = Math.floor(lt * 24),
        k = n % 24,
        ticks = Math.floor((n + 2) / 24),
        since = since0 + ticks,
        left = 223238 - since;
      once('c', true, () => sfx('chatter'));
      once('t' + ticks, ticks > 0, () => sfx('tick', false));
      // the once-a-second ripple: anime frames 10–20 of each second; groups (30° sectors × inner/outer bands)
      // go dark as a front crosses the screen from the left edge to the right (v4-S48), plus a random flicker
      // of sector groups (v3-S22)
      const cv = tiles(G),
        sweep = k >= 10 && k <= 20;
      if (sweep) once('s' + ticks, true, () => chatS('relay'));
      if (!sweep) putLayer(cv);
      else {
        const xf = -1.25 + (k - 10) * 0.25,
          ri0 = B0 * u,
          rm = (B0 + 2 * BW) * u,
          ro = rmax * u;
        X.save();
        X.beginPath();
        for (let s = 0; s < 12; s++)
          for (let q = 0; q < 2; q++) {
            const a0 = (s * TAU) / 12,
              a1 = a0 + TAU / 12,
              key = Math.cos(a0 + TAU / 24) * (q ? 1 : 0.45),
              gi = s * 2 + q;
            if ((key > xf - 0.5 && key <= xf) || hash(n * 13.1 + gi * 7.7) < 0.14) continue;
            const r0 = q ? rm : ri0,
              r1 = q ? ro : rm;
            X.moveTo(cx + Math.cos(a0) * r1, cy + Math.sin(a0) * r1);
            X.arc(cx, cy, r1, a0, a1);
            X.arc(cx, cy, r0, a1, a0, true);
            X.closePath();
          }
        X.clip();
        putLayer(cv);
        X.restore();
      }
      // band separators: thin olive double rings, broken at the channels, the channel walls running to the edges
      const og = X.createLinearGradient(0, cy - rmax * u, 0, cy + rmax * u);
      og.addColorStop(0, '#8e9a48');
      og.addColorStop(0.6, '#8a8a40');
      og.addColorStop(1, '#a8402a');
      X.strokeStyle = og;
      X.lineWidth = Math.max(1, 2 * u);
      X.beginPath();
      for (let b = 0; b <= nb; b++)
        [0, 5].forEach(d => {
          const r = (B0 + b * BW - 4 + d) * u,
            gh = Math.asin(Math.min(1, (CH * u) / r)),
            gv = Math.asin(Math.min(1, (14 * u) / r));
          [
            [gh, Math.PI / 2 - gv],
            [Math.PI / 2 + gv, Math.PI - gh],
            [Math.PI + gh, 1.5 * Math.PI - gv],
            [1.5 * Math.PI + gv, TAU - gh],
          ].forEach(([a0, a1]) => {
            X.moveTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r);
            X.arc(cx, cy, r, a0, a1);
          });
        });
      // channel walls, with keyhole bulges where they cross the first band
      [-1, 1].forEach(sg =>
        [-1, 1].forEach(sv =>
          [0, 5].forEach(d => {
            const y = cy + sv * (CH - d) * u,
              xa = cx + sg * (RD + 6) * u,
              kb = cx + sg * (B0 + BW + 10) * u,
              br = 16 * u;
            X.moveTo(xa, y);
            X.lineTo(kb - sg * br, y);
            X.arc(kb, y, br, sg > 0 ? Math.PI : 0, sg > 0 ? 0 : Math.PI, sv > 0 ? sg < 0 : sg > 0);
            X.lineTo(sg > 0 ? W + 10 : -10, y);
          })
        )
      );
      [-1, 1].forEach(sv =>
        [-1, 1].forEach(sg => {
          const x = cx + sg * 14 * u;
          X.moveTo(x, cy + sv * RD * u);
          X.lineTo(x, sv > 0 ? H + 10 : -10);
        })
      );
      X.stroke();
      // inner disc: concentric double rings, olive at the top through orange to red, red glow over the lower third
      X.fillStyle = '#000';
      X.beginPath();
      X.arc(cx, cy, RD * u, 0, TAU);
      X.fill();
      const rg = X.createRadialGradient(cx, cy + 330 * u, 10 * u, cx, cy + 330 * u, 360 * u);
      rg.addColorStop(0, 'rgba(150,24,12,.5)');
      rg.addColorStop(1, 'rgba(150,24,12,0)');
      X.fillStyle = rg;
      X.fillRect(cx - RD * u, cy, RD * 2 * u, RD * u);
      const ig = X.createLinearGradient(0, cy - RD * u, 0, cy + RD * u);
      ig.addColorStop(0, '#8c9a46');
      ig.addColorStop(0.45, '#9a8c3e');
      ig.addColorStop(0.72, '#b0582a');
      ig.addColorStop(1, '#c82618');
      X.strokeStyle = ig;
      X.lineWidth = Math.max(1, 2.2 * u);
      X.beginPath();
      for (let i = 0; i < 11; i++)
        [0, 5].forEach(d => {
          const r = (62 + i * 34 + d) * u;
          X.moveTo(cx + r, cy);
          X.arc(cx, cy, r, 0, TAU);
        });
      X.stroke();
      // the trefoil: three parallelogram arms with 60° ends, a header cell at the hub and four rows of names
      const k3 = Math.tan(Math.PI / 6),
        n0 = 70,
        n1 = 300,
        hw = 65,
        hd = 36;
      X.lineJoin = 'miter';
      ARMS.forEach(([a, name]) => {
        X.save();
        X.translate(cx, cy + 5 * u);
        X.rotate(a);
        X.scale(u, u);
        const ex = (c, y) => c - k3 * y;
        X.beginPath();
        X.moveTo(ex(n0, -hw), -hw);
        X.lineTo(ex(n1, -hw), -hw);
        X.lineTo(ex(n1, hw), hw);
        X.lineTo(ex(n0, hw), hw);
        X.closePath();
        X.fillStyle = 'rgba(0,0,0,.9)';
        X.fill();
        X.strokeStyle = OR;
        X.lineWidth = 2.6;
        X.stroke();
        X.beginPath();
        X.moveTo(ex(n0 + hd, -hw), -hw);
        X.lineTo(ex(n0 + hd, hw), hw);
        for (let r = 1; r < 4; r++) {
          const y = -hw + (r * 2 * hw) / 4;
          X.moveTo(ex(n0 + hd, y), y);
          X.lineTo(ex(n1, y), y);
        }
        const dv = n0 + hd + (n1 - n0 - hd) * 0.8;
        X.moveTo(ex(dv, -hw), -hw);
        X.lineTo(ex(dv, hw), hw);
        X.lineWidth = 1.8;
        X.stroke();
        ROWS.forEach((s, r) => {
          const y = -hw + ((r + 0.5) * 2 * hw) / 4,
            x = ex((n0 + hd + dv) / 2, y);
          X.save();
          X.translate(x, y);
          X.rotate(up(a) - a);
          T(s, 0, 1, FB(19, 800), OR, 'center', 'middle', 0.78);
          X.restore();
        });
        X.save();
        X.translate(ex(n0 + hd / 2, 0), 0);
        X.rotate(up(a - Math.PI / 3) - a);
        T(name, 0, 1, FB(15, 800), OR, 'center', 'middle', 0.8);
        X.restore();
        X.restore();
      });
      T('MAGI', cx, cy - 12 * u, FB(30 * u, 900), OR, 'center', 'middle', 0.9);
      T('01', cx, cy + 18 * u, FB(28 * u, 900), OR, 'center', 'middle', 0.9);
      T('ORIGINAL', cx, cy + 40 * u, FB(9 * u, 800), OR, 'center', 'middle', 0.85);
      // corner boxes, anchored to the corners, each flanked by two orange pills
      const bs = Math.min(W / 1600, H / 900),
        Wd = W / bs,
        Hd = H / bs,
        blank = k === 21,
        num = v => `${pad(Math.floor(v / 1000), 3)},${pad(v % 1000, 3)}`,
        cbox = (x, y, f) => {
          FR(x, y, 405, 118, 'rgba(26,6,0,.9)');
          X.strokeStyle = OR;
          X.lineWidth = 3.5;
          X.strokeRect(x, y, 405, 118);
          [x - 42, x + 422].forEach(px => {
            X.beginPath();
            X.roundRect(px, y + 2, 18, 114, 9);
            X.fillStyle = OR;
            X.fill();
          });
          f(x, y);
        },
        counter = (x, y, cap, v) => {
          X.strokeStyle = OR;
          X.lineWidth = 2;
          X.strokeRect(x + 12, y + 9, 381, 34);
          T(cap, x + 22, y + 27, FB(25, 800), OR, 'left', 'middle', 0.7);
          const s = num(v);
          T(blank ? s.slice(0, -2) : s, x + 24, y + 106, FB(64, 900), OR, 'left', 'alphabetic', 0.86);
          T('sec.', x + 390, y + 104, FB(34, 900), OR, 'right', 'alphabetic', 0.86);
        },
        // heavy condensed caption squeezed to the box width, as the cel lettering is
        fitT = (s, x, y, z, sx) => {
          const f = FB(z, 900),
            k = Math.min(sx, 372 / MW(s, f));
          T(s, x, y, f, OR, 'left', 'middle', k);
        },
        sub = (x, y) => {
          FR(x + 12, y + 84, 381, 2.5, OR);
          T('on MAGI-01 ORIGINAL', x + 390, y + 101, FB(21, 800), OR, 'right', 'middle', 0.78);
        };
      X.save();
      X.scale(bs, bs);
      cbox(85, 30, (x, y) => {
        fitT('DANANG TYPE-B DEFENSE SCREEN', x + 16, y + 50, 50, 0.62);
        sub(x, y);
      });
      cbox(Wd - 475, 30, (x, y) => counter(x, y, 'TIME REMAINING TO COLLAPSE', left));
      cbox(85, Hd - 155, (x, y) => {
        fitT('PROTECT  NO. 696', x + 18, y + 46, 62, 0.8);
        sub(x, y);
      });
      cbox(Wd - 475, Hd - 155, (x, y) => counter(x, y, 'TIME SINCE SCREEN RAISED', since));
      X.restore();
      if (lt > 11) {
        once('e', true, () => sfx('stamp'));
        banner(lt, '防壁維持', 'PROTECT 696 HOLDING // INTRUSION REPELLED', 'g', 11);
      }
    },
  };
});
