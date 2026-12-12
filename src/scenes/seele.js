import { H, VM, W, X } from '../core/canvas.js';
import { CHIP } from '../core/layer.js';
import { TAU, clamp, n1, pad, pick, ri, rr, shuffle } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, T, fit, fontKey } from '../core/type.js';
import { FR, blink } from '../core/draw.js';
import { SEELE_LINES } from '../core/vocab.js';
import { sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

EV('seele', { tv: 1, eoe: 3, rb: 2 }, 'organ', () => {
  const n = ri(8, 12),
    yaw0 = rr(0, TAU),
    spd = rr(0.025, 0.05) * pick([1, -1]),
    lines = shuffle(SEELE_LINES).slice(0, 4);
  let sp = ri(0, n - 1),
    li = 0,
    nx = 3.2;
  /* The monoliths' labels (SEELE, the number, SOUND ONLY) used to be set as text every frame at a new size as the
     ring turned, so their big Mincho numerals were rasterised afresh each frame, the scene's whole cost. They are now
     drawn once, at the largest size a monolith reaches, into sprites (per size, pixel ratio and era) and drawn
     scaled and squeezed like the text was. A sprite is at most CHIP pixels a side: a close-up (core/canvas.js, the
     view) magnifies one past that. (Set directly instead, a dimmed label's stroke and fill would each take the
     alpha and its edge would show brighter.) */
  let spr = null,
    sprKey = '';
  const sprites = R => {
    const d = VM[0],
      key = [d, Math.round(R), E.id, fontKey()].join('|');
    if (spr && sprKey === key) return spr;
    const one = (s, f, lw) => {
      const c = document.createElement('canvas'),
        g = c.getContext('2d');
      g.font = f;
      const w = g.measureText(s).width,
        h = parseFloat(f.match(/(\d+(?:\.\d+)?)px/)[1]) * 1.5,
        k = Math.min(d, CHIP / Math.max(w + 8 + 2 * (lw || 0), h));
      c.width = Math.max(2, Math.ceil((w + 8 + 2 * (lw || 0)) * k));
      c.height = Math.max(2, Math.ceil(h * k));
      g.setTransform(k, 0, 0, k, 0, 0);
      g.font = f;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = g.strokeStyle = A('r');
      if (lw) {
        g.lineJoin = 'round';
        g.lineWidth = lw;
        g.strokeText(s, c.width / k / 2, h / 2);
      }
      g.fillText(s, c.width / k / 2, h / 2);
      return { c, w: c.width / k, h };
    };
    spr = {
      R,
      seele: one('SEELE', FB(R * 0.06, 900)),
      sound: one('SOUND ONLY', FB(R * 0.05, 800)),
      num: Array.from({ length: n }, (_, k) => one(pad(k + 1), FM(R * 0.24), Math.max(0.5, R * 0.004))),
    };
    sprKey = key;
    return spr;
  };
  // a sprite centred on (x, y), at scale q, squeezed horizontally by c
  const put = (sp, x, y, q, c) => X.drawImage(sp.c, x - (sp.w * q * c) / 2, y - (sp.h * q) / 2, sp.w * q * c, sp.h * q);
  let bgKey = '',
    bg = null,
    fitKey = '',
    fitFs = 0;
  return {
    dur: 13,
    draw(lt, dt) {
      FR(0, 0, W, H, '#000');
      if (bgKey !== W + 'x' + H + E.id) {
        bg = X.createRadialGradient(W / 2, H * 1.1, 0, W / 2, H * 1.1, H);
        bg.addColorStop(0, A('r', 0.22));
        bg.addColorStop(1, 'rgba(0,0,0,0)');
        bgKey = W + 'x' + H + E.id;
      }
      X.fillStyle = bg;
      X.fillRect(0, 0, W, H);
      nx -= dt;
      if (nx <= 0) {
        nx = 3.2;
        let q = ri(0, n - 1);
        if (q === sp) q = (q + 1) % n;
        sp = q;
        li = (li + 1) % lines.length;
        sfx('radio');
      }
      const f = Math.min(H * 0.66, W * 0.56),
        hz = H * 0.36,
        eye = 0.55,
        ms = [],
        S = sprites(f / 1.5); // the largest a monolith gets (nearest, zc = 1.5)
      for (let k = 0; k < n; k++) {
        const a = (k / n) * TAU + yaw0 + lt * spd,
          zc = 2.5 + Math.cos(a),
          s = f / zc;
        ms.push({ k, a, zc, s, cx: W / 2 + Math.sin(a) * s });
      }
      ms.sort((p, q) => q.zc - p.zc);
      for (const m of ms) {
        const { k, s, cx } = m,
          c = 0.45 + 0.55 * Math.abs(Math.cos(m.a)),
          base = hz + eye * s,
          hg = s,
          top = base - hg,
          sw = hg * 0.3 * c,
          on = k === sp,
          fog = clamp(1.5 - (m.zc - 1.2) * 0.55, 0.35, 1),
          al = (on ? 1 : 0.5) * fog;
        const gr = X.createLinearGradient(cx - sw / 2, 0, cx + sw / 2, 0);
        gr.addColorStop(0, '#121212');
        gr.addColorStop(0.5, '#070707');
        gr.addColorStop(1, '#010101');
        X.fillStyle = gr;
        X.fillRect(cx - sw / 2, top, sw, hg);
        X.strokeStyle = A('r', on ? 0.6 : 0.18 * fog);
        X.lineWidth = 1;
        X.strokeRect(cx - sw / 2, top, sw, hg);
        const q = hg / S.R;
        X.globalAlpha = al;
        put(S.seele, cx, top + hg * 0.1, q, c);
        put(S.num[k], cx, top + hg * 0.33, q, c);
        X.globalAlpha = on && blink(lt, 2.5) ? 1 : al * 0.8;
        put(S.sound, cx, top + hg * 0.9, q, c);
        X.globalAlpha = 1;
        if (on) {
          const nb = 9,
            bw = (sw * 0.6) / nb;
          for (let b = 0; b < nb; b++) {
            const v = 0.15 + 0.85 * Math.abs(n1(b * 0.7 + lt * 9));
            FR(cx - sw * 0.3 + b * bw, top + hg * 0.78 - v * hg * 0.2, bw - 2, v * hg * 0.2, A('r', 0.85));
          }
        }
      }
      const ln = lines[li];
      if (fitKey !== li + '|' + W + 'x' + H) {
        fitFs = Math.min(
          fit(ln[0], z => FM(z, 700), W * 0.9, 40),
          H * 0.05
        );
        fitKey = li + '|' + W + 'x' + H;
      }
      const fs = fitFs;
      T(ln[0], W / 2, H * 0.86, FM(fs, 700), A('w', 0.95), 'center', 'middle');
      T(ln[1], W / 2, H * 0.86 + fs * 1.25, FC(fs * 0.62, 600), A('w', 0.7), 'center', 'middle');
      T(
        'SEELE // 人類補完委員会 // SOUND ONLY',
        W * 0.03,
        H * 0.05,
        FM(Math.min(16, W * 0.03), 700),
        A('r', 0.75),
        'left',
        'middle'
      );
    },
  };
});
