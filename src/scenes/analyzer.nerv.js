import { X } from '../core/canvas.js';
import { chance, clamp, flip, mkOnce, pad, pick, quant, ri, rr } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, MW, T, fit } from '../core/type.js';
import { FR, SR, flickered, lbox } from '../core/draw.js';
import { cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24,
  snap = t => Math.round(t * 24) * AF,
  P = 20,
  NCLK = 32,
  TW = NCLK * P,
  NB = 10,
  CH = [
    'CLK',
    'ADDR0',
    'ADDR1',
    'ADDR2',
    'ADDR3',
    'ADDR4',
    'ADDR5',
    'ADDR6',
    'ADDR7',
    'DATA0',
    'DATA1',
    'DATA2',
    'DATA3',
    '/RD',
    '/WR',
    'IRQ',
  ],
  hex = (n, l = 2) => n.toString(16).toUpperCase().padStart(l, '0'),
  TSU = 8;
// the rows drawn: the clock, the two buses as hex lanes, the data lines, the strobes and the interrupt
const ROWS = [
  ['CLK', 0],
  ['ADDR', 'A'],
  ['DATA', 'D'],
  ['D0', 9],
  ['D1', 10],
  ['D2', 11],
  ['D3', 12],
  ['/RD', 13],
  ['/WR', 14],
  ['IRQ', 15],
];
const rowOf = c => ROWS.findIndex(r => r[1] === c);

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

/* Logic analyzer, NERV version: the psychograph frame (169946 / 169654). The capture is drawn as the psychograph is:
   a green line grid with ++ marks on its lines and + crosses between them, an orange ruler down the left naming the
   rows (CLK, the ADDR and DATA buses as hex lanes, D0–D3, /RD, /WR, IRQ), an orange time ruler along the foot in ns
   from the trigger (±0), and the bus lines as orange stepped logic traces.
   - the corner boxes: LOGIC ANALYZER (論理解析 // POD // what is happening under it) at the top left, TARGET : the
     MAGI unit probed at the top right; the state boxed between them (ARMED, CAPTURE, BUFFER FULL, DECODE, GLITCH
     SCAN, GLITCH FOUND, then CAPTURE DECODED green or TIMING VIOLATION red), swapping solid and outline at a change;
   - armed: the grid waits, a トリガ待ち / WAITING FOR TRIGGER box swapping at 1.5 Hz; the trigger: three white cels,
     then the capture fills left to right on twos behind a white front; the decode resolves the bus lanes cycle by
     cycle (cursors A and B on the cycle); the glitch search sweeps; the glitch is boxed red; on a violation its edge
     and /WR's are boxed with the setup time, and APPROACHING LIMITS-style red boxes name it.
   Same signals, schedule, variants (?v=violation|decoded) and sounds as the original (analyzer.js). */
EVN('analyzer', { tv: 1.2, eoe: 1.0, rb: 1.2 }, 'plan', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    viol = pin === 'violation' || (pin !== 'decoded' && chance(0.4)),
    target = pick(['MELCHIOR-1', 'BALTHASAR-2', 'CASPER-3']),
    pod = pick(['A', 'B', 'C']),
    TA = ri(0x20, 0xef);

  /* ---------- the captured signals (as the original) ---------- */
  const kv = ri(3, 8),
    cyc = [];
  let a = (TA - ri(2, 9)) & 0xff;
  const a0 = a,
    d0 = ri(0, 15);
  for (let k = 0; k < NB; k++) {
    const s = P * (1 + 3 * k);
    a = k === 1 ? TA : chance(0.7) ? (a + 1) & 0xff : ri(0, 255);
    cyc.push({ k, s, w: k === 1 || k === kv || chance(0.45), a, d: ri(0, 15), f: s + P / 2 + 2, e: s + 2.5 * P + 2 });
  }
  const lv0 = CH.map((_, c) =>
      c >= 1 && c <= 8 ? (a0 >> (c - 1)) & 1 : c >= 9 && c <= 12 ? (d0 >> (c - 9)) & 1 : c === 13 || c === 14 ? 1 : 0
    ),
    ev = CH.map(() => []);
  for (let n = 0; n < NCLK; n++) ev[0].push([n * P, 1], [n * P + P / 2, 0]);
  for (const c of cyc) {
    for (let b = 0; b < 8; b++) ev[1 + b].push([c.s + 4, (c.a >> b) & 1]);
    const td = c.w ? c.s + 6 : c.s + 1.5 * P + 5;
    for (let b = 0; b < 4; b++) ev[9 + b].push([td, (c.d >> b) & 1]);
    ev[c.w ? 14 : 13].push([c.f, 0], [c.e, 1]);
  }
  const ki = ri(4, 6);
  ev[15].push([cyc[ki].s + 9, 1], [cyc[ki + 2].s + 9, 0]);
  const tr = ev.map((e, c) => {
    e.sort((p, q) => p[0] - q[0]);
    const out = [];
    let l = lv0[c];
    for (const [t, nl] of e)
      if (nl !== l) {
        out.push([t, nl]);
        l = nl;
      }
    return out;
  });
  const lvAt = (c, t) => {
    let l = lv0[c];
    for (const [tt, nl] of tr[c]) {
      if (tt > t) break;
      l = nl;
    }
    return l;
  };
  const cg = cyc[kv],
    gw = Math.round(rr(2.2, 3.4) * 10) / 10,
    tsu = Math.round(rr(1.8, 3.2) * 10) / 10,
    gc = viol ? 9 + ri(0, 3) : pick([9, 10, 11, 12, 15]),
    g1 = viol ? cg.e - tsu : cg.s + Math.round(rr(18, 24)),
    g0 = g1 - gw;
  {
    const l = lvAt(gc, g0);
    tr[gc].push([g0, 1 - l], [g1, l]);
    tr[gc].sort((p, q) => p[0] - q[0]);
  }
  const Ttr = cyc[1].f,
    rel = t => {
      const v = Math.round(t - Ttr);
      return (v < 0 ? '-' : '+') + pad(Math.abs(v), 4);
    };

  /* ---------- the schedule (as the original) ---------- */
  const tTrig = snap(rr(1.7, 2.3)),
    tFull = tTrig + snap(rr(2.1, 2.6)),
    tD0 = tFull + snap(0.35),
    RS = 5 * AF,
    tD1 = tD0 + NB * RS,
    tSc = tD1 + snap(0.25),
    tGf = tSc + snap(0.75),
    tEnd = tGf + snap(rr(1.3, 1.6)),
    dur = tEnd + 2.4;
  const fillNs = t => (t < tTrig ? 0 : Ttr + (TW - Ttr) * clamp((quant(t, 12) - tTrig) / (tFull - tTrig), 0, 1)),
    nDec = t => (t < tD0 ? 0 : Math.min(NB, Math.floor((t - tD0) / RS) + 1));
  function phase(t) {
    if (t < tTrig) return 'arm';
    if (t < tFull) return 'cap';
    if (t < tD0) return 'full';
    if (t < tD1) return 'dec';
    if (t < tGf) return 'scan';
    if (t < tEnd) return 'glitch';
    return viol ? 'viol' : 'done';
  }
  const PH = {
    arm: ['待機', 'ARMED', 'a'],
    cap: ['取込', 'CAPTURE', 'a'],
    full: ['満杯', 'BUFFER FULL', 'a'],
    dec: ['解析', 'DECODE', 'a'],
    scan: ['走査', 'GLITCH SCAN', 'a'],
    glitch: ['検出', 'GLITCH FOUND', 'r'],
    done: ['解析完了', 'CAPTURE DECODED', 'g'],
    viol: ['タイミング違反', 'TIMING VIOLATION', 'r'],
  };
  const t0Of = p => ({ arm: 0, cap: tTrig, full: tFull, dec: tD0, scan: tD1, glitch: tGf, done: tEnd, viol: tEnd })[p];
  function message(p, t) {
    if (p === 'arm') return `WAITING FOR TRIGGER // ADDR = ${hex(TA)} & /WR FALLING`;
    if (p === 'cap')
      return `TRIGGERED AT ADDR ${hex(TA)} // SAMPLING 200 MS/s // ${pad(Math.floor((fillNs(t) / TW) * 100), 3)}%`;
    if (p === 'full') return `BUFFER FULL // 4096 SAMPLES // ${TW} ns SHOWN`;
    if (p === 'dec') return `DECODING BUS CYCLE ${pad(nDec(t))}/${NB} // 8-BIT BUS`;
    if (p === 'scan') return 'GLITCH SEARCH // PULSES UNDER 5 ns // CH 00–15';
    if (p === 'glitch') return `GLITCH ON ${CH[gc]} // ${gw.toFixed(1)} ns AT ${rel(g0)} ns`;
    if (p === 'done') return `${NB} CYCLES DECODED // ${CH[gc]} GLITCH FILTERED // TIMING OK`;
    return `tSU ${tsu.toFixed(1)} ns < ${TSU.toFixed(1)} ns MIN // ${CH[gc]} → /WR AT ${rel(g1)} ns`;
  }
  function cursors(t) {
    const p = phase(t);
    if (p === 'arm') return [null, null];
    if (p === 'cap' || p === 'full') return [Ttr, null];
    if (p === 'dec') {
      const c = cyc[nDec(t) - 1];
      return [c.s, c.s + 3 * P];
    }
    if (p === 'scan') return [t < tSc ? cyc[NB - 1].s : null, null];
    if (p === 'viol') return [g1, cg.e];
    return [g0, g1];
  }
  const scanNs = t => (t < tSc || t >= tGf ? null : g0 * clamp((quant(t, 12) - tSc) / (tGf - tSc - 2 * AF), 0, 1));

  /* ---------- layout ---------- */
  function lay(w, h, port) {
    if (!port) return { gx: 170, gy: 196, gw: w - 200, gh: 580, tl: [170, 34], tr: [w - 40, 34], st: [w * 0.56, 34] };
    return {
      gx: 128,
      gy: 470,
      gw: w - 150,
      gh: clamp(h - 700, 600, 1500),
      tl: [40, 40],
      tr: [w - 40, 220],
      st: [40, 220],
    };
  }

  function trace(c, x0, w, y, rh, t1) {
    const yh = y + rh * 0.24,
      yl = y + rh * 0.76,
      px = t => x0 + (t / TW) * w;
    let l = lvAt(c, 0);
    X.moveTo(px(0), l ? yh : yl);
    for (const [t, nl] of tr[c]) {
      if (t <= 0) continue;
      if (t > t1) break;
      const xx = px(t);
      X.lineTo(xx, l ? yh : yl);
      X.lineTo(xx, nl ? yh : yl);
      l = nl;
    }
    X.lineTo(px(t1), l ? yh : yl);
  }
  function busCell(x0, x1, y, rh, s, c, f) {
    const yc = y + rh / 2,
      hh = rh * 0.3,
      e = Math.min(hh, (x1 - x0) * 0.2);
    X.beginPath();
    X.moveTo(x0, yc);
    X.lineTo(x0 + e, yc - hh);
    X.lineTo(x1 - e, yc - hh);
    X.lineTo(x1, yc);
    X.lineTo(x1 - e, yc + hh);
    X.lineTo(x0 + e, yc + hh);
    X.closePath();
    X.strokeStyle = c;
    X.lineWidth = 2;
    X.stroke();
    T(s, (x0 + x1) / 2, yc + 1, f, c, 'center', 'middle');
  }

  return flickered({
    dur,
    draw(lt) {
      const p = phase(lt);
      once('in', true, () => (sfx('stat'), sfx('relay')));
      once('trig', lt >= tTrig, () => (sfx('lock'), sfx('relay')));
      if (p === 'cap') chatS('chatter');
      if (p === 'scan') chatS('blip', 2600);
      for (let k = 0; k < NB; k++) once('d' + k, lt >= tD0 + k * RS, () => chatS('type'));
      once('gl', lt >= tGf, () => sfx('tick', true));
      once('end', lt >= tEnd, () => (viol ? (sfx('ng'), sfx('stamp')) : (sfx('ok'), sfx('stamp'))));

      const { w, h, port } = fitStage(stage(), 1300),
        G = lay(w, h, port),
        { gx, gy, gw: GW, gh } = G,
        NR = ROWS.length,
        rh = gh / NR,
        xOf = t => gx + (t / TW) * GW,
        Gr = A('g'),
        O = A('a'),
        since = lt - t0Of(p);

      // the green grid: a line every 160 ns from the trigger, ++ marks on them and + crosses between at each row
      {
        const lines = [];
        for (let t = Ttr - 160 * Math.floor(Ttr / 160); t <= TW; t += 160) lines.push(t);
        pen(Gr, 2);
        X.beginPath();
        for (const t of lines) {
          X.moveTo(xOf(t), gy - 12);
          X.lineTo(xOf(t), gy + gh);
        }
        X.stroke();
        pen(Gr, 1.5);
        X.beginPath();
        for (let r = 1; r < NR; r++) {
          const y = gy + r * rh;
          for (const t of lines) {
            const x = xOf(t);
            X.moveTo(x - 12, y);
            X.lineTo(x + 12, y);
            X.moveTo(x - 6, y - 7);
            X.lineTo(x - 6, y + 7);
            X.moveTo(x + 6, y - 7);
            X.lineTo(x + 6, y + 7);
            const xm = xOf(t + 80);
            if (t + 80 < TW) {
              X.moveTo(xm - 9, y);
              X.lineTo(xm + 9, y);
              X.moveTo(xm, y - 9);
              X.lineTo(xm, y + 9);
            }
          }
        }
        X.stroke();
      }
      // the orange rulers: the rows down the left, the time along the foot
      {
        const ax = gx - 16;
        pen(O, 2.5);
        X.beginPath();
        X.moveTo(ax, gy - 12);
        X.lineTo(ax, gy + gh);
        X.moveTo(gx - 30, gy + gh + 4);
        X.lineTo(gx + GW, gy + gh + 4);
        X.stroke();
        pen(O, 1.5);
        X.beginPath();
        for (let r = 0; r <= NR * 4; r++) {
          const y = gy + (r * rh) / 4;
          X.moveTo(ax, y);
          X.lineTo(ax - (r % 4 ? 6 : 14), y);
        }
        for (let t = Ttr % 10; t <= TW; t += 10) {
          const x = xOf(t),
            mj = Math.round(t - Ttr) % 40 === 0;
          X.moveTo(x, gy + gh + 4);
          X.lineTo(x, gy + gh + (mj ? 22 : 12));
        }
        X.stroke();
        const lf = FB(port ? 22 : 26, 900);
        ROWS.forEach(([nm], r) => T(nm, ax - 20, gy + r * rh + rh / 2, lf, O, 'right', 'middle', 0.8));
        const tf = FB(port ? 18 : 22, 900);
        for (let t = Ttr - 80; t <= TW; t += port ? 160 : 80) {
          if (t < 0) continue;
          const v = Math.round(t - Ttr);
          T(v === 0 ? '±0' : (v > 0 ? '+' : '') + v, xOf(t), gy + gh + 44, tf, O, 'center', 'middle', 0.85);
        }
        T('ns', gx - 30, gy + gh + 44, FC(19, 700), O, 'left', 'middle');
      }

      // armed: the waiting box; afterwards the capture
      if (p === 'arm') {
        const bw = Math.min(GW * 0.6, 460),
          bh = Math.min(gh * 0.2, 110),
          bx = gx + GW / 2 - bw / 2,
          by = gy + gh * 0.45 - bh / 2,
          on = flip(lt, 3),
          c = on ? '#000' : O;
        FR(bx, by, bw, bh, on ? O : '#000');
        SR(bx + 1.5, by + 1.5, bw - 3, bh - 3, O, 3);
        T(
          'トリガ待ち',
          bx + bw / 2,
          by + bh * 0.34,
          FM(fit('トリガ待ち', FM, bw * 0.7, bh * 0.38)),
          c,
          'center',
          'middle'
        );
        T(
          'WAITING FOR TRIGGER',
          bx + bw / 2,
          by + bh * 0.74,
          FB(
            fit('WAITING FOR TRIGGER', z => FB(z, 900), bw * 0.86, bh * 0.28, 0.86),
            900
          ),
          c,
          'center',
          'middle',
          0.86
        );
      } else {
        const tf = fillNs(lt),
          nd = nDec(lt);
        // the traces, one path per colour
        pen(O, 2.2);
        X.lineJoin = 'miter';
        X.beginPath();
        ROWS.forEach(([, c], r) => {
          if (typeof c === 'number') trace(c, gx, GW, gy + r * rh, rh, tf);
        });
        X.stroke();
        // the bus lanes, cycle by cycle as the decode resolves
        const bf = FB(Math.min(rh * 0.36, ((3 * P) / TW) * GW * 0.26), 900);
        for (let k = 0; k < nd; k++) {
          const c = cyc[k],
            cur = k === nd - 1 && p === 'dec',
            col = cur ? A('w') : O;
          busCell(xOf(c.s + 4), xOf(c.s + 3 * P + 4), gy + rh, rh, hex(c.a), col, bf);
          const da = c.w ? c.s + 6 : c.s + 1.5 * P + 5,
            db = c.e + (c.w ? 4 : 0);
          busCell(xOf(da), xOf(db), gy + 2 * rh, rh, (c.w ? 'W' : 'R') + hex(c.d, 1), col, bf);
        }
        // the unfilled part, and the capture's white front
        if (tf < TW) FR(xOf(tf) - 1.5, gy - 12, 3, gh + 12, A('w'));
        // the trigger, three white cels as it fires
        const xt = xOf(Ttr),
          wc = lt - tTrig < 3 * AF && Math.floor((lt - tTrig) * 24) !== 1;
        pen(wc ? A('w') : O, wc ? 4 : 2, [8, 5]);
        X.beginPath();
        X.moveTo(xt, gy - 12);
        X.lineTo(xt, gy + gh);
        X.stroke();
        pen(O, 1);
        lbox('TRIG', xt, gy - 44, 18, wc ? 'w' : 'a', true, 'center');
        // the cursors
        const [ca, cb] = cursors(lt);
        [
          [ca, 'A'],
          [cb, 'B'],
        ].forEach(([tt, s]) => {
          if (tt == null) return;
          const xx = xOf(tt);
          pen(A('w', 0.8), 1.5, [4, 4]);
          X.beginPath();
          X.moveTo(xx, gy);
          X.lineTo(xx, gy + gh);
          X.stroke();
          FR(xx - 9, gy + gh - 18, 18, 18, A('w'));
          T(s, xx, gy + gh - 8, FB(13, 900), '#000', 'center', 'middle');
        });
        pen(O, 1);
        // the glitch search's sweep
        const sc = scanNs(lt);
        if (sc != null) FR(xOf(sc) - 2, gy, 4, gh, A('w'));
        // the glitch, boxed red: it swaps on twos for a moment when found, then holds
        const gl = lt < tGf ? 0 : lt - tGf < 0.6 ? (flip(lt - tGf, 12) ? 1 : 2) : 3;
        if (gl === 1 || gl === 3) {
          const r = rowOf(gc),
            x0 = xOf(g0),
            x1 = xOf(g1),
            yy = gy + r * rh,
            k = p === 'done' ? 'g' : 'r';
          SR(x0 - 9, yy + 4, x1 - x0 + 18, rh - 8, A(k), 3);
          const s = 'GLITCH ' + gw.toFixed(1) + ' ns',
            f = FB(Math.min(rh * 0.36, 22), 900),
            tw = MW(s, f) + 14,
            lx = x1 + 16 + tw > gx + GW ? x0 - 16 - tw : x1 + 16;
          FR(lx, yy + rh * 0.26, tw, rh * 0.48, A(k));
          T(s, lx + 7, yy + rh / 2 + 1, f, '#000', 'left', 'middle');
        }
        // the violation: the glitch's edge and /WR's rising edge boxed together, the setup time between them
        if (p === 'viol') {
          const xe = xOf(g1),
            xw = xOf(cg.e),
            y0 = gy + rowOf(gc) * rh + 2,
            y1 = gy + rowOf(14) * rh + rh - 2,
            on = flip(lt - tEnd, 5) || lt - tEnd > 1.2;
          pen(A('r'), on ? 4 : 1.5);
          X.strokeRect(xe - 12, y0, xw - xe + 24, y1 - y0);
          const s = 'tSU ' + tsu.toFixed(1) + ' ns',
            f = FB(24, 900),
            tw = MW(s, f) + 14;
          FR(xw + 18, y1 - 34, tw, 32, A('r'));
          T(s, xw + 25, y1 - 17, f, '#000', 'left', 'middle');
        }
      }

      // the corner boxes
      cap(
        'LOGIC ANALYZER',
        `論理解析   PROBE POD ${pod} // LA-16 // 16 CH × 4096 // 200 MS/s`,
        G.tl[0],
        G.tl[1],
        port ? 36 : 40
      );
      const f1 = FB(26, 900),
        f2 = FB(46, 900),
        tbw = Math.max(MW('TARGET :', f1) * 0.82, MW(target, f2) * 0.78) + 40;
      {
        const [x, y] = G.tr,
          bh = 104;
        FR(x - tbw, y, tbw, bh, '#000');
        SR(x - tbw + 1.5, y + 1.5, tbw - 3, bh - 3, O, 3);
        T('TARGET :', x - tbw + 16, y + 30, f1, O, 'left', 'middle', 0.82);
        T(target, x - 16, y + 74, f2, O, 'right', 'middle', 0.78);
        T('MEMORY BUS // PROBED BY CASPER', x - 6, y + bh + 26, FC(19, 700), O, 'right', 'middle');
      }
      // the state, boxed, its kanji and the sample count under it; what is happening under the time ruler
      {
        const [jp, en, k] = PH[p],
          inv = p === 'viol' ? flip(since, 5) : p === 'arm' ? false : since > 0.5 || flip(since, 12),
          fill = p === 'done' || p === 'viol' ? inv : p !== 'arm' && since < 0.5 && inv,
          al = port ? 'left' : 'right',
          sx = port ? G.st[0] : G.tr[0] - tbw - 34,
          sy = G.st[1],
          fs = port ? 34 : 38;
        lbox(en, sx, sy, fs, k, fill, al, '#000');
        T(jp, sx, sy + fs * 1.45 + 34, FM(port ? 28 : 30), A(k), al, 'middle');
        const smp = Math.round((fillNs(lt) / TW) * 4096);
        T(`SAMPLES ${pad(smp, 4)} / 4096`, sx, sy + fs * 1.45 + 76, FC(19, 700), A(k), al);
        T(message(p, lt), gx - 30, gy + gh + 80, FC(port ? 19 : 21, 700), A(k));
      }
      // the end: APPROACHING LIMITS-style boxes at the right of the grid
      if (p === 'viol' || p === 'done') {
        const s1 = p === 'viol' ? 'SETUP TIME VIOLATION' : 'GLITCH FILTERED',
          s2 = p === 'viol' ? 'DANGER' : 'TIMING OK',
          k = p === 'viol' ? 'r' : 'g',
          on = since > 1.2 || flip(since, 5),
          rt = xOf(g1) < gx + GW / 2,
          x = rt ? gx + GW - 10 : gx + 10,
          al = rt ? 'right' : 'left',
          y = gy + gh * (port ? 0.62 : 0.56);
        if (on) {
          lbox(s1, x, y, port ? 30 : 34, k, false, al, '#000');
          lbox(s2, x, y + (port ? 52 : 58), port ? 46 : 52, k, false, al, '#000');
        }
      }
      X.restore();
    },
  });
});
