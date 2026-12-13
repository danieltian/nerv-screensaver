import { X } from '../core/canvas.js';
import { A } from '../core/era.js';
import { TAU, chance, clamp, hash, lerp, mkOnce, n1, pad, pick, quant, ri, rr, strobe } from '../core/util.js';
import { FB, FC, FM, MW, T } from '../core/type.js';
import { FR, SR, flickered } from '../core/draw.js';
import { big, cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

/* Sync oscilloscope, NERV version: the wave weave (3098: a weave of thin red, violet and blue lines between two heavy
   white bars, + marks on a grid, a dense tick ruler, a numbered scale -5 … +5 under it, a time code over it). One
   framed scope in X-Y mode: CH1 drives the beam across, CH2 up and down, and the figure is drawn as a weave of its
   last five drawings on twos, each a thin line, so while the signals drift the exposures fan out into a weave and
   as they lock they close into one line.
   - SEARCHING (red): the ratio wanders and the phase rolls, a noisy tangle; CONVERGING (amber): the ratio eases to
     1, catching for a moment on each simple ratio it passes (its reference figure lights); PHASE ALIGN: the phase
     rings in at 1:1; SYNC LOCKED (mint): a clean circle (phase 90°) or the diagonal line (0°), ?v=circle|line;
   - the ratio in giant figures, the phase and the sync rate over a 20-cell bar, the stage in a box; SYNC LOCKED /
     同期完了 cuts in across the scope, flashing three times, then held.
   Same signals, stages, timing and sounds as the original (lissajous.js). */

const wrap = a => a - TAU * Math.round(a / TAU);
// the cap height at which a giant word fits maxW (big() sets it 0.62 wide)
const fitH = (s, maxW, maxH) => Math.min(maxH, (maxW / (MW(s, FB(100, 900)) * 0.62)) * 72);

EVN('lissajous', { tv: 1.3, eoe: 1.1, rb: 1.2 }, 'plan', () => {
  /* ---------- the original's setup, draw for draw ---------- */
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    circ = pin === 'circle' || (pin !== 'line' && chance(0.6)),
    phT = circ ? Math.PI / 2 : 0,
    up = chance(0.7),
    r0 = up ? rr(1.7, 2.8) : rr(0.4, 0.62),
    REFS = up
      ? [
          [1, 1],
          [3, 2],
          [2, 1],
          [5, 2],
          [3, 1],
        ]
      : [
          [1, 1],
          [2, 3],
          [1, 2],
          [2, 5],
          [1, 3],
        ],
    f2 = pick([50, 60, 120, 400]),
    sd = rr(0, 50),
    ph0 = rr(0, TAU),
    roll = rr(2.2, 3) * (chance(0.5) ? 1 : -1),
    tA = rr(2.1, 2.6),
    tB = tA + rr(2.7, 3.2),
    tC = tB + rr(1.3, 1.6),
    DUR = tC + rr(2.3, 2.7),
    hh = ri(0, 23),
    mm = ri(0, 59),
    unit = pick(['EVA-01', 'EVA-00', 'EVA-02', 'MAGI-2']);
  const rSearch = t => r0 * (1 + 0.09 * n1(t * 0.8 + sd) + 0.03 * n1(t * 2.9 + sd * 2)),
    rA = rSearch(tA),
    rConv = u => {
      const e = 1 - (1 - u) ** 2.1;
      let r = 1 + (rA - 1) * (1 - e) * (1 + 0.04 * n1(u * 9 + sd));
      for (const [p, q] of REFS) {
        const c = p / q;
        if (c !== 1 && Math.abs(r - c) < 0.05 * c) r = c + (r - c) * 0.12;
      }
      return r;
    },
    phAt = t =>
      t < tA ? ph0 + roll * t : ph0 + roll * tA + roll * (t - tA) * (1 - 0.45 * clamp((t - tA) / (tB - tA), 0, 1)),
    phB = phAt(tB),
    dPh = wrap(phB - phT) || 0.8;
  function sig(t) {
    if (t < tA) {
      const n = 0.5 + 0.5 * n1(t * 1.7 + sd);
      return {
        st: 0,
        r: rSearch(t),
        ph: phAt(t),
        ax: 0.72 + 0.1 * n1(t * 1.1 + 3),
        ay: 0.8 + 0.06 * n1(t * 0.9 + 9),
        h3: 0.2,
        jit: 0.035,
        K: 5,
        sync: 6 + 14 * n,
      };
    }
    if (t < tB) {
      const u = (t - tA) / (tB - tA),
        r = rConv(u),
        near = REFS.some(([p, q]) => p !== q && Math.abs(r - p / q) < 1e-3 * (p / q) * 7),
        k = 1 - u;
      return {
        st: 1,
        r,
        ph: phAt(t),
        ax: 0.75 + 0.07 * k * n1(t * 1.1 + 3),
        ay: 0.75 + 0.05 * k * n1(t * 0.9 + 9),
        h3: 0.2 * k * k,
        jit: 0.035 * k * k,
        K: 4,
        sync: lerp(22, 86, 1 - k * k) + (near ? 5 : 0) + 1.5 * n1(t * 5 + sd),
        near,
      };
    }
    if (t < tC) {
      const u = (t - tB) / (tC - tB),
        e = Math.exp(-3.2 * u) * Math.cos(7.5 * u) * (1 - u * u),
        ph = phT + dPh * e;
      return {
        st: 2,
        r: 1 + 0.004 * (1 - u),
        ph,
        ax: 0.75,
        ay: 0.75,
        h3: 0,
        jit: 0,
        K: 3,
        sync: 99.9 - 13 * Math.abs(e),
      };
    }
    return { st: 3, r: 1, ph: phT, ax: 0.75, ay: 0.75, h3: 0, jit: 0, K: 1, sync: 100 };
  }
  const STG = [
    ['SEARCHING', '探索中', 'r'],
    ['CONVERGING', '収束中', 'b'],
    ['PHASE ALIGN', '位相調整', 'b'],
    ['SYNC LOCKED', '同期完了', 'g'],
  ];

  // the X-Y figure about cx, cy at unit radius R (fewer points than the original's: it is drawn five times)
  function figure(s, cx, cy, R, af) {
    const N = s.K * 100,
      g = 1 / (1 + s.h3);
    X.beginPath();
    for (let i = 0; i <= N; i++) {
      const th = (i / 100) * TAU,
        a = s.r * th + s.ph,
        x =
          s.ax * (Math.sin(a) + s.h3 * Math.sin(3 * a + 0.7)) * g +
          (s.jit ? s.jit * (hash(i * 0.73 + af * 3.1) - 0.5) : 0),
        y = s.ay * Math.sin(th) + (s.jit ? s.jit * (hash(i * 1.37 + af * 7.7) - 0.5) : 0);
      if (i) X.lineTo(cx + x * R, cy - y * R);
      else X.moveTo(cx + x * R, cy - y * R);
    }
    X.stroke();
  }
  function refFig(p, q, cx, cy, R) {
    X.beginPath();
    for (let i = 0; i <= 120; i++) {
      const th = (i / 120) * TAU,
        x = Math.sin(p * th + Math.PI / 2 / q),
        y = Math.sin(q * th);
      if (i) X.lineTo(cx + x * R, cy - y * R);
      else X.moveTo(cx + x * R, cy - y * R);
    }
    X.stroke();
  }

  /* ---------- layout ---------- */
  function geo(w, h, port) {
    if (!port) {
      const fw = Math.min(w - 640, 1000);
      return { fr: [60, 110, fw, 680], col: [60 + fw + 70, 40, w - fw - 190, 820], fs: 22 };
    }
    const fh = clamp(h - 1080, 640, 900);
    return { fr: [40, 300, w - 80, fh], col: [40, 300 + fh + 130, w - 80, h - fh - 480], fs: 24 };
  }

  // the scope's frame: heavy white bars over and under it, + marks, the tick ruler, the numbered scale under it
  function frame([x, y, w, h], fs) {
    const W_ = A('w');
    FR(x, y - 10, w, 10, W_);
    FR(x, y + h, w, 10, W_);
    const nx = 4,
      ny = 3,
      z = 15;
    pen(W_, 2);
    X.beginPath();
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < ny; j++) {
        const px = x + ((i + 0.5) / nx) * w,
          py = y + ((j + 0.5) / ny) * h;
        X.moveTo(px - z, py);
        X.lineTo(px + z, py);
        X.moveTo(px, py - z);
        X.lineTo(px, py + z);
      }
    X.stroke();
    // the dense tick ruler up the left, a sparse one down the right
    const rx = x + w * 0.1;
    pen(A('w', 0.85), 2);
    X.beginPath();
    for (let k = 0; k <= 60; k++) {
      const py = y + 8 + (k / 60) * (h - 16);
      X.moveTo(rx - 7, py);
      X.lineTo(rx + 7, py);
    }
    for (let k = 0; k <= 14; k++) {
      const py = y + 8 + (k / 14) * (h - 16);
      X.moveTo(x + w - 34, py);
      X.lineTo(x + w - 22, py);
    }
    X.stroke();
    // the scale under the frame, -5 … +5
    pen(W_, 2);
    X.beginPath();
    const sy = y + h + 42;
    X.moveTo(x, sy);
    X.lineTo(x + w, sy);
    for (let k = 0; k <= 50; k++) {
      const px = x + 10 + (k / 50) * (w - 20);
      X.moveTo(px, sy);
      X.lineTo(px, sy - (k % 5 ? 6 : 18));
    }
    X.stroke();
    for (let k = -5; k <= 5; k++)
      T(
        k > 0 ? '+' + k : String(k),
        x + 10 + ((k + 5) / 10) * (w - 20),
        sy + fs * 1.1,
        FB(fs * 1.2, 900),
        W_,
        'center',
        'middle'
      );
  }

  return flickered({
    dur: DUR,
    draw(lt) {
      const q = quant(lt, 12),
        af = Math.floor(lt * 24),
        s = sig(q);
      once('in', true, () => sfx('stat'));
      once('c' + Math.floor(lt / 1.5), lt > 0.3 && lt < tC, () => chatS('chatter'));
      once('a', lt >= tA, () => sfx('relay'));
      if (s.near) once('n' + s.r.toFixed(2), true, () => chatS('blip', 1500 + s.r * 300));
      if (s.st === 1 || s.st === 2) once('p' + Math.floor(s.sync / 10), true, () => chatS('tick', false));
      once('b', lt >= tB, () => sfx('relay'));
      once('lk', lt >= tC, () => sfx('lock'));
      once('ok', lt >= tC + 0.45, () => sfx('ok'));

      const { w, h, port } = stage(),
        g = geo(w, h, port),
        [fx, fy, fw, fh] = g.fr,
        fs = g.fs,
        [en, jp, sk] = STG[s.st];
      frame(g.fr, fs);
      // the time code over the frame's right end, its last five places counting fast
      T(
        `±${hh % 10}:${pad(mm)}: ${pad((Math.floor(lt * 2400) + hh * 997) % 100000, 5)}`,
        fx + fw,
        fy - 40,
        FB(48, 900),
        A('w'),
        'right',
        'alphabetic',
        0.8
      );
      // the weave: the last five drawings on twos, oldest first, each a thin line; one mint line once locked
      X.save();
      X.beginPath();
      X.rect(fx, fy, fw, fh);
      X.clip();
      const cx = fx + fw / 2,
        cy = fy + fh / 2,
        R = fh * 0.56;
      X.lineJoin = 'round';
      if (s.st === 3) {
        pen(A('g'), 3);
        figure(s, cx, cy, R, af);
      } else
        for (let j = 4; j >= 0; j--) {
          const qj = q - j / 12,
            sj = sig(Math.max(0, qj));
          pen(j === 0 ? A('c') : A(j % 2 ? 'm' : 'r'), j === 0 ? 2.4 : 1.6);
          figure(sj, cx, cy, R, af - j * 2);
        }
      X.restore();
      // the title
      const [cx0, cy0, cw] = g.col;
      if (port) cap('SYNC OSCILLOSCOPE', `同期波形監視   ${unit}   CH1 × CH2   X-Y`, 40, 60, 32);
      else cap('SYNC OSCILLOSCOPE', `同期波形監視   ${unit}   CH1 × CH2   X-Y`, cx0, cy0, 28);
      // the readouts: the ratio giant, the phase, the sync rate and its bar, the stage, the reference figures
      const deg = ((((s.ph * 180) / Math.PI) % 360) + 360) % 360,
        sy = Math.min(100, s.sync),
        col = A(s.st === 3 ? 'g' : s.st === 0 ? 'r' : 'w'),
        y0 = port ? cy0 : cy0 + 130,
        rz = port ? 120 : 112;
      T('RATIO  CH1 : CH2   周波数比', cx0, y0, FC(fs, 700), A('a'), 'left', 'middle');
      T(
        (s.st === 3 ? '1.000' : s.r.toFixed(3)) + ' : 1',
        cx0,
        y0 + 16 + rz,
        FB(rz / 0.72, 900),
        col,
        'left',
        'alphabetic',
        0.62
      );
      const y1 = y0 + rz + 60;
      T('PHASE  位相差', cx0, y1, FC(fs, 700), A('a'), 'left', 'middle');
      T(pad(deg.toFixed(1), 5) + '°', cx0, y1 + 74, FB(70, 900), col, 'left', 'alphabetic', 0.8);
      T('SYNC  同期率', cx0 + cw * 0.52, y1, FC(fs, 700), A('a'), 'left', 'middle');
      T(sy.toFixed(1) + ' %', cx0 + cw * 0.52, y1 + 74, FB(70, 900), col, 'left', 'alphabetic', 0.8);
      const y2 = y1 + 100,
        n = Math.floor(sy / 5),
        p = cw / 20;
      X.fillStyle = A(s.st === 3 ? 'g' : s.st === 0 ? 'r' : 'b');
      X.beginPath();
      for (let i = 0; i < n; i++) X.rect(cx0 + i * p + 2, y2, p - 4, 34);
      X.fill();
      pen(A('a', 0.5), 1.5);
      X.beginPath();
      for (let i = n; i < 20; i++) X.rect(cx0 + i * p + 2.75, y2 + 0.75, p - 5.5, 32.5);
      X.stroke();
      // the stage, a box; a new stage swaps it solid for a moment
      const t0 = [0, tA, tB, tC][s.st],
        on = s.st === 3 ? lt - tC > 1.2 || strobe(lt - tC, 24, [5, 5, 5, 5, 5, 5]) : s.st > 0 && lt - t0 < 2 / 12,
        y3 = y2 + 66,
        bh = 76;
      if (on) FR(cx0, y3, cw, bh, A(sk));
      SR(cx0 + 1.5, y3 + 1.5, cw - 3, bh - 3, A(sk), 3);
      T(
        en,
        cx0 + 20,
        y3 + bh / 2,
        FB(fitH(en, cw * 0.56, 40) / 0.72, 900),
        on ? '#000' : A(sk),
        'left',
        'middle',
        0.62
      );
      T(jp, cx0 + cw - 20, y3 + bh * 0.36, FM(26, 900), on ? '#000' : A(sk), 'right', 'middle');
      T(
        `STAGE ${pad(s.st + 1)}/04`,
        cx0 + cw - 20,
        y3 + bh * 0.76,
        FB(16, 900),
        on ? '#000' : A(sk),
        'right',
        'middle'
      );
      // the reference figures: the one the ratio is on lights
      const y4 = y3 + bh + 30,
        rc = (cw - 4 * 12) / 5,
        rh = Math.min(rc, port ? 150 : 120);
      REFS.forEach(([a, b], i) => {
        const x = cx0 + i * (rc + 12),
          lit = Math.abs(s.r - a / b) < 0.006 * (a / b),
          c = lit ? A(s.st === 3 ? 'g' : 'b') : A('a', 0.6);
        SR(x + 1, y4 + 1, rc - 2, rh - 2, c, lit ? 3 : 1.5);
        pen(c, lit ? 2 : 1.2);
        refFig(a, b, x + rc / 2, y4 + rh * 0.44, Math.min(rc, rh) * 0.3);
        T(`${a}:${b}`, x + rc / 2, y4 + rh - 14, FB(16, 900), c, 'center', 'middle');
      });
      T(
        `CH2 REF ${f2} Hz   CH1 ${(f2 * s.r).toFixed(f2 * s.r >= 100 ? 1 : 2)} Hz`,
        cx0,
        y4 + rh + 30,
        FC(fs, 700),
        A('a'),
        'left',
        'middle'
      );
      // SYNC LOCKED across the scope: flashing three times on ones (5 anime frames a state), then held
      if (lt >= tC && strobe(lt - tC, 24, [5, 5, 5, 5, 5, 5])) {
        const pw = fw * 0.84,
          ph = Math.min(fh * 0.34, 230),
          px = fx + (fw - pw) / 2,
          py = fy + fh * 0.62;
        FR(px - 8, py - 8, pw + 16, ph + 16, '#000');
        FR(px, py, pw, ph, A('g'));
        T('同期完了', px + pw / 2, py + ph * 0.26, FM(ph * 0.2, 900), '#000', 'center', 'middle');
        big('SYNC LOCKED', px + pw / 2, py + ph * 0.86, fitH('SYNC LOCKED', pw - 60, ph * 0.44), '#000', 'center');
      }
      X.restore();
    },
  });
});
