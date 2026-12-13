import { X } from '../core/canvas.js';
import { chance, clamp, flip, hash, mkOnce, pad, quant, ri, rr } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, MW, T, TI, fit } from '../core/type.js';
import { FR, L, SR, flickered, lbox, mbox } from '../core/draw.js';
import { big, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24,
  snap = t => Math.round(t * 24) * AF,
  D2R = Math.PI / 180;
// a run's trapezoid profile (accelerate, cruise, brake), 0–1 in and out
const prof = u => {
  const a = 0.3,
    v = 1 / (1 - a);
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  if (u < a) return (0.5 * v * u * u) / a;
  if (u < 1 - a) return 0.5 * v * a + v * (u - a);
  return 1 - (0.5 * v * (1 - u) ** 2) / a;
};
const NB = 12, // bolts
  NR = 3, // lock rings, one per key
  RR = [
    [0.47, 0.57],
    [0.34, 0.44],
    [0.21, 0.31],
  ]; // the rings' inner and outer radii, outer ring first, as fractions of the door's radius
const SM = {
  stby: ['AWAITING KEYHOLDERS', '鍵待機', 'a'],
  run: ['UNLOCK SEQUENCE IN PROGRESS', '照合中', 'r'],
  vent: ['SEAL RELEASE // VENTING', '気密解除', 'b'],
  fin: ['UNLOCKED', '解錠', 'g'],
  denied: ['ACCESS DENIED // RELOCK', '認証拒否', 'r'],
};

/* Vault locks, NERV version: the MAGI outline shot (v4-S32 / 103217): one thin frame round the screen, giant boxed
   kanji in its top corners (保管庫 and 解錠) between double rules, a code block under the first and a red status box
   (照合中 …) under the second, and in the middle the door as a thin line drawing: the jamb, twelve radial bolts
   reaching into it, three lock rings with their notches and the white index line, the handwheel, the seal dashed
   round the rim.
   - three key readers as small boxes: their six digits rolling on twos and locking left to right, then solid
     ACCEPTED green (or REJECTED red, two digits wrong);
   - each accepted key turns its ring in 7.5° detents into line (green) and draws its four bolts, one by one, while
     the handwheel turns; the count of drawn bolts in a box;
   - with all twelve out the seal vents (the code block's SEAL kPa runs down) and the door swings open on its hinge
     in steps over the passage behind; a green UNLOCKED / 解錠 card, swapping on and off at 2.5 a second, then held;
   - in about 40 % (?v=denied|open) the third key is REJECTED: its ring BLOCKED red, a red ACCESS DENIED / 認証拒否
     card, the aligned rings spin back off the index and the drawn bolts drive home in reverse order.
   Same keys, schedule and sounds as the original (vault.js). */
EVN('vault', { tv: 1.2, eoe: 1.3, rb: 1.0 }, 'tension', () => {
  // the original's setup, draw for draw (the version slider replays the same random state into either make())
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    denied = pin === 'denied' || (pin !== 'open' && chance(0.4)),
    lvl = ri(9, 16),
    door = ri(1, 6),
    clk0 = ri(1, 20) * 3600 + ri(0, 59) * 60 + ri(0, 59),
    codes = [0, 1, 2].map(() => Array.from({ length: 6 }, () => ri(0, 9))),
    ids = [0, 1, 2].map(() => `${ri(16, 255).toString(16).toUpperCase().padStart(2, '0')}-${pad(ri(1, 99))}`),
    a0 = [0, 1, 2].map(k => ri(6, 20) * 7.5 * (k % 2 ? -1 : 1)), // ring offsets, degrees
    aBack = [0, 1].map(k => ri(6, 18) * 7.5 * (k % 2 ? 1 : -1)), // denied: where the aligned rings spin back to
    P0 = ri(290, 340), // seal pressure, kPa
    bad = [ri(0, 2), ri(3, 5)]; // denied: the third key's mismatched digits
  // ---- the schedule ----
  const KD = snap(rr(2.0, 2.2)),
    tK = [0.6, 0.6 + KD, 0.6 + 2 * KD].map(snap), // a key goes into its reader
    tA = tK.map(t => t + 18 * AF), // ... and is accepted (or not)
    TT = snap(0.75),
    tR0 = tA.map(t => t + 3 * AF), // its ring turns
    tR1 = tR0.map(t => t + TT),
    BT = 4 * AF, // a bolt's stroke
    tBw = new Array(NB).fill(1e9), // a bolt starts to withdraw
    tBh = new Array(NB).fill(1e9); // denied: a bolt starts back home
  for (let k = 0; k < NR; k++) {
    if (denied && k === 2) continue;
    for (let j = 0; j < 4; j++) tBw[k + 3 * j] = tR1[k] + (2 + 5 * j) * AF;
  }
  const tD = denied ? tA[2] : 1e9,
    tRB0 = tD + 12 * AF, // denied: the aligned rings spin back
    TB = snap(0.6);
  let tEnd;
  if (denied) {
    const drawn = tBw
      .map((t, i) => [t, i])
      .filter(q => q[0] < 1e9)
      .sort((p, q) => q[0] - p[0]);
    drawn.forEach(([, i], j) => (tBh[i] = tD + (14 + 4 * j) * AF));
    tEnd = Math.max(...drawn.map(([, i]) => tBh[i])) + BT;
  }
  const tBolts = denied ? 1e9 : Math.max(...tBw) + BT,
    tV0 = tBolts + 6 * AF,
    TV = snap(0.9),
    tV1 = tV0 + TV,
    tS0 = tV1 + 4 * AF,
    TS0 = snap(1.0),
    DUR = denied ? Math.max(9.5, tEnd + 2.4) : tS0 + TS0 + 1.6;

  // ---- states at time t (on twos) ----
  const u = (t, a, d) => clamp((t - a) / d, 0, 1);
  function ringA(k, t) {
    let a = a0[k];
    if (t >= tR0[k] && !(denied && k === 2)) a = a0[k] * (1 - prof(u(t, tR0[k], TT)));
    if (denied && k < 2 && t >= tRB0) a = aBack[k] * prof(u(t, tRB0, TB));
    return Math.round(a / 7.5) * 7.5;
  }
  function ringSt(k, t) {
    if (denied && k === 2 && t >= tD) return 'BLOCKED';
    if (denied && k < 2 && t >= tRB0) return t < tRB0 + TB ? 'RESET' : 'OFFSET';
    if (t < tR0[k] || (denied && k === 2)) return 'OFFSET';
    return t < tR1[k] ? 'TURN' : 'ALIGNED';
  }
  function boltW(i, t) {
    let w = t >= tBw[i] ? u(t, tBw[i], BT) : 0;
    if (t >= tBh[i]) w = 1 - u(t, tBh[i], BT);
    return Math.round(w * 2) / 2;
  }
  const boltSt = (i, t) => {
    const w = boltW(i, t);
    return w === 0 ? (t >= tBh[i] ? 'HOME' : 'LOCK') : w === 1 ? 'OPEN' : 'MOVE';
  };
  function keySt(k, t) {
    if (t < tK[k]) return 'WAIT';
    if (t < tA[k]) return 'READ';
    return denied && k === 2 ? 'REJECT' : 'ACCEPT';
  }
  // the digits a reader shows: dashes, rolling, then the code locking left to right
  function keyDigits(k, t) {
    if (t < tK[k]) return { s: '------', red: [] };
    const af = Math.floor(t * 12);
    let s = '';
    const red = [];
    for (let d = 0; d < 6; d++) {
      const lock = t >= tK[k] + (6 + 2 * d) * AF;
      let v = lock ? codes[k][d] : Math.floor(hash(af * 0.71 + k * 13.3 + d * 3.1) * 10);
      if (lock && denied && k === 2 && bad.includes(d)) {
        v = (codes[k][d] + 3 + d) % 10;
        red.push(d);
      }
      s += v;
    }
    return { s, red };
  }
  const press = t => (denied || t < tV0 ? P0 : Math.round(P0 * (1 - prof(u(t, tV0, TV))))),
    swing = t => (denied ? 0 : 72 * prof(u(t, tS0, TS0))),
    hubA = t => {
      let s = 0;
      for (let i = 0; i < NB; i++) s += boltW(i, t);
      return (s / NB) * 120;
    };

  function stMode(t) {
    const [mode, t0] =
      t >= tD
        ? ['denied', tD]
        : t >= tV1
          ? ['fin', tV1]
          : t >= tV0
            ? ['vent', tV0]
            : t >= tK[0]
              ? ['run', tK[0]]
              : ['stby', 0];
    const fixed = mode === 'fin' || mode === 'denied',
      inv = fixed ? t - t0 > 1.4 || flip(t - t0, 5) : t0 > 0 && (t - t0 < 0.8 ? flip(t - t0, 5) : mode === 'run');
    return { mode, inv };
  }

  /* ---------- layout ---------- */
  function geo(w, h, port) {
    // landscape: the door between the readers (left) and the status and count (right), narrower on 4:3
    if (!port) return { port, R: clamp((w - 660) / 2.4, 210, 296), cx: w / 2, cy: 470, kw: w < 1400 ? 236 : 290 };
    // a tall screen: the door between the code block and the readers, the readers and the count at the foot
    const R = clamp((h - 880) / 2 / 1.22, 190, (w / 2 - 70) / 1.2),
      cy = (400 + h - 480) / 2;
    return { port, R, cx: w / 2, cy, ky: Math.max(h - 420, cy + R * 1.22 + 30) };
  }
  // a giant kanji between double rules, as 提訴 / 決議
  function corner(s, x, y, fs, al) {
    const f = FM(fs, 900),
      tw = MW(s, f) + 8,
      lx = al === 'right' ? x - tw : x;
    FR(lx, y, tw, 3, A('g'));
    FR(lx, y + 8, tw, 1.5, A('g'));
    TI(s, al === 'right' ? x - 4 : x + 4, y + 16 + fs * 0.5, f, A('a'), al, 'middle');
    FR(lx, y + fs + 20, tw, 1.5, A('g'));
    FR(lx, y + fs + 26, tw, 3, A('g'));
    return tw;
  }

  // the door: jamb, bolts, seal, rings, index, handwheel; swinging on its left hinge at the end
  function doorDraw(g, t) {
    const { cx, cy, R } = g,
      sw = swing(t),
      P = (r, a) => [cx + r * Math.sin(a), cy - r * Math.cos(a)];
    // the jamb and the bolts' sockets stay where they are
    pen(A('a'), 2);
    X.beginPath();
    X.arc(cx, cy, R * 1.2, 0, Math.PI * 2);
    X.moveTo(cx + R * 1.04, cy);
    X.arc(cx, cy, R * 1.04, 0, Math.PI * 2);
    X.stroke();
    // the passage behind, once the door moves
    if (sw > 0) {
      FR(cx - R * 1.03, cy - R * 1.03, R * 2.06, R * 2.06, '#000');
      pen(A('a', 0.45), 1.5);
      X.beginPath();
      for (const f of [0.82, 0.62, 0.44, 0.28]) {
        X.moveTo(cx + R * f, cy);
        X.arc(cx, cy, R * f, 0, Math.PI * 2);
      }
      X.stroke();
      T('開放', cx, cy, FM(R * 0.22, 900), A('g'), 'center', 'middle');
    }
    X.save();
    if (sw > 0) {
      // the hinge at the jamb's left: the door turns away, seen edge-on as it goes
      const hx = cx - R * 1.04;
      X.translate(hx, 0);
      X.scale(Math.cos(sw * D2R), 1);
      X.translate(-hx, 0);
      FR(cx - R, cy - R, R * 2, R * 2, '#000');
    }
    // the door's edge, the pressure seal (dashed while it holds)
    pen(A('a'), 3);
    X.beginPath();
    X.arc(cx, cy, R, 0, Math.PI * 2);
    X.stroke();
    const p = press(t);
    if (p > 0) {
      pen(A('b', 0.35 + (0.65 * p) / P0), 2, [10, 8]);
      X.beginPath();
      X.arc(cx, cy, R * 0.94, 0, Math.PI * 2);
      X.stroke();
      X.setLineDash([]);
    }
    // the bolts: red and reaching into the jamb while they hold, drawn back to an outline
    for (let i = 0; i < NB; i++) {
      const a = (i * Math.PI * 2) / NB,
        wv = boltW(i, t),
        st = boltSt(i, t),
        r0 = R * (0.9 - 0.22 * wv),
        r1 = r0 + R * 0.26;
      X.save();
      X.translate(cx, cy);
      X.rotate(a);
      if (st === 'OPEN') SR(-11, -r1, 22, r1 - r0, A('a'), 2);
      else if (st === 'MOVE' && flip(t, 6)) SR(-11, -r1, 22, r1 - r0, A('r'), 3);
      else FR(-11, -r1, 22, r1 - r0, A('r'));
      X.restore();
    }
    // the lock rings, their notches; the index line at the top
    for (let k = 0; k < NR; k++) {
      const [ri0, ro] = RR[k],
        st = ringSt(k, t),
        a = ringA(k, t) * D2R,
        kc = st === 'ALIGNED' ? 'g' : st === 'BLOCKED' ? 'r' : st === 'TURN' || st === 'RESET' ? 'b' : 'a';
      pen(A(kc), 2);
      X.beginPath();
      X.arc(cx, cy, R * ri0, 0, Math.PI * 2);
      X.moveTo(cx + R * ro, cy);
      X.arc(cx, cy, R * ro, 0, Math.PI * 2);
      X.stroke();
      // the notch: a block across the ring, flashing while it turns
      if (!((st === 'TURN' || st === 'RESET') && !flip(t, 6))) {
        const [x0, y0] = P(R * ri0, a),
          [x1, y1] = P(R * ro, a);
        pen(A(kc), R * 0.05);
        L(x0, y0, x1, y1);
      }
    }
    pen(A('w'), 2.5);
    L(cx, cy - R * 0.17, cx, cy - R * 0.6);
    // the handwheel
    const ha = hubA(t) * D2R;
    pen(A('a'), 3);
    X.beginPath();
    X.arc(cx, cy, R * 0.15, 0, Math.PI * 2);
    for (let k = 0; k < 6; k++) {
      const a = ha + (k * Math.PI) / 3;
      X.moveTo(cx + Math.cos(a) * R * 0.04, cy + Math.sin(a) * R * 0.04);
      X.lineTo(cx + Math.cos(a) * R * 0.15, cy + Math.sin(a) * R * 0.15);
    }
    X.stroke();
    X.restore();
  }

  // a key reader: a small box with its number, digits and state; solid once it has its answer
  function reader(k, x, y, bw, t) {
    const st = keySt(k, t),
      { s, red } = keyDigits(k, t),
      bh = 104,
      kc = st === 'ACCEPT' ? 'g' : st === 'REJECT' ? 'r' : st === 'READ' ? 'b' : 'a',
      solid = st === 'ACCEPT' || (st === 'REJECT' && (t - tD > 1.6 || flip(t - tD, 5))),
      ink = solid ? '#000' : A(kc, st === 'WAIT' ? 0.45 : 1);
    if (solid) FR(x, y, bw, bh, A(kc));
    else SR(x + 1, y + 1, bw - 2, bh - 2, ink, st === 'WAIT' ? 1.5 : 2.5);
    T('KEY ' + (k + 1), x + 12, y + 20, FB(17, 900), ink, 'left', 'middle', 0.9);
    T(['第一認証', '第二認証', '第三認証'][k], x + bw - 12, y + 20, FM(16, 900), ink, 'right', 'middle');
    const dw = (bw - 24) / 6;
    for (let d = 0; d < 6; d++) {
      const bad = red.includes(d);
      T(s[d], x + 12 + dw * (d + 0.5), y + 54, FC(34, 700), bad && !solid ? A('r') : ink, 'center', 'middle');
    }
    const word = st === 'WAIT' ? 'STANDBY' : st === 'READ' ? 'READING' : st === 'ACCEPT' ? 'ACCEPTED' : 'REJECTED';
    if (st !== 'READ' || flip(t, 3)) T(word, x + 12, y + 86, FB(17, 900), ink, 'left', 'middle', 0.9);
  }

  return flickered({
    dur: DUR,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      for (let k = 0; k < NR; k++) {
        once('k' + k, lt >= tK[k], () => sfx('tape'));
        for (let d = 0; d < 6; d++) once(`d${k}${d}`, lt >= tK[k] + (6 + 2 * d) * AF, () => chatS('tick'));
        if (denied && k === 2) once('rej', lt >= tA[k], () => (sfx('ng'), sfx('alarm')));
        else {
          once('a' + k, lt >= tA[k], () => sfx('relay'));
          once('r' + k, lt >= tR0[k], () => sfx('ratchet'));
          once('ra' + k, lt >= tR1[k], () => chatS('lock'));
        }
      }
      for (let i = 0; i < NB; i++) {
        once('bw' + i, lt >= tBw[i], () => chatS('servo'));
        once('bh' + i, lt >= tBh[i], () => chatS('lock'));
      }
      if (denied) {
        once('rb', lt >= tRB0, () => sfx('stepper'));
        once('end', lt >= tEnd, () => sfx('stamp'));
      } else {
        once('v', lt >= tV0, () => sfx('hydraulic'));
        once('fin', lt >= tV1, () => sfx('ok'));
        once('sw', lt >= tS0, () => sfx('launch'));
      }

      const { w, h, port } = stage(),
        g = geo(w, h, port),
        tq = quant(lt, 12),
        { mode, inv } = stMode(lt),
        [sme, smj, smk] = SM[mode],
        drawn = Array.from({ length: NB }, (_, i) => boltSt(i, tq) === 'OPEN').filter(Boolean).length,
        nAcc = [0, 1, 2].filter(k => keySt(k, lt) === 'ACCEPT').length,
        m = port ? 40 : 30;

      // the frame
      SR(m, m, w - m * 2, h - m * 2, A('a'), 2);
      doorDraw(g, tq);

      const code = [
        `FILE : VAULT_B${lvl}`,
        `DOOR : ${pad(door)}  //  BOLTS ${NB}`,
        `KEYS : ${nAcc} / 3`,
        `SEAL : ${press(tq)} kPa`,
        'PRIORITY : AAA',
      ];
      const codeBlock = (x, y) => {
        T(`CODE : ${lvl}-${pad(door)}${ids[0].slice(0, 2)}`, x, y, FC(36, 700), A('a'));
        code.forEach((s, i) => T(s, x, y + 38 + i * 27, FC(21, 700), A('a')));
      };
      const status = (x, y, al) => {
        lbox(smj, x, y, 34, smk, inv, al, null);
        T(sme, x, y + 76, FB(16, 900), A(smk), al, 'middle', 0.9);
      };
      const count = (x, y, al) =>
        mbox(
          [
            ['BOLTS WITHDRAWN', 0.62],
            [pad(drawn) + ' / ' + NB, 1.6],
          ],
          x,
          y,
          32,
          drawn === NB ? 'g' : 'a',
          al
        );
      if (!port) {
        corner('保管庫', 66, 60, 74, 'left');
        corner('解錠', w - 66, 60, 74, 'right');
        codeBlock(70, 230);
        status(w - 70, 232, 'right');
        [0, 1, 2].forEach(k => reader(k, 70, 448 + k * 128, g.kw, lt));
        count(w - 70, 704, 'right');
      } else {
        corner('保管庫', 70, 70, 80, 'left');
        corner('解錠', w - 70, 70, 80, 'right');
        codeBlock(76, 250);
        status(w - 76, 250, 'right');
        const ky = g.ky,
          bw = (w - 152 - 40) / 3;
        [0, 1, 2].forEach(k => reader(k, 76 + k * (bw + 20), ky, bw, lt));
        count(w - 76, ky + 140, 'right');
      }

      // the end: UNLOCKED, or ACCESS DENIED, as a card over the door, on and off at 2.5 a second, then held
      const end =
        !denied && lt >= tV1
          ? ['UNLOCKED', '解錠', 'g', tV1, 1.2]
          : denied && lt >= tD
            ? ['ACCESS DENIED', '認証拒否', 'r', tD, 1.6]
            : null;
      if (end && (lt - end[3] > end[4] || flip(lt - end[3], 5))) {
        const cw = Math.min(w - 140, 900),
          ch = 220,
          { cx } = g,
          cy = g.cy + g.R * 0.6;
        FR(cx - cw / 2 - 10, cy - ch / 2 - 10, cw + 20, ch + 20, '#000');
        FR(cx - cw / 2, cy - ch / 2, cw, ch, A(end[2]));
        const ef = Math.min(100, fit(end[0], z => FB(z, 900), cw - 80, 999, 0.62) * 0.72);
        big(end[0], cx, cy + 30, ef, '#000', 'center');
        TI(end[1], cx, cy + 72, FM(40, 900), '#000', 'center', 'middle');
      }
      X.restore();
    },
  });
});
