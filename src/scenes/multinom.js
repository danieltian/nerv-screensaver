import { H, W, X } from '../core/canvas.js';
import { R, chance, hash, mkOnce, pad, pick, ri, rr } from '../core/util.js';
import { FB, FC, FT, T } from '../core/type.js';
import { DS, FR, L } from '../core/draw.js';
import { sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// Multinominal analysis (v2-S07): two amber panels whose tables are swapped for whole new drawings every 1–2 anime
// frames (with the odd ~5-frame hold), and single-frame bursts of dark speckle noise over the data, 1–3 per second.
const DW = 700,
  DH = 540; // the data area of one panel, in design units
const AMB = '#a04c04', // deep amber #e8800f, drawn darker because the CRT glow lifts large fields
  // the type is near-black brown: the owner found the earlier dark orange (#6e2e02 digits, #4a1400 labels) blended
  // into the amber once the CRT glow had lifted it
  INK = '#1c0500',
  DIG = '#2a0900'; // the data digits
// portrait (W < H): side by side, the two panels came out a third of a phone's height; there they stack, in a
// 780 × 1600 design space, with A.D.2000 above A.D.2015
const PW = 780,
  PH = 1600,
  scaleNow = () => (W < H ? Math.min(W / PW, H / PH) : Math.min(W / 1600, H / 900));

EV('multinom', { tv: 1.8, eoe: 1.4, rb: 1 }, 'plan', () => {
  const once = mkOnce(),
    nzT = rr(5.5, 7),
    sd = rr(0, 99),
    // eight table drawings: the right column is dense, the left one sparse; each has its own line layout
    tabs = Array.from({ length: 8 }, () => {
      const rows = ri(20, 24),
        y0 = rr(0, 10);
      return {
        y0,
        gap: (DH - 40 - y0) / rows,
        r: Array.from({ length: rows }, () => `${pad(ri(0, 99))}.${ri(100, 999)}  ${ri(1000, 9999)} ${ri(100, 999)}`),
        l: Array.from({ length: rows }, () =>
          chance(0.3) ? `${pick(['A', 'B', 'C', 'D', 'E'])}-${ri(10, 99)}.${ri(0, 9)}` : ''
        ),
      };
    }),
    // hold schedule in anime frames: mostly 1–2, now and then ~5 (v2-S07: #190, #192, #194 held 5, #199 …)
    sched = [];
  for (let f = 0, k = 0; f < 24 * 40; k++) {
    const hd = chance(0.12) ? 5 : ri(1, 2);
    for (let i = 0; i < hd; i++) sched.push(k % tabs.length);
    f += hd;
  }
  // three noise cels (heavy ≈14 %, medium ≈6 %, heavy ≈10 % of the area), built once at screen resolution
  const s = scaleNow(),
    cw = Math.max(2, Math.round(DW * s)),
    ch = Math.max(2, Math.round(DH * s)),
    px = Math.max(1, Math.round(s * 2)),
    cels = [0.14, 0.06, 0.1].map(d => {
      const c = document.createElement('canvas');
      c.width = cw;
      c.height = ch;
      const g = c.getContext('2d');
      g.fillStyle = 'rgb(70,18,4)';
      for (let y = 0; y < ch; y += px)
        for (let x = 0; x < cw; x += px) {
          // speckle clumps: denser in patches
          const p = d * (0.4 + 1.2 * hash(Math.floor(x / (px * 18)) * 7.1 + Math.floor(y / (px * 14)) * 3.3 + d * 50));
          if (R() < p) g.fillRect(x, y, px, px);
        }
      return c;
    });
  return {
    dur: 11,
    draw(lt) {
      FR(0, 0, W, H, '#060511');
      once('c', true, () => sfx('chatter'));
      const port = W < H,
        ft = FT(port ? 22 : 18);
      if (port) {
        const s = scaleNow();
        X.save();
        X.translate((W - PW * s) / 2, (H - PH * s) / 2);
        X.scale(s, s);
      } else DS();
      const af = Math.floor(lt * 24),
        late = lt > nzT,
        // later in the shot the tables redraw on every frame and the bursts come more often (v2-S07 #201–206)
        ti = late ? af % tabs.length : sched[af % sched.length],
        tb = tabs[ti],
        bh = hash(af * 1.37 + sd),
        burst = bh < (late ? 0.13 : 0.075),
        cel = Math.floor(hash(af * 2.71 + sd) * 3);
      if (late) once('n', true, () => sfx('ng'));
      for (let p = 0; p < 2; p++) {
        const x = port ? 30 : 60 + p * 760,
          y = port ? 120 + p * 785 : 150,
          w = 720,
          h = 660;
        T(p ? 'A.D.2015' : 'A.D.2000', x + w / 2, y - 55, FB(60, 800), '#c81e14', 'center', 'middle', 0.82);
        X.fillStyle = AMB;
        X.beginPath();
        X.moveTo(x, y);
        X.lineTo(x + w, y);
        X.lineTo(x + w, y + h);
        X.lineTo(x + 62, y + h);
        X.quadraticCurveTo(x + 50, y + h - 120, x, y + h - 150);
        X.closePath();
        X.fill();
        T('MULTINOMINAL ANALYSIS', x + 16, y + 32, FB(34, 800), INK, 'left', 'middle', 0.82);
        FR(x + 14, y + 54, 396, 3, INK);
        X.fillStyle = '#000';
        X.beginPath();
        X.moveTo(x + 430, y - 6);
        X.lineTo(x + w - 14, y - 6);
        X.lineTo(x + w - 34, y + 52);
        X.lineTo(x + 450, y + 52);
        X.closePath();
        X.fill();
        T(p ? 'REALTIME DATA' : 'STORED DATA', x + 575, y + 23, FB(28, 800), '#ffe8c8', 'center', 'middle', 0.85);
        T('PHYSICAL PHENOMENON', x + 40, y + 82, FC(port ? 23 : 20, 700), INK, 'left', 'middle');
        T('DIMENSIONAL DISTORTION', x + 390, y + 82, FC(port ? 23 : 20, 700), INK, 'left', 'middle');
        X.strokeStyle = INK;
        X.lineWidth = 2;
        L(x + 370, y + 98, x + 370, y + h - 20);
        L(x + 10, y + 98, x + w - 10, y + 98);
        // the table: one whole drawing, swapped as a unit (the two panels show different pages)
        const t2 = p ? tabs[(ti + 3) % tabs.length] : tb;
        t2.r.forEach((r, i) => {
          const yy = y + 122 + t2.y0 + i * t2.gap;
          T(r, x + 392, yy, ft, DIG, 'left', 'middle');
          if (t2.l[i]) T(t2.l[i], x + 40, yy, ft, DIG, 'left', 'middle');
        });
        // a single-frame burst of speckle noise over the data area
        if (burst) X.drawImage(cels[(cel + p) % 3], x + 10, y + 104, DW, DH);
      }
      X.restore();
    },
  };
});
