import { X } from '../../core/canvas.js';
import { TAU, clamp, n1, pick, ri, rr } from '../../core/util.js';
import { CEL } from '../../core/era.js';
import { FB, T } from '../../core/type.js';
import { FR } from '../../core/draw.js';
import { def } from '../widget.js';

def('osc', { minW: 220, minH: 120, pref: 'wide', w: 1.5, era: { tv: 1.8, eoe: 1.2, rb: 0.9 } }, p => {
  const n = clamp(Math.floor(p.ch / 46), 2, 4),
    hr = rr(64, 112),
    rsp = rr(12, 22),
    spo = ri(95, 99),
    sy = rr(30, 70),
    title = pick(['PILOT VITAL SIGNS', '生体反応', 'NERVE SIGNAL', 'A10 PULSE', 'LIFE SIGN MONITOR']);
  const CH = [
      { l: 'ECG II', c: '#5aff7a', k: 0 },
      { l: 'PLETH', c: '#5ae8ff', k: 1 },
      { l: 'RESP', c: '#ffe25a', k: 2 },
      { l: 'A10 NERVE', c: '#ff8a3a', k: 3 },
    ].slice(0, n),
    beat = 60 / hr,
    g = (x, m, s) => Math.exp(-((x - m) * (x - m)) / (2 * s * s));
  // one value per channel at time tt: P-QRS-T complex, plethysmograph pulse with dicrotic notch, breathing, nerve noise
  const wave = (k, tt) => {
    const ph = (((tt % beat) + beat) % beat) / beat;
    if (k === 0)
      return (
        0.12 * g(ph, 0.12, 0.025) -
        0.12 * g(ph, 0.205, 0.008) +
        1 * g(ph, 0.225, 0.009) -
        0.28 * g(ph, 0.245, 0.01) +
        0.26 * g(ph, 0.47, 0.05) +
        n1(tt * 40) * 0.015
      );
    if (k === 1) {
      const q = (ph - 0.25 + 1) % 1;
      return (q < 0.14 ? q / 0.14 : Math.exp(-(q - 0.14) * 4.2)) * 0.85 + 0.16 * g(q, 0.42, 0.035) - 0.45;
    }
    if (k === 2) return Math.sin((tt * TAU * rsp) / 60) * 0.7;
    return n1(tt * 9) * 0.5 + n1(tt * 31) * 0.25 + 0.4 * g(ph, 0.24, 0.02);
  };
  return {
    title,
    draw(x, y, w, h, t) {
      const rw = w * 0.72,
        rh = h / n,
        sw = 4.5,
        sweep = ((t / sw) % 1) * rw,
        gapW = rw * 0.035,
        pulse = (t % beat) / beat < 0.12;
      for (let i = 0; i < n; i++) {
        const c = CH[i],
          y0 = y + i * rh,
          mid = y0 + rh * 0.56,
          amp = rh * 0.34;
        FR(x, y0 + rh - 1, rw, 1, 'rgba(255,255,255,.08)');
        T(c.l, x + 3, y0 + 9, FB(Math.min(11, rh * 0.2), 800), c.c, 'left', 'middle');
        X.strokeStyle = c.c;
        X.lineWidth = CEL() ? 2 : 1.6;
        X.beginPath();
        let pen = false;
        for (let px = 0; px <= rw; px += 2) {
          const ahead = (px - sweep + rw) % rw;
          if (ahead > 0 && ahead < gapW) {
            pen = false;
            continue;
          }
          const tt = t - (((sweep - px + rw) % rw) / rw) * sw,
            v = wave(c.k, tt),
            yy = mid - v * amp;
          if (!pen) {
            X.moveTo(x + px, yy);
            pen = true;
          } else X.lineTo(x + px, yy);
        }
        X.stroke();
      }
      const nx = x + rw + 8,
        nw = w - rw - 10,
        fs = Math.min(h * 0.2, nw * 0.42);
      T('HR', nx, y + fs * 0.45, FB(fs * 0.32, 800), '#5aff7a', 'left', 'middle');
      if (pulse) FR(nx + nw - fs * 0.32, y + fs * 0.25, fs * 0.24, fs * 0.24, '#5aff7a');
      T(String(Math.round(hr + n1(t * 0.3) * 3)), nx + nw, y + fs * 1.15, FB(fs, 800), '#5aff7a', 'right', 'middle');
      if (n > 1) {
        T('SpO₂', nx, y + fs * 2.1, FB(fs * 0.32, 800), '#5ae8ff', 'left', 'middle');
        T(String(spo), nx + nw, y + fs * 2.6, FB(fs * 0.7, 800), '#5ae8ff', 'right', 'middle');
      }
      if (n > 2) {
        T('RESP', nx, y + fs * 3.4, FB(fs * 0.32, 800), '#ffe25a', 'left', 'middle');
        T(String(Math.round(rsp)), nx + nw, y + fs * 3.85, FB(fs * 0.6, 800), '#ffe25a', 'right', 'middle');
      }
      if (n > 3 && fs * 5 < h) {
        T('SYNC', nx, y + fs * 4.6, FB(fs * 0.32, 800), '#ff8a3a', 'left', 'middle');
        T((sy + n1(t * 0.4) * 2).toFixed(1), nx + nw, y + fs * 5, FB(fs * 0.5, 800), '#ff8a3a', 'right', 'middle');
      }
    },
  };
});
