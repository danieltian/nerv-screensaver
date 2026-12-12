import { H, W, X } from '../core/canvas.js';
import { TAU, chance, clamp, mkOnce, quant, rr } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FM, FT, FX, MW, T, TS } from '../core/type.js';
import { FR, L, banner, blink, brackets } from '../core/draw.js';
import { REGIONS } from '../core/vocab.js';
import { cue } from '../audio/music.js';
import { sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// Portrait (a phone held upright): the narrow stack (title, region table, scope) laid out for the height, with the
// scope's corrections under it in two columns (the narrow landscape drops them) and type sized to the width. The scope
// takes the height it needs first (with its CHARGE bar and the corrections), the table the rest. null in landscape.
function por() {
  if (W >= H) return null;
  const hf = Math.min(W * 0.085, H * 0.045),
    ty = H * 0.03,
    px = W * 0.04,
    py = ty + hf * 2.1,
    cf = Math.min(W * 0.04, H * 0.02),
    R0 = Math.min(W * 0.36, H * 0.155),
    cy = H * 0.975 - cf * 4.1 - R0 * 1.22,
    tf = hf * 0.45,
    tb = cy - R0 * 1.25 - cf * 0.6 - H * 0.02 - tf * 1.4;
  return { hf, ty, px, pw: W - 2 * px, py, ph: (tb - py) / REGIONS.length, tf, cf, R0, cx: W / 2, cy };
}
EV('yashima', { tv: 1, eoe: 0, rb: 3 }, 'plan', () => {
  const rg = REGIONS.map(r => ({ r, s: rr(0.11, 0.2) })),
    hit = chance(0.72),
    fT = 9.2,
    tang = rr(0, TAU),
    once = mkOnce();
  const cr = [
    ['地球自転', 'EARTH ROTATION'],
    ['重力', 'GRAVITY'],
    ['地磁気', 'GEOMAGNETIC'],
    ['気温', 'TEMPERATURE'],
    ['大気密度', 'AIR DENSITY'],
  ].map(c => ({ c, v: rr(-0.02, 0.02) }));
  return {
    dur: 13.5,
    draw(lt) {
      once('ch', true, () => sfx('charge', fT));
      const Q = por(),
        nar = W < H * 1.1,
        hf = Q ? Q.hf : Math.min(H * 0.06, W * 0.06),
        k = clamp(lt / fT, 0, 1),
        hx = Q ? Q.px : W * 0.03,
        hy = Q ? Q.ty : H * 0.04,
        sub = 'OPERATION YASHIMA // POSITRON SNIPER RIFLE';
      TS('ヤシマ作戦', hx, hy + hf, FM(hf), A('a'), hf * 0.02, 'left', 'alphabetic', 0.9);
      if (Q) {
        const f = FB(hf * 0.36, 800);
        T(sub, hx, hy + hf * 1.5, f, A('a', 0.85), 'left', 'middle', Math.min(1, Q.pw / MW(sub, f)));
      } else T(sub, W * 0.03, H * 0.04 + hf * 1.5, FB(hf * 0.32, 800), A('a', 0.85), 'left', 'middle');
      const px = Q ? Q.px : W * 0.03,
        pw = Q ? Q.pw : nar ? W * 0.94 : W * 0.32,
        py = Q ? Q.py : H * 0.04 + hf * 2.1,
        ph = Q ? Q.ph : (nar ? H * 0.32 : H * 0.6) / rg.length;
      let tot = 0;
      rg.forEach((o, i) => {
        const v = clamp(lt * o.s, 0, 1),
          yy = py + i * ph,
          fs = Q ? Math.min(W * 0.042, ph * 0.55) : Math.min(15, ph * 0.5);
        tot += v;
        if (v >= 1) once('r' + i, true, () => sfx('blip', 2000));
        T(o.r[0], px, yy + ph / 2, FM(fs, 700), A('a'), 'left', 'middle');
        T(o.r[1], px + fs * 3.4, yy + ph / 2, FB(fs * 0.75, 800), A('a', 0.65), 'left', 'middle');
        const bx = px + pw * 0.44,
          bw = pw * 0.4,
          n = 16;
        for (let s = 0; s < n; s++)
          FR(
            bx + (s * bw) / n,
            yy + ph * 0.26,
            bw / n - 2.5,
            ph * 0.48,
            s / n < v ? A(v >= 1 ? 'g' : 'b', 0.9) : A('a', 0.12)
          );
        T(
          v >= 1 ? 'OK' : `${Math.round(v * 100)}%`,
          px + pw,
          yy + ph / 2,
          FT(fs),
          A(v >= 1 ? 'g' : 'w'),
          'right',
          'middle'
        );
      });
      T(
        `TOTAL ${Math.round((tot / rg.length) * 180e6).toLocaleString('en-US')} kW`,
        px + pw,
        py + rg.length * ph + 4,
        FT(Q ? Q.tf : Math.min(19, hf * 0.4)),
        A('w'),
        'right',
        'top'
      );
      const cx = Q ? Q.cx : nar ? W / 2 : W * 0.68,
        cy = Q ? Q.cy : nar ? H * 0.76 : H * 0.45,
        R0 = Q ? Q.R0 : nar ? Math.min(W * 0.34, H * 0.15) : Math.min(W * 0.22, H * 0.3);
      X.lineWidth = 2.5;
      X.strokeStyle = A('a', 0.8);
      X.beginPath();
      X.arc(cx, cy, R0, 0, TAU);
      X.stroke();
      X.lineWidth = 1.5;
      X.strokeStyle = A('a', 0.3);
      [0.6, 0.25].forEach(f => {
        X.beginPath();
        X.arc(cx, cy, R0 * f, 0, TAU);
        X.stroke();
      });
      X.strokeStyle = A('a', 0.55);
      X.lineWidth = 1.5;
      X.beginPath();
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * TAU + lt * 0.1,
          l = i % 6 ? R0 * 0.04 : R0 * 0.09;
        X.moveTo(cx + Math.cos(a) * R0, cy + Math.sin(a) * R0);
        X.lineTo(cx + Math.cos(a) * (R0 + l), cy + Math.sin(a) * (R0 + l));
      }
      X.stroke();
      X.strokeStyle = A('a', 0.45);
      L(cx - R0 * 1.15, cy, cx + R0 * 1.15, cy);
      L(cx, cy - R0 * 1.15, cx, cy + R0 * 1.15);
      const off = (1 - k) * (1 - k) * R0 * 0.55,
        tx = cx + Math.cos(tang + lt * 0.6) * off,
        ty = cy + Math.sin(tang + lt * 0.6) * off;
      if (!(lt > fT + 0.3 && hit)) {
        X.save();
        X.translate(tx, ty);
        X.rotate(Math.PI / 4 + lt);
        X.strokeStyle = A('c');
        X.lineWidth = 2.5;
        X.strokeRect(-R0 * 0.07, -R0 * 0.07, R0 * 0.14, R0 * 0.14);
        X.restore();
      }
      brackets(cx - R0 * 0.18, cy - R0 * 0.18, R0 * 0.36, R0 * 0.36, R0 * 0.06, A(k >= 1 ? 'r' : 'g'), 3);
      const cf = Q ? Q.cf : Math.min(15, W * 0.026),
        chg = clamp(lt / (fT - 0.4), 0, 1),
        cbx = cx - R0 + cf * 4.8,
        cbw = R0 * 2 - cf * 4.8;
      T('CHARGE', cx - R0, cy - R0 * 1.25, FB(cf, 800), A('a'), 'left', 'middle');
      for (let i = 0; i < 20; i++)
        FR(
          cbx + (i * cbw) / 20,
          cy - R0 * 1.25 - cf * 0.4,
          cbw / 20 - 2.5,
          cf * 0.8,
          i / 20 < chg ? A(chg >= 1 ? 'r' : 'b', 0.92) : A('a', 0.12)
        );
      if (Q)
        // portrait: the corrections in two columns across the width under the scope, labels squeezed to fit
        cr.forEach((o, i) => {
          const v = o.v * (1 - k) * (1 - k),
            cw = pw / 2 - cf * 0.5,
            xx = px + (i % 2) * (cw + cf),
            yy = cy + R0 * 1.22 + Math.floor(i / 2) * cf * 1.55,
            s = `${o.c[0]} ${o.c[1]}`,
            f = FX(o.c[0], cf * 0.85, 700),
            val = k >= 1 ? 'OK' : (v >= 0 ? '+' : '') + v.toFixed(4),
            vf = FT(cf * 0.9),
            room = cw - MW('+0.0000', vf) - cf * 0.5;
          T(s, xx, yy, f, A('a', 0.8), 'left', 'top', Math.min(1, room / MW(s, f)));
          T(val, xx + cw, yy, vf, A(k >= 1 ? 'g' : 'w'), 'right', 'top');
        });
      else if (!nar)
        cr.forEach((o, i) => {
          const v = o.v * (1 - k) * (1 - k),
            col = i % 2,
            row = Math.floor(i / 2),
            xx = cx - R0 + col * R0 * 1.1,
            yy = cy + R0 * 1.22 + row * cf * 1.55;
          T(`${o.c[0]} ${o.c[1]}`, xx, yy, FX(o.c[0], cf * 0.85, 700), A('a', 0.8), 'left', 'top');
          T(
            k >= 1 ? 'OK' : (v >= 0 ? '+' : '') + v.toFixed(4),
            xx + R0 * 1.02,
            yy,
            FT(cf * 0.9),
            A(k >= 1 ? 'g' : 'w'),
            'right',
            'top'
          );
        });
      if (lt > fT - 1.4 && lt < fT) {
        once('w', true, () => {
          cue('db');
          sfx('lock');
        });
        if (blink(lt, 4)) banner(lt, '撃て', 'FIRE // 最終安全装置 解除', 'r', fT - 1.4);
      }
      if (lt >= fT) once('x', true, () => sfx('fire'));
      if (lt >= fT && lt < fT + 0.12) FR(0, 0, W, H, 'rgba(255,255,255,.9)');
      if (lt >= fT && lt < fT + 1.2) {
        /* The shot, seen down the scope (owner's request: not a beam from the corner). The rifle fires straight
           ahead, so the beam is a burst on the crosshair that shrinks to a point as it races away: a white core
           in a blue halo, a corkscrew of streaks drawn into the centre and two blast rings pushed out to the
           scope's edge. A hit ends in a small starburst on the target. Stepped on twos (12 fps) like a cel
           effect, inside the scope's circle. */
        const s = quant(lt - fT, 12),
          u = s / 1.2,
          shrink = (1 - u) ** 1.6;
        X.save();
        X.beginPath();
        X.arc(cx, cy, R0, 0, TAU);
        X.clip();
        for (const [d, c] of [
          [0, 'w'],
          [0.17, 'c'],
        ]) {
          const q = (s - d) / 0.55;
          if (q <= 0 || q >= 1) continue;
          X.strokeStyle = A(c, 1 - q);
          X.lineWidth = R0 * 0.07 * (1 - q) + 1;
          X.beginPath();
          X.arc(cx, cy, R0 * (0.2 + 0.85 * q), 0, TAU);
          X.stroke();
        }
        const n = 16,
          rot = s * 4,
          r1 = R0 * (0.06 + 0.3 * shrink),
          r2 = R0 * (0.35 + 0.6 * shrink);
        X.lineCap = 'round';
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + rot;
          X.strokeStyle = A(i % 2 ? 'c' : 'w', 0.9 * shrink + 0.1);
          X.lineWidth = R0 * 0.03 * shrink + 1;
          L(cx + Math.cos(a + 0.45) * r2, cy + Math.sin(a + 0.45) * r2, cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        }
        X.lineCap = 'butt';
        const rc = R0 * 0.34 * shrink + 2;
        X.fillStyle = A('c', 0.55);
        X.beginPath();
        X.arc(cx, cy, rc * 1.6, 0, TAU);
        X.fill();
        X.fillStyle = A('w');
        X.beginPath();
        X.arc(cx, cy, rc, 0, TAU);
        X.fill();
        if (hit && s >= 0.75) {
          // the beam arrives: a four-point starburst on the target, held two drawings, then smaller
          const b = R0 * (s < 0.92 ? 0.2 : 0.1);
          X.fillStyle = A('w');
          X.beginPath();
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * TAU,
              r = i % 2 ? b * 0.18 : b;
            X.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
          }
          X.closePath();
          X.fill();
        }
        X.restore();
      }
      if (lt > fT + 1) {
        once('b', true, () => sfx(hit ? 'stamp' : 'ng'));
        banner(
          lt,
          hit ? '目標 殲滅' : '外れた',
          hit ? 'TARGET DESTROYED // パターン青 消滅' : 'MISS // 第2射 用意 // RECHARGING',
          hit ? 'g' : 'r',
          fT + 1
        );
      }
    },
  };
});
