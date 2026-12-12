import { H, W, X } from '../core/canvas.js';
import { clamp, mkOnce, pick, quant } from '../core/util.js';
import { A, CEL } from '../core/era.js';
import { CJK, FB, FF, FM, FX, MW, T, TS, fit } from '../core/type.js';
import { FR, hexP, stripes } from '../core/draw.js';
import { ALERTS } from '../core/vocab.js';
import { sfx } from '../audio/sfx.js';
import { EV } from './registry.js';
import { vBand } from './danger.js';

// ?v=<word> pins an ALERTS entry by its big word (e.g. ?v=ALERT) for test captures
const pinA = () => {
  const q = new URLSearchParams(location.search).get('v');
  return ALERTS.find(a => a.big === q) || pick(ALERTS);
};

/* v4-S18b / v3-S05: the ALERT card. A red panel between two static hazard bands (V above, Λ below) shows one of two
   drawings: the CAUTION bar, or the giant black word. One 18-af (0.75 s) cycle:
   CAUTION 4 af, blank 1, word 8, stepped fade-out 4 (black → dark red → gone), blank 1. */
const CARD = [0, 0, 0, 0, -1, 1, 1, 1, 1, 1, 1, 1, 1, 0.7, 0.45, 0.25, 0.1, -1];
function card(lt, word) {
  const red = CEL() ? '#c8100a' : A('r'),
    st = CARD[Math.floor(lt * 24) % 18],
    port = W < H,
    // portrait: lower bands, their stripes sized from the band rather than the width, so they stay as chunky
    // as landscape's and the V plus a stripe either side fits across
    bh = port ? Math.min(H * 0.185, W * 0.34) : H * 0.185,
    P = port ? bh : W * 0.18,
    sw = port ? bh * 0.42 : W * 0.075;
  FR(0, 0, W, H, red);
  vBand(0, bh, red, 1, P, sw);
  vBand(H - bh, bh, red, -1, P, sw);
  const rl = Math.max(1.5, H * 0.005);
  FR(0, bh + H * 0.02, W, rl, '#1a0000');
  FR(0, H - bh - H * 0.02 - rl, W, rl, '#1a0000');
  if (st === 0) {
    // the CAUTION drawing: a full-width black bar with chamfered ends over two thin rules
    const y0 = H * 0.405,
      y1 = H * 0.5,
      c = W * 0.03;
    X.fillStyle = '#000';
    X.beginPath();
    X.moveTo(W * 0.02, y0);
    X.lineTo(W * 0.98, y0);
    X.lineTo(W * 0.98, y1 - c * 0.5);
    X.lineTo(W * 0.98 - c, y1);
    X.lineTo(W * 0.02 + c, y1);
    X.lineTo(W * 0.02, y1 - c * 0.5);
    X.closePath();
    X.fill();
    X.strokeStyle = '#3a0000';
    X.lineWidth = rl;
    X.beginPath();
    X.moveTo(W * 0.02 + c, y1);
    X.lineTo(W * 0.02 + c * 1.8, H * 0.585);
    X.lineTo(W * 0.98 - c * 1.8, H * 0.585);
    X.lineTo(W * 0.98 - c, y1);
    X.moveTo(W * 0.06, H * 0.535);
    X.lineTo(W * 0.94, H * 0.535);
    X.stroke();
    const cf = `500 ${Math.max(4, H * 0.03)}px "Archivo Narrow",Arial,sans-serif`;
    T('CAUTION', W / 2, H * 0.561, cf, '#3a0000', 'center', 'middle');
  } else if (st > 0) {
    // ultra-heavy condensed caps, x 5–95 % W, cap height ≈ 50 % H
    const ff = z => FB(z, 900);
    let fs = (H * 0.5) / 0.72,
      sx = (W * 0.9) / (MW(word, ff(fs)) || 1);
    if (sx > 1.2) sx = 1.2;
    if (sx < 0.45) {
      fs *= sx / 0.45;
      sx = 0.45;
    }
    // the fade steps once per anime frame over the flat red, so black at partial alpha is the cel's dark red
    T(word, W / 2, H * 0.505, ff(fs), `rgba(0,0,0,${st})`, 'center', 'middle', sx);
  }
}

