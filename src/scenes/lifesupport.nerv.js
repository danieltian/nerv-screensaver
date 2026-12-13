import { X } from '../core/canvas.js';
import { TAU, chance, clamp, hash, mkOnce, pad, pick, ri, rr } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, MW, T } from '../core/type.js';
import { FR, SR, flickered, lbox, mbox } from '../core/draw.js';
import { big, cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const SPS = 12,
  SP = 44;
const GAS = [
  ['O2', '酸素', '%', 15, 25, 19.5, 23.5, 1, 2],
  ['CO2', '二酸化炭素', 'ppm', 0, 5000, 0, 1000, 0, 4],
  ['N2', '窒素', '%', 70, 85, 76, 80, 1, 2],
  ['HUMIDITY', '湿度', '%RH', 0, 100, 30, 60, 0, 2],
  ['PRESSURE', '気圧', 'kPa', 95, 105, 99, 103, 1, 3],
  ['TEMP', '温度', '°C', 15, 30, 19, 26, 1, 2],
];
const LAMPS = ['RUN', 'STBY', 'REGN', 'FLT'];
const RGS = [
  ['隔離', 'ISOLATE'],
  ['加熱', 'HEAT'],
  ['真空排気', 'VACUUM'],
  ['冷却', 'COOL'],
  ['待機', 'READY'],
];
const hold = d => Math.floor(d / 3) % 2 === 0;
const BORDER = 1000; // the CO2 border line, ppm (the top of its normal band)

/* a short portrait or narrow landscape screen: the layout drawn at its least size (900 × H0, or 1200 × 900) and
   scaled down to fit, centred on the black */
function fitStage({ w, h, port }, H0) {
  const s = port ? Math.min(1, h / H0) : Math.min(1, w / 1200);
  if (s < 1) {
    if (port) {
      X.translate((w - w * s) / 2, 0);
      h = H0;
    } else {
      X.translate(0, (h - h * s) / 2);
      w = 1200;
    }
    X.scale(s, s);
  }
  return { w, h, port };
}

/* Life support, NERV version: the RESERVE ENERGY shot (23228). Stacked boxed labels at the top left, one per unit
   of the air loop (SCRUBBER 1–4, FAN 1–2), each with its square lamp (RUN solid, STBY outline, REGN hollow, FLT red)
   and its state beside it (the regenerating bed's step: ISOLATE, HEAT, VACUUM, COOL, READY); a ruler down the left
   in thousands of ppm; the CO2 as a stepped line of flat bars, one a second (SEG.1, SEG.2 …), green under the
   BORDER LINE (1000 ppm, its normal band's top) and orange / red over it, the current one riding the live value;
   the status in a two-line box at the bottom right, as RESERVE ENERGY REMAINING / EVA-01 : ENTRY PLUG is (MONITOR,
   SATURATED, SWITCHOVER, REGEN, then NOMINAL or FAN FAULT and REDUCED), swapping solid and outline at 2 Hz for a
   second when it changes. The CO2 big at the foot with the O2 and pressure beside it; the occupancy and its limit
   at the top right (halved and red at the reduction, the count stepping down to it).
   Same plant, gases, timeline, variants (?v=fan|nominal) and sounds as the original (lifesupport.js). */
EVN('lifesupport', { tv: 1.2, eoe: 1.1, rb: 1.1 }, 'plan', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    fan = pin === 'fan' || (pin !== 'nominal' && chance(0.33)),
    sec = pick(['7-B', '3-A', '5-C', '2-D', '6-A', '4-B']),
    loop = ri(1, 4),
    sat = ri(0, 2),
    sby = 3,
    bad = ri(0, 1),
    occ0 = ri(38, 46),
    lim0 = 60,
    loads = [0, 1, 2, 3].map(i => (i === sat ? 0.86 : i === sby ? 0 : rr(0.3, 0.62)));

  // ---- the timeline, in twos (as the original) ----
  const qSat = Math.round(rr(1.5, 2.1) * SPS),
    qSw = qSat + ri(26, 30),
    qOpen = qSw + 4,
    qShut = qSw + 8,
    qRg = qSw + 12,
    rgQ = [qRg, qRg + 6, qRg + 22, qRg + 38, qRg + 50],
    qFan = fan ? qRg + ri(16, 24) : Infinity,
    qRed = fan ? qFan + 16 : Infinity,
    qLast = rgQ[4],
    QN = qLast + 44,
    DUR = (qLast + 28) / SPS;
  const chain = [
    ['監視', 'MONITOR', '環境監視', 'ATMOSPHERE MONITOR', 'a', 0],
    ['飽和', 'SATURATED', '吸収材飽和', `SCRUBBER ${sat + 1} SATURATED`, 'r', qSat],
    ['切替', 'SWITCHOVER', '予備機切替', `STANDBY SCRUBBER ${sby + 1} IN`, 'b', qSw],
    ['再生', 'REGEN', '再生処理', 'BED REGENERATION', 'b', qRg],
    ...(fan
      ? [
          ['故障', 'FAN FAULT', '送風機故障', `FAN ${bad + 1} FAULT`, 'r', qFan],
          ['縮小', 'REDUCED', '区画縮小', 'REDUCED OCCUPANCY', 'r', qRed],
        ]
      : [['正常', 'NOMINAL', '環境正常', 'ATMOSPHERE NOMINAL', 'g', qLast]]),
  ];
  const stageOf = q => chain.reduce((k, c, i) => (q >= c[5] ? i : k), 0);

  // ---- the plant ----
  const fanSp = (k, q) => {
    if (q < qFan) return 1;
    const d = q - qFan;
    if (k === bad) return [0.6, 0.6, 0.25, 0.25][d] ?? 0;
    return k === 2 ? 0.6 : 1.12;
  };
  const ease = (q, a, b) => {
    const f = clamp((q - a) / (b - a), 0, 1);
    return f * f * (3 - 2 * f);
  };
  const satLoad = q =>
      q < qSat
        ? 0.86 + (0.14 * q) / qSat
        : q < rgQ[1]
          ? 1
          : q < rgQ[2]
            ? 1 - 0.42 * ease(q, rgQ[1], rgQ[2])
            : q < rgQ[3]
              ? 0.58 - 0.54 * ease(q, rgQ[2], rgQ[3])
              : 0.04 * (1 - ease(q, rgQ[3], rgQ[4])),
    bedT = q =>
      q < rgQ[1]
        ? 24
        : q < rgQ[2]
          ? 24 + 156 * ease(q, rgQ[1], rgQ[2])
          : q < rgQ[3]
            ? 180 - 8 * ease(q, rgQ[2], rgQ[3])
            : 172 - 144 * ease(q, rgQ[3], rgQ[4]);
  const load = (i, q) =>
    i === sat ? satLoad(q) : i === sby ? (q < qOpen ? 0 : (q - qOpen) * 0.0012) : loads[i] + q * 0.0006;
  function lamp(u, q) {
    if (u < 4) {
      if (u === sat) return q < qSat ? [0, 0] : q < qShut ? [3, 1] : q < rgQ[4] ? [2, q < qShut + 12] : [1, 0];
      if (u === sby) return q < qOpen ? [1, 0] : [0, q < qOpen + 12];
      return [0, 0];
    }
    if (u === 4) return [0, 0];
    if (u === 5) return [1, 0];
    const k = u - 6;
    return k === bad && q >= qFan ? [3, q < qFan + 18] : [0, 0];
  }

  // ---- the gases ----
  const c0 = rr(560, 700),
    cPk = rr(2900, 3500),
    cFan = rr(1550, 1850),
    jit = (q, i, a) => 1 + a * (hash(q * 0.731 + i * 3.17) - 0.5);
  const co2raw = q => {
    if (q < qSat) return c0;
    if (q < qOpen) return c0 + (cPk - c0) * (1 - Math.exp(-(q - qSat) / 22));
    const v1 = c0 + (cPk - c0) * (1 - Math.exp(-(qOpen - qSat) / 22)),
      v = c0 * 1.08 + (v1 - c0 * 1.08) * Math.exp(-(q - qOpen) / 24);
    if (q < qFan) return v;
    const vf = c0 * 1.08 + (v1 - c0 * 1.08) * Math.exp(-(qFan - qOpen) / 24);
    return vf + (cFan - vf) * (1 - Math.exp(-(q - qFan) / 18));
  };
  const heat = q => (q < rgQ[1] ? 0 : q < rgQ[3] ? ease(q, rgQ[1], rgQ[2]) : 1 - ease(q, rgQ[3], rgQ[4]));
  function gas(i, q) {
    q -= q % 2;
    const c = co2raw(q),
      x = clamp((c - c0) / 2500, 0, 1),
      fd = q >= qFan ? 1 - Math.exp(-(q - qFan) / 20) : 0;
    switch (i) {
      case 0:
        return (20.9 - 0.25 * x - 0.3 * fd) * jit(q, 0, 0.002);
      case 1:
        return c * jit(q, 1, 0.012);
      case 2:
        return 78.08 * jit(q, 2, 0.0006);
      case 3:
        return (44 + 7 * x) * jit(q, 3, 0.01);
      case 4:
        return (101.3 - 0.35 * fd) * jit(q, 4, 0.0004);
      default:
        return (22.4 + 0.7 * heat(q)) * jit(q, 5, 0.003);
    }
  }
  const occ = q => (q < qRed ? occ0 : Math.max(lim0 / 2, occ0 - Math.floor((q - qRed) / 2))),
    lim = q => (q < qRed ? lim0 : lim0 / 2);
  // the original's chevron travels and fan angles draw from the generator here: the same draws, so a swap between
  // the versions replays the same run
  for (let i = 0; i < 10; i++) rr(0, SP);
  for (let i = 0; i < 3; i++) rr(0, TAU);

  // the stepped line: one segment a second
  const NSEG = Math.ceil(DUR),
    SEGQ = (DUR * SPS) / NSEG;
  const UN = [
    ['SCRUBBER 1', 0],
    ['SCRUBBER 2', 1],
    ['SCRUBBER 3', 2],
    ['SCRUBBER 4', 3],
    ['FAN 1', 6],
    ['FAN 2', 7],
  ];
  function unitText(u, q) {
    const [lit] = lamp(u, q);
    if (u < 4) {
      if (lit === 2) {
        const r = rgQ.reduce((k, qq, i) => (q >= qq ? i : k), 0);
        return `REGN  ${RGS[r][1]} ${RGS[r][0]}  ${Math.round(bedT(q))}°C`;
      }
      return `${LAMPS[lit]}  BED ${pad(Math.round(clamp(load(u, q), 0, 1) * 100), 3)}%`;
    }
    return `${LAMPS[lit]}  ${pad(Math.round(fanSp(u - 6, q) * 100), 3)}%`;
  }

  function lay(w, h, port) {
    if (!port)
      return {
        rx: 110,
        x0: 150,
        x1: w - 60,
        Y0: 772,
        k: 0.148,
        stack: [150, 40, 30],
        title: [w - 70, 44],
        occ: [w - 70, 196],
        co2: [150, 868, 66],
        gas: [520, 868],
        stat: [w - 60, 742],
      };
    const Y0 = clamp(h * 0.66, 1000, 1320);
    return {
      rx: 90,
      x0: 112,
      x1: w - 40,
      Y0,
      k: (Y0 - 600) / 3000,
      stack: [50, 190, 32],
      title: [50, 50, 'left'],
      occ: [w - 50, 44],
      co2: [50, Y0 + 200, 80],
      gas: [50, Y0 + 270],
      stat: [w - 50, h - 190],
    };
  }

  return flickered({
    dur: DUR,
    draw(lt) {
      const q = Math.min(QN, Math.floor(lt * SPS + 1e-6));
      once('in', true, () => sfx('stat'));
      once('fan' + Math.floor(lt / 3.2), lt > 0.3, () => sfx('fan'));
      once('ch' + Math.floor(lt / 2.4), lt > 1, () => chatS('chatter'));
      once('sat', q >= qSat, () => sfx('ng'));
      once('sw', q >= qSw, () => sfx('relay'));
      once('d1', q >= qSw + 1, () => sfx('servo'));
      once('d2', q >= qOpen + 1, () => sfx('servo'));
      once('sh', q >= qShut, () => sfx('ratchet'));
      ['lock', 'relay', 'hydraulic', 'fan'].forEach((n, i) => once('rg' + i, q >= rgQ[i], () => sfx(n)));
      once('rdy', q >= rgQ[4], () => sfx(fan ? 'stepper' : 'ok'));
      once('ff', q >= qFan, () => sfx('alarm'));
      once('rd', q >= qRed, () => sfx('stamp'));
      for (let i = 0; i < occ0 - lim0 / 2; i++) once('oc' + i, q >= qRed + i * 2, () => chatS('tick'));

      const { w, h, port } = fitStage(stage(), 1700),
        G = lay(w, h, port),
        yOf = v => G.Y0 - v * G.k,
        yB = yOf(BORDER);

      // the ruler, in thousands of ppm
      pen(A('g'), 2);
      X.beginPath();
      X.moveTo(G.rx, yOf(0));
      X.lineTo(G.rx, yOf(3000));
      for (let v = 0; v <= 3000; v += 250) {
        X.moveTo(G.rx, yOf(v));
        X.lineTo(G.rx - (v % 1000 ? (v % 500 ? 8 : 14) : 26), yOf(v));
      }
      X.stroke();
      for (let v = 0; v <= 3000; v += 1000)
        T('+' + pad(v / 1000), G.rx - 32, yOf(v), FB(26, 900), A('g'), 'right', 'middle');
      T('×1000 ppm', 16, yOf(3000) - 40, FC(17, 700), A('g'));

      // the segments: a flat bar a second, riding the live value until its second is up
      const sw = (G.x1 - G.x0) / NSEG,
        bh = port ? 22 : 28,
        lf = FB(port ? 15 : 19, 900);
      for (let i = 0; i < NSEG; i++) {
        const qa = i * SEGQ;
        if (q < qa) break;
        const qe = Math.min(q, Math.floor((i + 1) * SEGQ) - 1),
          v = gas(1, Math.max(0, qe)),
          live = q < (i + 1) * SEGQ,
          k = v < BORDER ? 'g' : v < 2500 ? 'a' : 'r',
          x = G.x0 + i * sw + sw * 0.08,
          bw = sw * 0.84,
          y = yOf(v) - bh / 2;
        FR(x, y, bw, bh, A(k));
        if (!live || Math.floor(lt * 4) % 2 === 0) T('SEG.' + (i + 1), x + 2, y - 8, lf, A(k));
      }
      // the border line, boxed in the middle
      FR(0, yB - 2, w, 4, A('g'));
      lbox('BORDER LINE', (G.x0 + G.x1) / 2, yB - 19, 26, 'g', false, 'center', '#000');
      T(`${BORDER} ppm`, G.x1, yB + 30, FC(18, 700), A('g'), 'right');

      // the units: stacked boxed labels, each with its lamp and its state
      {
        const [sx, sy, fs] = G.stack,
          f = FB(fs, 900),
          bw = MW('SCRUBBER 4', f) * 0.8 + fs * 0.9,
          bh2 = fs * 1.45,
          pitch = bh2 + 6;
        UN.forEach(([nm, u], i) => {
          const [lit, fl] = lamp(u, q),
            y = sy + i * pitch,
            k = lit === 3 ? 'r' : 'a',
            show = !fl || Math.floor(lt * 6) % 2 === 0;
          FR(sx, y, bw, bh2, '#000');
          SR(sx + 1, y + 1, bw - 2, bh2 - 2, A(k), Math.max(1.5, fs * 0.1));
          T(nm, sx + fs * 0.45, y + bh2 / 2 + 1, f, A(k), 'left', 'middle', 0.8);
          const lx = sx + bw + 8;
          if (show) {
            if (lit === 1) SR(lx + 1.5, y + 1.5, bh2 - 3, bh2 - 3, A('a'), 3);
            else {
              FR(lx, y, bh2, bh2, A(k));
              if (lit === 2) FR(lx + bh2 * 0.3, y + bh2 * 0.3, bh2 * 0.4, bh2 * 0.4, '#000');
            }
          }
          T(unitText(u, q), lx + bh2 + 12, y + bh2 / 2 + 1, FC(fs * 0.72, 700), A(k), 'left', 'middle');
        });
      }

      // the title and the occupancy
      const tal = G.title[2] || 'right';
      cap(
        'LIFE SUPPORT SYSTEM',
        `生命維持装置   AIR LOOP ${loop} // SECTOR ${sec}`,
        G.title[0],
        G.title[1],
        30,
        'a',
        tal
      );
      {
        const red = q >= qRed,
          oc = occ(q),
          lm = lim(q),
          [ox, oy] = G.occ;
        T('OCCUPANCY  在室', ox, oy, FC(19, 700), A(red ? 'r' : 'a'), 'right');
        big(`${pad(oc)} / ${lm}`, ox, oy + 62, 52, A(red ? 'r' : 'a'), 'right', 0.7);
      }

      // the gases: CO2 big, O2 and pressure beside it
      {
        const [cx, cy, cz] = G.co2,
          v = gas(1, q),
          k = v < BORDER ? 'g' : v < 2500 ? 'a' : 'r',
          s = String(Math.round(v)),
          f = FB(cz / 0.72, 900);
        T('CO2  二酸化炭素  ppm', cx, cy - cz - 20, FC(20, 700), A(k));
        T(s, cx, cy, f, A(k));
        const [gx, gy] = port ? G.gas : [Math.max(G.gas[0], cx + MW('0000', f) + 50), G.gas[1]];
        [
          [0, 'O2  酸素', gas(0, q).toFixed(1) + ' %'],
          [4, 'PRESSURE  気圧', gas(4, q).toFixed(1) + ' kPa'],
        ].forEach(([i, nm, val], j) => {
          const x = gx + j * (port ? 330 : 250),
            [, , , , , lo, hi] = GAS[i],
            gv = gas(i, q),
            gk = gv < lo || gv > hi ? 'r' : 'a';
          T(nm, x, gy - 40, FC(18, 700), A(gk));
          T(val, x, gy, FB(34, 900), A(gk));
        });
      }

      // the status: the two-line box at the bottom right
      {
        const cur = stageOf(q),
          [, , J, Eg, k, q0] = chain[cur],
          d = q - q0,
          last = cur === chain.length - 1,
          solid = cur > 0 && ((d < 12 && hold(d)) || (last && d >= 12)),
          [sx] = G.stat,
          fs = port ? 34 : 40,
          hh = fs * (1 + 0.78) * 1.18 + fs * 0.55;
        mbox(
          [
            [Eg, 1],
            [`${J} : SECTOR ${sec}`, 0.78],
          ],
          sx,
          (port ? h - 70 : 880) - hh,
          fs,
          k,
          'right',
          solid
        );
      }
      X.restore();
    },
  });
});
