import { H, W, X } from '../core/canvas.js';
import { chance, mkOnce, pad, rr } from '../core/util.js';
import { E } from '../core/era.js';
import { FB, FC, T } from '../core/type.js';
import { FR, L, SR, hexP } from '../core/draw.js';
import { cue } from '../audio/music.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

const AF = 1 / 24;

// v4-S21–S22, S28: the J.A. fuel bundle. A pointy-top hexagon of ~330 cells sits straight on a navy / crimson /
// olive banded field under a white polar grid. Red rises from the bottom vertex in hard, ragged row steps (no
// flashes) until one green cell is left at the top; then green refills top-down as a clean line in about 1 s.
EV('fuel', { tv: 1.8, eoe: 1.1, rb: 1 }, 'tension', () => {
  const once = mkOnce(),
    cx = W * 0.4,
    cy = H * 0.5,
    Rg = Math.min(H * 0.455, W * 0.3),
    hw = Rg * 0.866,
    dx = (hw * 2) / 18.6,
    rc = dx / Math.sqrt(3),
    dy = rc * 1.5,
    cells = [];
  const rows = Math.floor(Rg / dy);
  for (let j = -rows; j <= rows; j++)
    for (let i = -12; i <= 12; i++) {
      const x = i * dx + (j & 1 ? dx / 2 : 0),
        y = j * dy;
      // inside the big pointy-top hexagon: vertical sides, slanted top and bottom edges
      if (Math.abs(x) > hw - dx * 0.45 || Math.abs(y) > Rg - Math.abs(x) / Math.sqrt(3) - rc * 0.85) continue;
      const h = (Rg - y) / (Rg * 2), // 0 at the bottom vertex, 1 at the top
        ahead = chance(0.12) ? rr(0.03, 0.08) : rr(-0.012, 0.012); // stray cells run 1–2 rows ahead of the front
      cells.push({ x: cx + x, y: cy + y, h, th: h - ahead });
    }
  const top = cells.reduce((a, c) => (c.h > a.h ? c : a), cells[0]);
  top.th = 9; // the last green cell at the top vertex
  // red front: hard steps at irregular 0.17–0.98 s gaps, each one 1–2 rows (S21: 13–23 vf, S28: 8–47 vf)
  const t0 = 0.94,
    rise = 8.4,
    steps = [],
    gaps = [];
  for (let s = 0; s < rise * 0.98;) {
    const g = Math.round(rr(0.17, 0.9) * 24) / 24;
    gaps.push(g);
    s += g;
  }
  let acc = 0;
  gaps.forEach((g, k) => {
    acc += g;
    steps.push({ t: t0 + (acc * rise) / gaps.reduce((a, b) => a + b, 0), h: (k + 1) / gaps.length });
  });
  steps[steps.length - 1].h = 1.2;
  const tR = steps[steps.length - 1].t + 0.3, // one green cell held ≈14 vf, then the refill
    labs = ['SPACER', 'FUEL PELLET', 'PENCIL', 'PRESSURE'];
  // the banded backdrop is static: paint it once
  const bg = document.createElement('canvas');
  bg.width = Math.max(1, Math.round(W / 2));
  bg.height = Math.max(1, Math.round(H / 2));
  {
    const g = bg.getContext('2d'),
      w = bg.width,
      h = bg.height,
      v = g.createLinearGradient(0, 0, 0, h);
    [
      [0, '#14103e'],
      [0.13, '#1e1448'],
      [0.27, '#4c0c22'],
      [0.43, '#520e16'],
      [0.54, '#4a4014'],
      [0.63, '#4a1c10'],
      [0.76, '#4e0a10'],
      [1, '#380608'],
    ].forEach(s => v.addColorStop(s[0], s[1]));
    g.fillStyle = v;
    g.fillRect(0, 0, w, h);
    // the olive band is strongest on the left and fades into crimson to the right
    const o = g.createLinearGradient(0, 0, w, 0);
    o.addColorStop(0, 'rgba(60,96,30,.4)');
    o.addColorStop(0.5, 'rgba(80,72,20,.16)');
    o.addColorStop(1, 'rgba(124,111,35,0)');
    g.fillStyle = o;
    g.fillRect(0, h * 0.47, w, h * 0.17);
  }
  return {
    dur: tR + 1.9,
    draw(lt) {
      const rb = E.id === 'rb',
        mint = rb ? '#44c8c0' : '#4cc474',
        crim = rb ? '#8a0c34' : '#8c0c0e',
        or = '#ff8a2a',
        fs = Rg * 0.075;
      X.drawImage(bg, 0, 0, W, H);
      once('c', true, () => sfx('chatter'));
      // orange rectangular grid: a line per row number, columns at the top left and the lower right
      X.strokeStyle = 'rgba(255,120,40,.85)';
      X.lineWidth = Math.max(1, Rg * 0.006);
      for (let i = 0; i < 19; i++) {
        const y = cy - Rg + (i / 18) * Rg * 2;
        L(cx - Rg * 1.32, y, cx + hw, y);
        T(pad(38 - i * 2), cx - Rg * 1.38, y, FB(fs * 0.78, 800), '#ff7a4a', 'right', 'middle');
      }
      for (let i = 0; i < 16; i++) {
        const x = cx - hw * 0.95 + i * hw * 0.13;
        L(x, cy - Rg * 0.98, x, cy - Rg * 0.4);
        L(x + hw * 0.9, cy + Rg * 0.45, x + hw * 0.9, cy + Rg * 1.1);
        if (i < 8)
          T(
            pad(1 + i * 2),
            cx - hw * 0.62 + i * hw * 0.115,
            cy - Rg * 0.94,
            FB(fs * 0.7, 800),
            '#ff7a4a',
            'center',
            'middle'
          );
      }
      // white polar grid: rings around the bundle, spokes across them
      X.strokeStyle = 'rgba(255,236,214,.6)';
      X.lineWidth = Math.max(1, Rg * 0.007);
      for (const k of [1.02, 1.12, 1.3, 1.55]) {
        X.beginPath();
        X.arc(cx, cy, Rg * k, 0, Math.PI * 2);
        X.stroke();
      }
      for (let a = 0; a < 24; a++) {
        const q = (a / 24) * Math.PI * 2 + 0.13,
          r0 = Rg * (a & 1 ? 1.12 : 1.02);
        L(cx + Math.cos(q) * r0, cy + Math.sin(q) * r0, cx + Math.cos(q) * Rg * 1.9, cy + Math.sin(q) * Rg * 1.9);
      }
      // orange markers on posts at mid-height
      for (const x of [cx - hw - Rg * 0.08, cx + hw + Rg * 0.04]) {
        FR(x, cy - Rg * 0.02, Rg * 0.008, Rg * 0.9, or);
        FR(x - Rg * 0.02, cy - Rg * 0.02, Rg * 0.045, Rg * 0.07, '#ffa030');
      }
      // the front
      let fh = -1;
      for (const s of steps) if (lt >= s.t) fh = s.h;
      const refill = lt >= tR,
        gf = refill ? Math.min(0.9, Math.floor((lt - tR) / (AF * 2)) * 0.085) : 0; // ≈2 rows per 2 af, a straight line
      if (fh > 0) once('s' + fh, true, () => chatS('relay'));
      if (fh > 1) once('x', true, () => (cue('db'), sfx('alarm3')));
      if (refill) once('r', true, () => sfx('ok'));
      X.lineWidth = Math.max(1, rc * 0.14);
      X.strokeStyle = 'rgba(16,0,0,.9)';
      for (const c of cells) {
        let red = c.th <= fh || (lt >= t0 && c.h < 0.015);
        if (refill && c.h > 1 - gf && c.h > 0.07) red = false;
        hexP(c.x, c.y, rc * 0.93, false);
        X.fillStyle = red ? crim : mint;
        X.fill();
        X.stroke();
      }
      // labels at the right, orange in outlined boxes; CONTROL ROD ×9 bracketed
      const lx = cx + Rg * 1.2,
        lw = Math.min(W - lx - fs, fs * 9.5),
        lh = fs * 1.55;
      let y = cy - Rg * 0.92;
      SR(lx, y, lw, lh * 1.25, or, Math.max(1.5, fs * 0.12));
      SR(lx + fs * 0.2, y + fs * 0.2, lw - fs * 0.4, lh * 1.25 - fs * 0.4, or, Math.max(1, fs * 0.07));
      T('J.A. FUEL BUNDLE', lx + lw / 2, y + lh * 0.65, FB(fs * 1.15, 900), or, 'center', 'middle', 0.82);
      y += lh * 1.6;
      const box = (s, bx, by, bw) => {
        SR(bx, by, bw, lh * 0.85, or, Math.max(1.5, fs * 0.1));
        T(s, bx + fs * 0.35, by + lh * 0.45, FC(fs * 0.95, 700), or, 'left', 'middle');
      };
      labs.forEach(s => {
        box(s, lx + fs * 0.9, y, lw * 0.8);
        y += lh;
      });
      y += lh * 0.3;
      SR(lx + fs * 0.6, y - fs * 0.2, lw * 0.8 + fs * 0.6, lh * 9 + fs * 0.2, or, Math.max(1.5, fs * 0.1));
      for (let i = 0; i < 9; i++)
        T('CONTROL ROD', lx + fs * 1.0, y + lh * (i + 0.45), FC(fs * 0.95, 700), or, 'left', 'middle');
      y += lh * 9.4;
      box('END CAP', lx + fs * 0.9, y, lw * 0.7);
      box('END PLATE', lx + fs * 0.9, y + lh, lw * 0.7);
    },
  };
});
