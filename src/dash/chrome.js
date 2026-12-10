import { state } from '../core/state.js';
import { BOTH, H, TOPH, W, X } from '../core/canvas.js';
import { pad } from '../core/util.js';
import { A, CEL, E } from '../core/era.js';
import { FB, FC, FM, FT, MW, T, TS } from '../core/type.js';
import { FR, L, SR, blink } from '../core/draw.js';
import { LOGO } from '../core/logo.js';
import { DOW } from '../core/vocab.js';
import { drawPanel, makePanel } from './layout.js';

/* ---------- chrome (status bar + ticker) ---------- */
const STATUS = {
  normal: ['NORMAL OPERATION', '通常業務', 'a'],
  caution: ['CAUTION', '第二種警戒態勢', 'b'],
  alert: ['EMERGENCY', '第一種戦闘配置', 'r'],
};
const MAGI_N = ['MELCHIOR', 'BALTHASAR', 'CASPER'];
function drawTop(s) {
  const h = TOPH,
    red = s.alert === 'alert',
    k = red ? 'r' : 'a',
    cel = CEL();
  FR(0, 0, W, h, cel ? '#000' : A(k, red && blink(state.now, 1) ? 0.16 : 0.06));
  if (cel && red && blink(state.now, 1)) FR(0, 0, W, h, A('r', 0.16));
  X.strokeStyle = A(k, 0.9);
  X.lineWidth = cel ? 3 : 1.5;
  L(0, h - (cel ? 1.5 : 0.5), W, h - (cel ? 1.5 : 0.5));
  if (!cel) {
    X.lineWidth = 1;
    X.beginPath();
    for (let x = 0; x < W; x += 10) {
      X.moveTo(x + 0.5, h);
      X.lineTo(x + 0.5, h + (x % 50 ? 2 : 5));
    }
    X.stroke();
  }
  const fs = h * 0.64,
    org = s.org,
    ok = org === 'WILLE' ? 'b' : k;
  let x = 14;
  if (org === 'NERV' && LOGO.ok) {
    const lh = h * 0.84,
      lw = lh * LOGO.ar;
    X.save();
    X.globalAlpha = red && !blink(state.now, 2) ? 0.55 : 1;
    X.drawImage(LOGO, x, (h - lh) / 2 - (cel ? 1 : 0), lw, lh);
    X.restore();
    x += lw + h * 0.22;
  }
  TS(org, x, h * 0.54, FM(fs), A(ok), fs * 0.02, 'left', 'middle', 0.92);
  x += MW(org, FM(fs)) * 0.92 + 14;
  const d = new Date(),
    yr = E.yr || d.getFullYear(),
    ds = `${yr}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${DOW[d.getDay()]}`,
    ts = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  const tf = cel ? FB(h * 0.42, 800) : FT(h * 0.42),
    df = FT(h * 0.22),
    cw = Math.max(MW(ts, tf), MW(ds, df));
  T(ts, W - 14, h * 0.42, tf, A('w', 0.95), 'right', 'middle');
  T(ds, W - 14, h * 0.8, df, A(k, 0.8), 'right', 'middle');
  let rx = W - 14 - cw - 16;
  const s1 = org === 'WILLE' ? '反ネルフ組織 ヴィレ' : '特務機関ネルフ',
    f1 = FM(h * 0.25, 700),
    f2 = FC(h * 0.23, 600),
    sw = Math.max(MW(s1, f1), MW(s.loc, f2));
  if (rx - x > sw + 30) {
    X.strokeStyle = A(k, 0.5);
    X.lineWidth = 1.5;
    L(x, h * 0.18, x, h * 0.82);
    x += 10;
    T(s1, x, h * 0.36, f1, A(ok), 'left', 'middle');
    T(s.loc, x, h * 0.7, f2, A(k, 0.65), 'left', 'middle');
    x += sw + 18;
  }
  const lw = Math.min(92, h * 2.1),
    lh = h * 0.5;
  if (rx - 3 * (lw + 4) > x + 40) {
    for (let i = 2; i >= 0; i--) {
      const lx = rx - lw,
        good = s.magi[i];
      FR(lx, h * 0.25, lw, lh, good ? A('g', 0.9) : A('r', blink(state.now, 2) ? 0.95 : 0.3));
      T(MAGI_N[i], lx + lw / 2, h * 0.5 + 1, FB(lh * 0.5, 800), '#000', 'center', 'middle');
      rx = lx - 4;
    }
    rx -= 12;
  }
  const st = STATUS[s.alert],
    avail = rx - x;
  if (avail > 150) {
    const bw = Math.min(avail - 6, 380),
      bx = rx - bw,
      by = h * 0.2,
      bh = h * 0.6,
      on = s.alert !== 'normal' && blink(state.now, s.alert === 'alert' ? 2 : 0.8, 0.6);
    if (on) FR(bx, by, bw, bh, A(st[2], 0.92));
    else SR(bx + 1, by + 1, bw - 2, bh - 2, A(st[2], 0.7), cel ? 2 : 1);
    const ef = FB(bh * 0.56, 800),
      jf = FM(bh * 0.5, 700);
    T(st[0], bx + 10, by + bh / 2 + 1, ef, on ? '#000' : A(st[2]), 'left', 'middle');
    if (MW(st[0], ef) + MW(st[1], jf) + 34 < bw)
      T(st[1], bx + bw - 10, by + bh / 2 + 1, jf, on ? '#000' : A(st[2], 0.85), 'right', 'middle');
  }
}
function drawBot(s) {
  const h = BOTH,
    y = H - h;
  FR(0, y, W, h, A('a', 0.05));
  X.strokeStyle = A('a', 0.7);
  X.lineWidth = 1;
  L(0, y + 0.5, W, y + 0.5);
  const tf = FC(h * 0.64, 700),
    tw = MW('INFO', tf) + 18;
  FR(0, y, tw, h, A(s.alert === 'alert' ? 'r' : 'a'));
  T('INFO', tw / 2, y + h / 2 + 1, tf, '#000', 'center', 'middle');
  const r = W > 560 ? `${E.name} // FRAME ${pad(state.frameNo % 1000000, 6)}` : '',
    rf = FT(h * 0.48),
    rw = r ? MW(r, rf) + 18 : 6;
  if (r) T(r, W - 8, y + h / 2 + 1, rf, A('a', 0.6), 'right', 'middle');
  X.save();
  X.beginPath();
  X.rect(tw + 6, y, W - tw - rw - 12, h);
  X.clip();
  const f = FC(h * 0.56, 600),
    tl = MW(s.tick, f),
    off = (state.now * 70) % tl;
  T(s.tick, tw + 6 - off, y + h / 2 + 1, f, A('a', 0.9), 'left', 'middle');
  T(s.tick, tw + 6 - off + tl, y + h / 2 + 1, f, A('a', 0.9), 'left', 'middle');
  X.restore();
}
export function drawDash(dt) {
  const s = state.scene;
  drawTop(s);
  if (!CEL()) drawBot(s);
  for (let i = 0; i < s.panels.length; i++) {
    let p = s.panels[i];
    if (state.now > p.die) {
      p = s.panels[i] = makePanel(p, state.now + 0.12, s.used);
    }
    drawPanel(p, dt);
  }
}