EV('alert', { tv: 3, eoe: 2, rb: 2 }, 'battle', () => {
  const v = pinA(),
    hr = clamp(Math.min(W, H) / 7, 36, 130),
    once = mkOnce();
  return {
    dur: 10,
    snd: v.chev ? 'chev' : 'hex', // picks this variant's own sound cue (src/audio/cues.js)
    draw(lt) {
      const k = v.k;
      once('s', true, () => sfx('klaxon'));
      if (v.chev) {
        // the horn sounds as the word snaps on, every other cycle
        const cyc = Math.floor((lt * 24) / 18);
        if (cyc % 2 === 0 && (lt * 24) % 18 >= 5) once('a' + cyc, cyc < 12, () => sfx('alarm3'));
        card(lt, v.big);
        return;
      }
      // hex-wall alert: the wave steps on twos like a cel; the big word is always on, with 1-af dropouts on an
      // 8-af loop like the DANGER card (v1-S14)
      const af = Math.floor(lt * 24),
        wordOn = af % 8 !== 4,
        q = quant(lt, 12),
        cyc = Math.floor(lt / 1.33);
      once('a' + cyc, cyc < 7, () => sfx('alarm'));
      const dx = hr * 1.5,
        dy = hr * Math.sqrt(3),
        cols = Math.ceil(W / dx) + 2,
        rows = Math.ceil(H / dy) + 2,
        cf = CJK.test(v.cell) ? FM(hr * 0.32) : FB(hr * 0.26, 900);
      X.lineWidth = 3;
      for (let i = 0; i < cols; i++)
        for (let j = 0; j < rows; j++) {
          const cx = i * dx - hr * 0.25,
            cy = j * dy + (i % 2 ? dy / 2 : 0) - dy * 0.25,
            d = Math.hypot(cx - W / 2, cy - H / 2) / (hr * 2),
            wv = 0.5 + 0.5 * Math.sin(d * 1.4 - q * 4.5);
          hexP(cx, cy, hr * 0.93);
          X.fillStyle = A(k, 0.1 + 0.85 * wv * wv * wv);
          X.fill();
          X.strokeStyle = '#000';
          X.stroke();
          if (hr > 44) T(v.cell, cx, cy + 1, cf, wv > 0.55 ? '#000' : A(k, 0.9), 'center', 'middle', 0.9);
        }
      const bH = clamp(H * 0.05, 22, 44),
        bf = FB(bH * 0.5, 900),
        unit = v.cell + '   ///   ',
        uw = MW(unit, CJK.test(v.cell) ? FM(bH * 0.5) : bf);
      for (const by of [0, H - bH]) {
        FR(0, by, W, bH, '#000');
        stripes(0, by, W, 5, A(k), 6, lt * 40);
        stripes(0, by + bH - 5, W, 5, A(k), 6, lt * 40);
        let px = -((lt * 120) % uw);
        while (px < W) {
          T(unit, px, by + bH / 2 + 1, CJK.test(v.cell) ? FM(bH * 0.5) : bf, A(k), 'left', 'middle');
          px += uw;
        }
      }
      const bh = clamp(H * 0.3, 120, 330),
        by = H / 2 - bh / 2;
      FR(0, by, W, bh, 'rgba(0,0,0,.92)');
      FR(0, by, W, 4, A(k));
      FR(0, by + bh - 4, W, 4, A(k));
      FR(0, by + 10, W, 2, A(k, 0.5));
      FR(0, by + bh - 12, W, 2, A(k, 0.5));
      const ff = FF(v.big, 900),
        m = CJK.test(v.big),
        sx = m ? 1 : 0.88;
      if (W < H) {
        portraitBand(v, k, by, bh, ff, m, sx, wordOn);
        return;
      }
      const fs = fit(v.big, ff, W * 0.86, bh * 0.56, sx);
      if (wordOn) {
        if (m) TS(v.big, W / 2, by + bh * 0.5, ff(fs), A(k), fs * 0.02, 'center', 'middle', sx);
        else T(v.big, W / 2, by + bh * 0.5, ff(fs), A(k), 'center', 'middle', sx);
      }
      const s2 = Math.min(bh * 0.12, W * 0.04);
      T(v.jp, W / 2, by + bh * 0.15, FX(v.jp, s2, 700), A(k, 0.95), 'center', 'middle');
      T(
        v.sub,
        W / 2,
        by + bh * 0.86,
        FX(v.sub, Math.min(s2 * 0.75, fit(v.sub, FF(v.sub), W * 0.9, 99)), 700),
        A(k, 0.9),
        'center',
        'middle'
      );
    },
  };
});

/* the hex-wall alert's centre band in portrait: a word with a space breaks onto two lines (BLOOD TYPE: / BLUE)
   and the sub line onto its Japanese and English halves, so neither has to shrink to the narrow width */
function portraitBand(v, k, by, bh, ff, m, sx, wordOn) {
  const sp = v.big.indexOf(' ', Math.floor(v.big.length / 2) - 2),
    lines = m || sp < 0 ? [v.big] : [v.big.slice(0, sp), v.big.slice(sp + 1)],
    n = lines.length,
    fs = Math.min(...lines.map(l => fit(l, ff, W * 0.86, bh * (n > 1 ? 0.3 : 0.56), sx)));
  if (wordOn)
    lines.forEach((l, i) => {
      const y = by + bh * 0.5 + (i - (n - 1) / 2) * fs * 0.9;
      if (m) TS(l, W / 2, y, ff(fs), A(k), fs * 0.02, 'center', 'middle', sx);
      else T(l, W / 2, y, ff(fs), A(k), 'center', 'middle', sx);
    });
  const s2 = Math.min(bh * 0.12, W * 0.055);
  T(v.jp, W / 2, by + bh * 0.15, FX(v.jp, s2, 700), A(k, 0.95), 'center', 'middle');
  const sub = v.sub.split(' / ');
  sub.forEach((l, i) =>
    T(
      l,
      W / 2,
      by + bh * (sub.length > 1 ? 0.8 : 0.86) + i * s2 * 0.85,
      FX(l, Math.min(s2 * 0.7, fit(l, FF(l), W * 0.9, 99)), 700),
      A(k, 0.9),
      'center',
      'middle'
    )
  );
}
