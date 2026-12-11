import { H, W, X } from '../core/canvas.js';
import { chance, mkOnce, pick } from '../core/util.js';
import { A, CEL } from '../core/era.js';
import { FB, FM, MW, T } from '../core/type.js';
import { FR, SR } from '../core/draw.js';
import { sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// ?v=<variant> pins a variant for test captures; ?v=emerg-v3 / emerg-v4 also pins the EMERGENCY timing
const pinQ = () => new URLSearchParams(location.search).get('v') || '';
const pinV = vs => {
  const q = pinQ().split('-')[0];
  return vs.includes(q) ? q : pick(vs);
};
/* The EMERGENCY screen in its two timings (fractions of W and H, measured on the frames):
   - v4-S02b: the bands on a 0.5 s envelope, the word about 1.0 W long at 0.41 W/s, only the bottom 非常事態 boxed.
   - v3-S06 (fast): the bands loop every 4 video frames at 30 fps; the word ≈1.06 W long (cap height ≈0.24 H) with
     ≈0.4 W between repeats, at ≈1.6 W/s; both 非常事態 boxed; the bracket bars at 21 % and 79 % W. */
const EM4 = {
    tb: 0.3, // top band bottom edge
    bt: 0.71, // bottom band top edge
    cap: 0.22,
    len: 1.0,
    gap: 0.33, // between repeats, in word lengths
    spd: 0.41,
    my: 0.505,
    clip: [0.33, 0.68],
    rule: 0.685,
    tx: [0.3, 0.7],
    ty: [
      [0.08, 0.2],
      [0.8, 0.92],
    ],
  },
  EM3 = {
    tb: 0.27,
    bt: 0.72,
    cap: 0.242,
    len: 1.06,
    gap: 0.4 / 1.06,
    spd: 1.6,
    my: 0.465,
    clip: [0.3, 0.62],
    rule: 0.64,
    tx: [0.206, 0.794],
    ty: [
      [0.065, 0.19],
      [0.79, 0.915],
    ],
  };
// anime frame index (1/24 s): every flash in these shots changes on whole anime frames
const AF = t => Math.floor(t * 24);
const GOTH = s => `900 ${Math.max(1, s)}px "Yu Gothic","Hiragino Sans","Noto Sans JP","Meiryo",sans-serif`;
// mix two #rrggbb colours (a stepped cel fade, not an alpha blend over whatever is underneath)
const mix = (a, b, f) => {
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)),
    x = p(a),
    y = p(b);
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * f)).join(',')})`;
};
// size a word by its cap height, then squeeze or stretch it horizontally to a target width
function capFit(s, ff, capH, maxW, sxMin = 0.55, sxMax = 1.3) {
  let fs = Math.max(4, capH / 0.72);
  const w = MW(s, ff(fs)) || 1;
  let sx = maxW / w;
  if (sx < sxMin) {
    fs *= sx / sxMin;
    sx = sxMin;
  }
  return { fs, sx: Math.min(sx, sxMax) };
}

/* ERROR in thin, wide, extended capitals (v1-S15 / v3-S12 / v4-S27c), drawn as strokes: no loaded face is this light
   and wide. Cap height h; the word is 11.5 h long. Returns its width. */
const EW = { E: 1.6, R: 1.9, O: 2.4 };
function errWord(x, y, h, col) {
  X.save();
  X.strokeStyle = col;
  X.lineWidth = Math.max(1, h * 0.1);
  X.lineCap = 'butt';
  X.lineJoin = 'miter';
  let px = x;
  for (const ch of 'ERROR') {
    const w = EW[ch] * h;
    X.beginPath();
    if (ch === 'E') {
      X.moveTo(px + w, y);
      X.lineTo(px, y);
      X.lineTo(px, y + h);
      X.lineTo(px + w, y + h);
      X.moveTo(px, y + h * 0.5);
      X.lineTo(px + w * 0.86, y + h * 0.5);
    } else if (ch === 'R') {
      const bw = w * 0.74,
        r = h * 0.26;
      X.moveTo(px, y + h);
      X.lineTo(px, y);
      X.lineTo(px + bw - r, y);
      X.arc(px + bw - r, y + r, r, -Math.PI / 2, Math.PI / 2);
      X.lineTo(px, y + r * 2);
      X.moveTo(px + w * 0.42, y + r * 2);
      X.lineTo(px + w, y + h);
    } else X.ellipse(px + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    X.stroke();
    px += w + h * 0.45;
  }
  X.restore();
  return px - x - h * 0.45;
}
// one ERROR cel: red field, maroon word in a thin box (inv: the closing frame, red on black)
export function errorCel(inv = false) {
  const red = CEL() ? '#c8001f' : A('r'),
    ink = inv ? red : '#2a0004';
  if (inv) FR(0, 0, W, H, '#000');
  else {
    // faint horizontal gradient across the field (v1-S15)
    const g = X.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, CEL() ? '#b8001a' : A('r', 0.9));
    g.addColorStop(1, red);
    FR(0, 0, W, H, g);
  }
  const h = Math.min(H * 0.11, (W * 0.72) / 11.5),
    tw = 11.5 * h,
    x0 = W * 0.47 - tw / 2,
    bh = Math.max(h * 1.75, Math.min(H * 0.2, h * 2.6));
  SR(x0 - W * 0.05, H * 0.49 - bh / 2, tw + W * 0.11, bh, ink, Math.max(1.5, H * 0.004));
  errWord(x0, H * 0.49 - h / 2, h, ink);
}
// the ERROR strobe at anime frame k of a burst: red ⇄ black, closing on one inverse frame at k = 36. The footage
// swaps every anime frame (12 Hz); at the owner's request each state holds 4 af, 3 red flashes a second, the usual
// photosensitivity ceiling.
export function errorStrobe(k) {
  if (k < 36 && Math.floor(k / 4) % 2 === 0) errorCel();
  else if (k === 36) errorCel(true);
  else FR(0, 0, W, H, '#000');
}

EV('danger', { tv: 2.6, eoe: 2, rb: 1 }, 'battle', () => {
  const v = pinV(['danger', 'refused', 'emerg', 'error']),
    pq = pinQ(),
    // the EMERGENCY timing: v3-S06's fast loop or v4-S02b's slow envelope
    fast = pq === 'emerg-v3' ? true : pq === 'emerg-v4' ? false : chance(0.5),
    once = mkOnce(),
    dp = chance(0.65)
      ? ['DUMMYPLUG', 'REI-00']
      : pick([
          ['EVA-01', 'REJECT'],
          ['SYSTEM', 'LOCKED'],
          ['DUMMYPLUG', 'REI-00'],
        ]);
  return {
    dur: 9,
    // the variant picks its own sound cue (src/audio/cues.js)
    snd: v,
    // the DANGER and ERROR inserts are full-bleed and head-on (v1-S14, v1-S15)
    cam: v === 'danger' || v === 'error' ? null : undefined,
    draw(lt) {
      const f = AF(lt);
      if (v === 'danger') {
        // v1-S14 / v3-S11b: on almost all the time. In each 8-af loop the ALERT tags drop for 1 af,
        // and half a loop later DANGER and both tags drop for 1 af
        const k = f % 8,
          tags = k !== 0 && k !== 4,
          word = k !== 4,
          loop = Math.floor(f / 8);
        once('s', true, () => sfx('klaxon'));
        if (loop % 4 === 0) once('a' + loop, loop < 24, () => sfx('alarm'));
        const g = X.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W, H) / 2);
        g.addColorStop(0, CEL() ? '#9e0012' : A('r', 0.75));
        g.addColorStop(1, CEL() ? '#76000b' : A('r', 0.5));
        FR(0, 0, W, H, '#000');
        FR(0, 0, W, H, g);
        FR(0, H * 0.345, W, H * 0.33, '#050000');
        const dk = '#5a0009',
          bw = W * 0.25,
          bh = H * 0.16;
        for (const yy of [H * 0.2, H * 0.84]) {
          SR(W / 2 - bw / 2, yy - bh / 2, bw, bh, dk, Math.max(1.5, H * 0.005));
          const jf = GOTH(Math.min(bh * 0.8, bw * 0.4));
          T('危険', W / 2, yy + bh * 0.03, jf, dk, 'center', 'middle');
        }
        if (word) {
          const { fs, sx } = capFit('DANGER', z => FB(z, 800), H * 0.26, W * 0.87);
          T('DANGER', W / 2, H * 0.51, FB(fs, 800), CEL() ? '#cf082a' : A('r'), 'center', 'middle', sx);
        }
        if (tags) {
          const tw = W * 0.2,
            th = H * 0.09,
            pk = CEL() ? '#f6d6e6' : A('w'),
            tag = (x, y) => {
              SR(x, y, tw, th, pk, Math.max(1.5, th * 0.07));
              const { fs, sx } = capFit('ALERT', z => FB(z, 900), th * 0.55, tw * 0.8, 0.6, 1.2);
              T('ALERT', x + tw / 2, y + th * 0.54, FB(fs, 900), pk, 'center', 'middle', sx);
            };
          tag(W * 0.045, H * 0.065);
          tag(W * 0.955 - tw, H * 0.97 - th);
        }
        return;
      }
      if (v === 'refused') {
        // v4-S38b: the panel is static. Each burst: the box stays empty for 2 af, then REFUSED snaps on near-black,
        // fades out linearly over 5 af and stays blank for 2 af: a 7-af pulse, 6 times. Bursts recur with a short rest.
        const P = 58,
          bi = Math.floor(f / P),
          bf = (f % P) - 2,
          pk = bf >= 0 && bf < 42 ? bf % 7 : 7,
          lvl = pk < 5 ? 1 - pk / 5 : 0;
        once('b' + bi, bf >= 0, () => sfx('ng'));
        const red = CEL() ? '#cc0004' : A('r'),
          bar = CEL() ? '#5c0003' : A('r', 0.35),
          ink = '#2a0000',
          px = W * 0.075,
          pw = W * 0.85,
          py = H * 0.04,
          ph = H * 0.92;
        FR(0, 0, W, H, '#000');
        FR(px, py, pw, ph, red);
        // dark vignette round the panel's edge
        const vg = X.createRadialGradient(W / 2, H / 2, Math.min(pw, ph) * 0.35, W / 2, H / 2, Math.hypot(pw, ph) / 2);
        vg.addColorStop(0, 'rgba(0,0,0,0)');
        vg.addColorStop(1, 'rgba(0,0,0,.45)');
        FR(px, py, pw, ph, vg);
        const lab = (s, yy, fsz, bh) => {
          const { fs, sx } = capFit(s, z => FB(z, 800), fsz, W * 0.3, 0.6, 1);
          const tw = MW(s, FB(fs, 800)) * sx,
            g = W * 0.025;
          FR(px + W * 0.03, yy - bh / 2, W / 2 - tw / 2 - g - px - W * 0.03, bh, bar);
          FR(W / 2 + tw / 2 + g, yy - bh / 2, px + pw - W * 0.03 - (W / 2 + tw / 2 + g), bh, bar);
          T(s, W / 2, yy, FB(fs, 800), ink, 'center', 'middle', sx);
        };
        lab('WARNING', H * 0.2, H * 0.055, H * 0.045);
        lab(dp[0], H * 0.73, H * 0.06, H * 0.03);
        lab(dp[1], H * 0.86, H * 0.06, H * 0.045);
        // hazard brackets on both sides, pointing at the box
        const by = H * 0.31,
          bh = H * 0.3,
          bx = W * 0.25,
          bw = W * 0.5,
          sw = W * 0.022;
        X.fillStyle = bar;
        for (const sd of [-1, 1])
          for (const o of [0, sw * 1.9]) {
            const x0 = sd < 0 ? px + W * 0.015 + o : px + pw - W * 0.015 - o,
              d = W * 0.07 * -sd;
            X.beginPath();
            X.moveTo(x0, by);
            X.lineTo(x0 - sd * sw, by);
            X.lineTo(x0 + d - sd * sw, by + bh / 2);
            X.lineTo(x0 - sd * sw, by + bh);
            X.lineTo(x0, by + bh);
            X.lineTo(x0 + d, by + bh / 2);
            X.closePath();
            X.fill();
          }
        if (lvl > 0) {
          const c = CEL() ? mix(red, ink, lvl) : A('w', lvl * 0.9);
          SR(bx, by, bw, bh, c, Math.max(1.5, H * 0.005));
          const { fs, sx } = capFit('REFUSED', z => FB(z, 900), bh * 0.5, bw * 0.86, 0.6, 1.1);
          T('REFUSED', W / 2, by + bh * 0.53, FB(fs, 900), c, 'center', 'middle', sx);
        }
        return;
      }
      if (v === 'emerg') {
        // the stripes never move; EMERGENCY scrolls smoothly (composited on video, so not quantised)
        const G = fast ? EM3 : EM4,
          cyc = Math.floor(lt / 0.5);
        let lvl;
        if (fast) {
          // v3-S06: a video-rate loop of 4 frames at 30 fps (7.5 Hz): bright, bright, dim (≈55 %) with the bracket
          // bars beside the boxes, then black with only the bars left (measured levels 102 102 54 9 | 102 102 72 6 …)
          lvl = [1, 1, 0.55, 0][Math.floor(lt * 30) % 4];
        } else {
          // v4-S02b: a 0.5 s envelope: hard on 0.27 s, fade 0.125 s with [ ] brackets, off 0.1 s
          const ph = lt % 0.5;
          lvl = ph < 0.27 ? 1 : ph < 0.395 ? 1 - (ph - 0.27) / 0.125 : 0;
        }
        once('s', true, () => sfx('klaxon'));
        if (cyc % 2 === 0) once('a' + cyc, cyc < 16, () => sfx('alarm'));
        FR(0, 0, W, H, '#000');
        // v3's red is filled at ≈70 % of the sampled #a50008: the CRT glow brightens big flat areas
        const red = CEL() ? (fast ? '#760006' : '#b80404') : A('r'),
          tb = H * G.tb,
          bt = H * G.bt;
        if (lvl > 0) {
          X.save();
          X.globalAlpha = lvl;
          vBand(0, tb, red, 1, H * 0.2, H * 0.085);
          vBand(bt, H - bt, red, -1, H * 0.2, H * 0.085);
          if (fast) {
            // v3: both 非常事態 sit in near-black boxes, the characters spaced wide, in the stripes' red
            const cs = Math.min(H * 0.125, W * 0.09),
              jf = FM(cs),
              pitch = Math.min(W * 0.13, cs * 2);
            for (const yc of [0.128, 0.853]) {
              const bw = pitch * 3 + cs * 1.5;
              FR(W / 2 - bw / 2, H * (yc - 0.068), bw, H * 0.136, '#140002');
              SR(W / 2 - bw / 2, H * (yc - 0.068), bw, H * 0.136, '#4a0006', Math.max(1, H * 0.003));
              [...'非常事態'].forEach((ch, i) =>
                T(ch, W / 2 + (i - 1.5) * pitch, H * (yc + 0.004), jf, red, 'center', 'middle')
              );
            }
          } else {
            const jf = FM(Math.min(H * 0.085, W * 0.065)),
              jw = MW('非常事態', jf),
              dk = '#4a0000';
            T('非常事態', W / 2, H * 0.135, jf, dk, 'center', 'middle');
            FR(W / 2 - jw * 0.62, H * 0.855 - H * 0.06, jw * 1.24, H * 0.12, '#3a0000');
            SR(W / 2 - jw * 0.62, H * 0.855 - H * 0.06, jw * 1.24, H * 0.12, red, Math.max(1.5, H * 0.004));
            T('非常事態', W / 2, H * 0.858, jf, red, 'center', 'middle');
          }
          X.restore();
        }
        // the bracket ticks: beside the 非常事態 boxes while the bands dim, alone once they are off
        if (lvl < 1) {
          // v3's are plain bars, darker while the bands are dim; v4's grow [ ] serifs while the bands fade
          X.fillStyle = fast && lvl > 0 ? '#b02a0c' : fast ? '#e8582a' : '#ff6a1a';
          const tw = Math.max(2, W * (fast ? 0.017 : 0.007));
          for (const xx of G.tx.map(f => W * f))
            for (const [y0, y1] of G.ty) {
              X.fillRect(xx - tw / 2, H * y0, tw, H * (y1 - y0));
              if (lvl > 0 && !fast) {
                const d = xx < W / 2 ? 1 : -1;
                X.fillRect(xx, H * y0, d * W * 0.012, tw);
                X.fillRect(xx, H * y1 - tw, d * W * 0.012, tw);
              }
            }
        }
        const wt = fast ? 700 : 800,
          { fs, sx } = capFit('EMERGENCY', z => FB(z, wt), H * G.cap, W * G.len, 0.6, 1.25),
          f2 = FB(fs, wt),
          ww = MW('EMERGENCY', f2) * sx,
          per = ww * (1 + G.gap),
          my = H * G.my;
        X.save();
        X.beginPath();
        X.rect(0, H * G.clip[0], W, H * (G.clip[1] - G.clip[0]));
        X.clip();
        for (let px = -((lt * W * G.spd) % per); px < W; px += per)
          T('EMERGENCY', px, my, f2, CEL() ? (fast ? '#d03c16' : '#eb521a') : A('a'), 'left', 'middle', sx);
        X.restore();
        FR(0, H * G.rule, W, Math.max(2, H * (fast ? 0.009 : 0.006)), CEL() ? '#e0200a' : A('r'));
        return;
      }
      // v1-S15 / v3-S12 / v4-S27c: the whole screen swaps red ERROR ⇄ black (slowed to 3 Hz, see errorStrobe). A burst
      // lasts 1.5 s and closes on one inverse frame (red on black); bursts recur with a short black rest between them.
      const P = 54,
        bi = Math.floor(f / P),
        k = f % P;
      once('e' + bi, true, () => sfx('ng'));
      errorStrobe(k);
    },
  };
});

// hazard band of black 45° stripes converging on the centre: a V (dir 1, top band) or a Λ (dir -1, bottom band).
// P is the stripe period and sw the stripe width, both measured horizontally
export function vBand(y, h, red, dir, P, sw) {
  FR(0, y, W, h, red);
  X.save();
  X.beginPath();
  X.rect(0, y, W, h);
  X.clip();
  X.fillStyle = '#000';
  for (const sd of [1, -1]) {
    X.save();
    X.beginPath();
    X.rect(sd > 0 ? 0 : W / 2, y, W / 2, h);
    X.clip();
    if (sd < 0) {
      X.translate(W, 0);
      X.scale(-1, 1);
    }
    // a stripe's foot lands on the centre line, so the left and mirrored right halves meet in a V
    const y0 = dir > 0 ? y : y + h,
      y1 = dir > 0 ? y + h : y;
    for (let c = W / 2 - h - sw / 2; c > -h - sw - P; c -= P) {
      X.beginPath();
      X.moveTo(c, y0);
      X.lineTo(c + sw, y0);
      X.lineTo(c + sw + h, y1);
      X.lineTo(c + h, y1);
      X.closePath();
      X.fill();
    }
    X.restore();
  }
  X.restore();
}
