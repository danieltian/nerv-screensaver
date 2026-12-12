import { H, W, X } from '../core/canvas.js';
import { TAU, chance, mkOnce, n1, pick, ri, rr } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, T, TS, fit } from '../core/type.js';
import { L, SR, banner, blink } from '../core/draw.js';
import { unitsForEra } from '../core/vocab.js';
import { cue } from '../audio/music.js';
import { sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

const ACT_STEPS = [
  ['主電源 接続', 'MAIN POWER CONNECTED'],
  ['全回路 動力伝達', 'POWER TO ALL CIRCUITS'],
  ['エントリープラグ 挿入', 'ENTRY PLUG INSERTED'],
  ['プラグ固定 終了', 'PLUG LOCKED'],
  ['LCL 注水', 'LCL INJECTION'],
  ['LCL 電化', 'LCL ELECTROLYSIS'],
  ['第一次接続 開始', 'FIRST CONNECTION START'],
  ['A10神経接続 異常なし', 'A10 NERVE LINK NOMINAL'],
  ['初期コンタクト 問題なし', 'INITIAL CONTACT CLEAR'],
  ['双方向回線 開放', 'BIDIRECTIONAL LINE OPEN'],
  ['ハーモニクス 全て正常値', 'HARMONICS ALL NORMAL'],
  ['シンクログラフ 安定', 'SYNCHROGRAPH STABLE'],
  ['絶対境界線 突破', 'ABSOLUTE BORDERLINE CLEARED'],
  ['第1ロックボルト 解除', 'LOCK BOLT 1 RELEASED'],
  ['アンビリカルブリッジ 移動', 'UMBILICAL BRIDGE CLEAR'],
  ['第1・第2拘束具 除去', 'RESTRAINTS 1・2 REMOVED'],
  ['安全装置 解除', 'SAFETIES RELEASED'],
  ['射出口へ 移動', 'MOVING TO LAUNCH PAD'],
  ['進路 クリア', 'ROUTE CLEAR'],
  ['発進準備 完了', 'READY FOR LAUNCH'],
];
function pickSteps() {
  const s = ACT_STEPS.slice(0, 2);
  for (let i = 2; i < ACT_STEPS.length - 1; i++) if (chance(0.6)) s.push(ACT_STEPS[i]);
  while (s.length > 12) s.splice(ri(2, s.length - 1), 1);
  s.push(ACT_STEPS[ACT_STEPS.length - 1]);
  return s;
}
EV('activate', { tv: 2.5, eoe: 1, rb: 2 }, 'plan', () => {
  const u = pick(unitsForEra()),
    bz = chance(0.2),
    st = pickSteps(),
    tg = rr(36, 74),
    iv = 0.6,
    once = mkOnce();
  return {
    dur: 14,
    draw(lt) {
      /* portrait (W < H): the list used to take the top half in small type with the ring alone in the bottom half.
         There the header is larger, the ring and its harmonics sit at the foot of the screen, and the list fills
         everything above them; on a phone each row is two lines (the English under the Japanese), as the width has
         no room for both side by side. */
      const port = W < H,
        nar = W < H * 1.15,
        lx = port ? W * 0.05 : W * 0.04,
        lw = port ? W * 0.9 : nar ? W * 0.92 : W * 0.44,
        ly = port ? H * 0.025 : H * 0.06,
        hf = port ? Math.min(W * 0.12, H * 0.06) : Math.min(H * 0.06, W * 0.05),
        two = port && lw < 560,
        pR = Math.min(W * 0.27, H * 0.115), // the portrait ring's radius
        pY = H * 0.975 - pR * 1.9; // and its centre: the harmonics box ends at the foot
      TS(u.jp, lx, ly + hf, FM(hf), A('a'), hf * 0.02, 'left', 'alphabetic');
      const sub = `EVANGELION ${u.en} // ACTIVATION SEQUENCE`,
        sf = port
          ? Math.min(
              hf * 0.38,
              fit(sub, z => FB(z, 800), lw, 99)
            )
          : hf * 0.38; // portrait: fits the width
      T(sub, lx, ly + hf * 1.55, FB(sf, 800), A('a', 0.85), 'left', 'middle');
      const n = Math.min(st.length, Math.floor(lt / iv) + 1),
        top = ly + hf * 2.1,
        avail = (port ? pY - pR * 1.32 : nar ? H * 0.5 : H * 0.9) - top,
        rh = Math.min(H * (two ? 0.065 : 0.05), avail / st.length);
      for (let i = 0; i < n; i++) {
        once('s' + i, true, () => sfx('blip', 1300 + i * 60));
        const s = st[i],
          ry = top + i * rh,
          done = i < n - 1 || lt > st.length * iv + 0.4;
        if (two) {
          // the English in the condensed face, so it can be set larger in the narrow column
          T(s[0], lx, ry + rh * 0.34, FM(rh * 0.44, 700), A('a'), 'left', 'middle');
          T(s[1], lx, ry + rh * 0.76, FC(rh * 0.34, 700), A('a', 0.65), 'left', 'middle');
        } else {
          T(s[0], lx, ry + rh * 0.5, FM(rh * 0.48, 700), A('a'), 'left', 'middle');
          if (lw > 420) T(s[1], lx + lw * 0.52, ry + rh * 0.5, FB(rh * 0.36, 800), A('a', 0.65), 'left', 'middle');
        }
        T(
          done ? 'OK' : '···',
          lx + lw,
          ry + rh * 0.5,
          FB(rh * 0.5, 900),
          A(done ? 'g' : 'b', done ? 1 : blink(lt, 4) ? 1 : 0.3),
          'right',
          'middle'
        );
        X.strokeStyle = A('a', 0.18);
        X.lineWidth = 1;
        L(lx, ry + rh - 0.5, lx + lw, ry + rh - 0.5);
      }
      const rx = nar ? W / 2 : W * 0.74,
        ry = port ? pY : nar ? H * 0.76 : H * 0.44,
        R0 = port ? pR : nar ? Math.min(W * 0.3, H * 0.14) : Math.min(W * 0.17, H * 0.27),
        bzOn = bz && lt > 8.5;
      if (bzOn)
        once('bz', true, () => {
          cue('db');
          sfx('roar');
          sfx('klaxon');
        });
      let sv = tg * (1 - Math.exp(-Math.max(0, lt - 2.5) * 0.5)) + n1(lt * 3) * 0.5;
      if (bzOn) sv = tg + Math.pow(lt - 8.5, 2) * 55 + Math.abs(n1(lt * 17)) * 40;
      sv = Math.max(0, sv);
      X.lineWidth = R0 * 0.14;
      X.strokeStyle = A('a', 0.14);
      X.beginPath();
      X.arc(rx, ry, R0, 0, TAU);
      X.stroke();
      X.strokeStyle = A(bzOn ? 'r' : 'g', 0.95);
      X.beginPath();
      X.arc(rx, ry, R0, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, sv / 100));
      X.stroke();
      if (sv > 100) {
        X.strokeStyle = A('r', 0.95);
        X.lineWidth = R0 * 0.07;
        X.beginPath();
        X.arc(rx, ry, R0 * 0.8, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, (sv - 100) / 300));
        X.stroke();
      }
      X.lineWidth = 1.5;
      X.strokeStyle = A('a', 0.55);
      X.beginPath();
      for (let i = 0; i < 100; i++) {
        const a = -Math.PI / 2 + (i / 100) * TAU,
          l = i % 10 ? R0 * 0.04 : R0 * 0.1;
        X.moveTo(rx + Math.cos(a) * R0 * 1.12, ry + Math.sin(a) * R0 * 1.12);
        X.lineTo(rx + Math.cos(a) * (R0 * 1.12 + l), ry + Math.sin(a) * (R0 * 1.12 + l));
      }
      X.stroke();
      T(sv.toFixed(2) + '%', rx, ry, FB(R0 * 0.36, 900), A(bzOn ? 'r' : 'w'), 'center', 'middle');
      // (portrait's ring is smaller: its two labels are set a little larger)
      T('SYNCHRO RATE', rx, ry + R0 * 0.34, FB(R0 * (port ? 0.125 : 0.1), 800), A('a'), 'center', 'middle');
      T(u.pl, rx, ry - R0 * 0.34, FB(R0 * (port ? 0.115 : 0.09), 800), A('a', 0.75), 'center', 'middle');
      if (!nar || port) {
        const hx = rx - R0 * 1.2,
          hw = R0 * 2.4,
          hy = ry + R0 * 1.4,
          hh = Math.min(H * 0.12, R0 * 0.5);
        SR(hx, hy, hw, hh, A('a', 0.35), 1.5);
        for (let k = 0; k < 3; k++) {
          X.strokeStyle = A(['g', 'b', 'm'][k], 0.9);
          X.lineWidth = 2;
          X.beginPath();
          for (let px = 0; px <= hw; px += 3) {
            const v =
                Math.sin(px * 0.05 * (k + 1) + lt * (2 + k)) * 0.5 + n1(px * 0.1 + lt * 5 + k * 9) * (bzOn ? 1.2 : 0.2),
              yy = hy + (hh * (k + 1)) / 4 + v * hh * 0.12;
            px ? X.lineTo(hx + px, yy) : X.moveTo(hx + px, yy);
          }
          X.stroke();
        }
        const hfz = port ? Math.max(13, R0 * 0.13) : 13;
        T('HARMONICS', hx, hy - 5, FB(hfz, 800), A('a', 0.85), 'left', 'bottom');
        T(bzOn ? 'ABNORMAL' : 'NORMAL', hx + hw, hy - 5, FB(hfz, 800), A(bzOn ? 'r' : 'g'), 'right', 'bottom');
      }
      if (lt > 10.6) {
        once('L', true, () => {
          cue('db');
          if (!bzOn) sfx('launch');
        });
        if (bzOn) {
          if (blink(lt, 3, 0.65)) banner(lt, '暴走', 'BERSERK // PILOT SIGNAL LOST // 制御不能', 'r', 10.6);
        } else banner(lt, '発進', `EVANGELION ${u.en} // LIFT OFF`, 'a', 10.6);
      }
    },
  };
});
