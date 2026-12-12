import { H, VM, W, X, retarget } from '../core/canvas.js';
import { boardLayer, putBoard } from '../core/layer.js';
import { TAU, clamp, flip, hash, mkOnce, n1, pad, ri, rr, shuffle } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, FT, MW, T, TI, TS, fit, fontKey } from '../core/type.js';
import { FR, L, SR, flickered, mbox, seven } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* Seismic array (地震観測網). Not in the reference videos: an original screen in the monitors' vocabulary, laid out
   as a top ribbon over a full-width record:
   - the ribbon: the title cell, then the hypocentre solution as a row of cells: EVENT, ORIGIN TIME (seven-segment),
     a giant MAGNITUDE, DEPTH, EPICENTRE, PICKS, SOURCE;
   - below it, the record of 8–12 stations across the width, running 8× real time and stepping left on twos: quiet
     microseism until an event arrives, then the P and S waves reach the stations in turn by distance, each arrival
     picked with a blue P or red S mark, a flat band under the shaking and the row's status cells lit;
   - the epicentre map as a card inside the record's older (left) end: the stations round HQ, a range circle at each
     station once its S−P time is known, closing in held steps on the source, and an estimate that tightens as more
     circles close;
   - the event sequence as a ladder down the right side, which is also the status: MONITORING, then for each event
     DETECTED, LOCATING, SOLVED; SOURCE MOVING after the second; EPICENTRE LOCKED at the end. The step reached is
     solid (flashing as the old status chip did), the ones passed are ticked.
   Three events, each nearer and stronger (the source is moving on HQ): the epicentres are joined into a track with
   its projection, and the third ends in EPICENTRE LOCKED.
   The static parts are drawn once per size into a layer (the map card into its own, as the record runs under it);
   the record (bands, traces, picks, time axis) is drawn in one-second chunks, each once, and copied into place; only
   the status cells, the map's circles, the ladder and the readouts are drawn every frame. */
const DUR = 12.5,
  RHZ = 12, // record steps a second (on twos)
  SPN = 8, // samples a step
  DTS = 1 / 12, // record seconds a sample: 96 samples a scene second, so the record runs 8× real time
  KD = RHZ * SPN * DTS, // record seconds per scene second
  NWIN = 480, // samples across the panel: 40 s of record
  VP = 5.9, // km/s
  VS = 3.4,
  SPAN = 48, // km from HQ to the map's nearer edge
  CH = 96, // samples in one chunk of the drawn record (a scene second)
  CLOSE = 0.5, // s for a range circle to close on its true radius
  CL = 1.2, // the trace clips at the rails here, just past its row (units of 0.45 row heights)
  NCACHE = 7200; // samples kept per station (75 s of scene)
const CODES = [
  'KMR',
  'ASG',
  'TNZ',
  'OWK',
  'SNG',
  'HKB',
  'MYN',
  'KGR',
  'NBT',
  'YMS',
  'TKO',
  'OHR',
  'SKM',
  'IZK',
  'GTB',
  'KZN',
];
// the ribbon's readout cells: English, Japanese, share of the width
const CELLS = [
  ['EVENT', '事象', 1.05],
  ['ORIGIN TIME', '発震時刻', 1.6],
  ['MAGNITUDE', '規模', 1.05],
  ['DEPTH', '深さ', 0.85],
  ['EPICENTRE', '震央', 1.05],
  ['PICKS', '検測', 0.95],
  ['SOURCE', '震源移動', 1.25],
];

EV('seismic', { tv: 1.3, eoe: 1.1, rb: 1 }, 'tension', () => {
  const once = mkOnce(),
    nS = ri(8, 12),
    codes = shuffle(CODES),
    a0 = rr(0, TAU),
    // stations spread round HQ, one close by; rows are in station-number order, not by direction
    sta = shuffle(
      Array.from({ length: nS }, (_, i) => {
        const a = a0 + (i / nS) * TAU + rr(-0.22, 0.22),
          r = i === 0 ? rr(1.5, 4) : rr(10, 32);
        return { x: Math.cos(a) * r, y: Math.sin(a) * r, sd: rr(0, 99), g: rr(0.8, 1.2) };
      })
    ).map((s, i) => ({ ...s, code: codes[i] })),
    // the source: three events on a line from 40–45 km out towards HQ
    aS = rr(0, TAU),
    r0 = rr(40, 45),
    aE = aS + rr(-0.5, 0.5),
    rE = rr(1.5, 4),
    p0 = [Math.cos(aS) * r0, Math.sin(aS) * r0],
    p1 = [Math.cos(aE) * rE, Math.sin(aE) * rE],
    fr = [0, rr(0.42, 0.5), rr(0.8, 0.86)],
    tE = [rr(0.45, 0.75), rr(3.9, 4.3), rr(7.1, 7.4)],
    mag = [rr(2.6, 3.2), rr(3.7, 4.2), rr(4.8, 5.4)],
    dep = [rr(9, 13), rr(5, 7.5), rr(0.8, 2.4)],
    nSol = Math.max(3, Math.ceil(nS * 0.6)), // circles closed before the solution is given
    evs = tE.map((t, k) => {
      const x = p0[0] + (p1[0] - p0[0]) * fr[k] + rr(-1.5, 1.5),
        y = p0[1] + (p1[1] - p0[1]) * fr[k] + rr(-1.5, 1.5),
        o = t * KD,
        st = sta.map(s => {
          const de = Math.hypot(s.x - x, s.y - y),
            dh = Math.hypot(de, dep[k]),
            tP = o + dh / VP,
            tS = o + dh / VS;
          return { de, tP, tS, pP: tP / KD, pS: tS / KD, a: ((10 ** (0.5 * (mag[k] - 3)) * 14) / (dh + 6)) * s.g };
        }),
        order = st.map((_, i) => i).sort((a, b) => st[a].pS - st[b].pS),
        ea = rr(0, TAU),
        em = rr(3, 6);
      return {
        k,
        x,
        y,
        z: dep[k],
        M: mag[k],
        o,
        st,
        ex: Math.cos(ea) * em,
        ey: Math.sin(ea) * em,
        p1: Math.min(...st.map(q => q.pP)),
        tSol: st[order[nSol - 1]].pS + CLOSE + 2 / 24,
      };
    }),
    tLock = evs[2].tSol + 0.3,
    b0 = ri(0, 86399) + rr(0, 1), // the clock at the start of the showing
    hills = Array.from({ length: 4 }, () => ({
      x: rr(-44, 44),
      y: rr(-44, 44),
      r: rr(9, 18),
      ph: [rr(0, TAU), rr(0, TAU), rr(0, TAU)],
    })),
    lake = { x: rr(-22, 22), y: rr(-22, 22), r: rr(5, 8), ph: [rr(0, TAU), rr(0, TAU), rr(0, TAU)] },
    cache = {},
    smp = sta.map(() => new Float32Array(NCACHE + 720).fill(NaN)); // from sample −720
  // the event sequence down the ladder: [Japanese, English, when it is reached (scene s), colour, event number]
  const steps = [['監視中', 'MONITORING', 0, 'a', 0]];
  evs.forEach((e, k) => {
    steps.push(
      ['震動検知', 'DETECTED', e.p1, 'r', k + 1],
      ['震源推定', 'LOCATING', e.p1 + 0.6, 'b', k + 1],
      ['震源決定', 'SOLVED', e.tSol, k === 2 ? 'r' : 'w', k + 1]
    );
    if (k === 1) steps.push(['震源移動', 'SOURCE MOVING', Math.min(e.tSol + 0.5, evs[2].p1 - 0.1), 'r', 0]);
  });
  steps.push(['震源確定', 'EPICENTRE LOCKED', tLock, 'r', 0]);

  /* ---------- the record ---------- */
  // the ground motion at station i, sample n (n = 0 at the start of the showing)
  const sig0 = (i, n) => {
    const s = sta[i],
      tau = n * DTS;
    let v = (hash(n * 0.7311 + s.sd) - 0.5) * 0.14 + n1(n * 0.11 + s.sd) * 0.07;
    for (const e of evs) {
      const q = e.st[i],
        u = tau - q.tP;
      if (u < 0 || u > 45) continue;
      const nz = hash(n * 1.937 + i * 3.1 + e.k * 7.7) - 0.5;
      v += q.a * 0.32 * Math.exp(-u / 2) * (Math.sin(u * 10.5 + s.sd) * 0.7 + nz * 0.7);
      const w = tau - q.tS;
      if (w >= 0) v += q.a * Math.min(1, w / 0.35) * Math.exp(-w / 4) * (Math.sin(w * 5.6 + s.sd * 2) * 0.6 + nz * 1.1);
    }
    return v;
  };
  const sig = (i, n) => {
    const j = n + 720;
    if (j < 0 || j >= NCACHE + 720) return sig0(i, n);
    const a = smp[i];
    if (a[j] !== a[j]) a[j] = sig0(i, n);
    return a[j];
  };
  const clock = sec => {
    const t = (((b0 + sec) % 86400) + 86400) % 86400;
    return [
      `${pad(Math.floor(t / 3600))}:${pad(Math.floor(t / 60) % 60)}:${pad(Math.floor(t) % 60)}`,
      pad(Math.floor((t % 1) * 100)),
    ];
  };
  // the latest event whose first arrival has been picked
  const cur = qt => {
    let c = -1;
    evs.forEach((e, k) => qt >= e.p1 && (c = k));
    return c;
  };
  const nClosed = (e, qt) => e.st.reduce((a, q) => a + (qt >= q.pS + CLOSE), 0);
  // how far the estimate still is from the truth (1 at three circles, falling as more close)
  const errF = (e, qt, nc) => (qt >= e.tSol ? (qt >= tLock || e.k < 2 ? 0 : 0.06) : 2 / Math.max(2, nc - 1));
  const brg = (x, y) => (((Math.atan2(x, y) * 180) / Math.PI + 360) % 360).toFixed(0).padStart(3, '0');

  /* ---------- layout ---------- */
  function geo() {
    const land = W >= H * 1.1,
      s = (land ? Math.min(W, H * 1.7) : Math.min(W * 1.5, H)) / 100,
      m = s * 1.5,
      bh = s * 2.3, // a bar's height
      rh = land ? s * 10 : s * 18, // the ribbon: one row of cells, or two on a tall screen
      rib = { x: m, y: m, w: W - m * 2, h: rh },
      top = m + rh + m,
      bot = H - m - s * 2.2,
      lw = land ? Math.min(W * 0.19, s * 30) : W * 0.3,
      Lp = { x: W - m - lw, y: top, w: lw, h: bot - top },
      Tp = { x: m, y: top, w: W - m * 3 - lw, h: bot - top },
      lab = Math.min(Tp.w * 0.22, s * 8.5); // the station tags' column
    let Rp, Mp;
    if (land) {
      // the record fills the panel; the map is a card over its older end, at the lower left
      Rp = Tp;
      const ax = s * 2.3,
        ch = Math.min((Tp.h - bh - ax) * 0.6, (Tp.w - lab) * 0.42),
        cw = Math.min(ch * 1.1, (Tp.w - lab) * 0.42);
      Mp = { x: Tp.x + lab + s * 0.6, y: Tp.y + Tp.h - ax - ch - s * 0.6, w: cw, h: ch };
    } else {
      // a tall screen: the record over the upper part of the panel, the map card under it
      const ch = Math.min(Tp.w * 0.95, Tp.h * 0.4);
      Rp = { x: Tp.x, y: Tp.y, w: Tp.w, h: Tp.h - ch - m };
      Mp = { x: Tp.x, y: Tp.y + Tp.h - ch, w: Tp.w, h: ch };
    }
    return { land, s, m, bh, bot, rib, Tp, Rp, Mp, Lp };
  }
  /* the record's parts. A sample is m/8 device pixels wide, so a record step (8 samples) and a chunk (CH samples,
     cw px) are whole pixels; the window holds as many whole steps as fit (about NWIN samples, 40 s) and is
     right-aligned on a device pixel: every copy of the record is pixel for pixel. The pixels are the whole screen's
     (the canvas's size over the screen's), even when the canvas holds a close-up (core/canvas.js, the view), so a
     close-up shows the same record. */
  const tg = g => {
    const { Rp, s } = g,
      k = X.canvas.width / W,
      bh = s * 2.3,
      ax = s * 2.3,
      lw = Math.min(Rp.w * 0.22, s * 8.5),
      sw = Rp.w > s * 48 ? s * 8.5 : 0,
      xr = Rp.x + Rp.w - sw,
      wd = Math.max(8, (xr - Rp.x - lw) * k), // device px available
      mm = Math.max(1, Math.round((wd / NWIN) * 8)),
      pd = mm / 8,
      nw = clamp(Math.floor(wd / pd / SPN) * SPN, SPN * 4, NWIN + 160),
      cw = CH * pd,
      x1 = Math.floor(xr * k) / k,
      x0 = x1 - (nw * pd) / k,
      y0 = Math.round((Rp.y + bh) * k) / k,
      y1 = Math.round((Rp.y + Rp.h - ax) * k) / k;
    return { k, bh, ax, lw, sw, cw, pd, nw, px: pd / k, x0, x1, y0, y1, rh: (y1 - y0) / nS };
  };
  // the map's drawing area and scale
  const mg = g => {
    const { Mp, s } = g,
      bh = s * 2.3,
      x = Mp.x + 1,
      y = Mp.y + bh,
      w = Mp.w - 2,
      h = Mp.h - bh - 1;
    return { x, y, w, h, cx: x + w / 2, cy: y + h / 2, ppk: Math.min(w, h) / (2 * SPAN) };
  };
  // the ribbon's cells: the title, then the readouts
  const cells = g => {
    const { rib, s, land } = g,
      gap = s * 0.5,
      tot = CELLS.reduce((a, c) => a + c[2], 0);
    if (land) {
      const tw = rib.w * 0.2,
        u = (rib.w - tw - gap * CELLS.length) / tot;
      let x = rib.x + tw + gap;
      return {
        title: { x: rib.x, y: rib.y, w: tw, h: rib.h },
        r: CELLS.map(c => {
          const o = { x, y: rib.y, w: u * c[2], h: rib.h };
          x += u * c[2] + gap;
          return o;
        }),
      };
    }
    // two rows: the title and three readouts, then four readouts
    const h = (rib.h - gap) / 2,
      row = (list, y, x0, w) => {
        const t = list.reduce((a, i) => a + CELLS[i][2], 0),
          u = (w - gap * (list.length - 1)) / t;
        let x = x0;
        return list.map(i => {
          const o = { x, y, w: u * CELLS[i][2], h };
          x += u * CELLS[i][2] + gap;
          return o;
        });
      },
      tw = rib.w * 0.34,
      a = row([0, 1, 2], rib.y, rib.x + tw + gap, rib.w - tw - gap),
      b = row([3, 4, 5, 6], rib.y + h + gap, rib.x, rib.w);
    return { title: { x: rib.x, y: rib.y, w: tw, h }, r: [...a, ...b] };
  };
  // the ladder's rungs
  const rungs = g => {
    const { Lp, s } = g,
      bh = s * 2.3,
      n = steps.length + 1, // the last rung is double height
      gp = s * 0.35,
      u = (Lp.h - bh - s * 0.6 - gp * (steps.length - 1)) / n;
    let y = Lp.y + bh + s * 0.6;
    return steps.map((_, i) => {
      const h = i === steps.length - 1 ? u * 2 : u,
        o = { x: Lp.x + s * 2.2, y, w: Lp.w - s * 2.2, h };
      y += h + gp;
      return o;
    });
  };

  /* ---------- the static layers ---------- */
  // r's part of the screen as a still picture in the canvas's own pixels (only the part on the canvas: core/layer.js),
  // its corner on a whole pixel so the copy is pixel for pixel; draw() draws in screen units
  function layer(name, r, draw) {
    const e = cache[name] || (cache[name] = {});
    X.save();
    X.translate(r.x, r.y);
    const m = X.getTransform(),
      fx = (m.e - Math.round(m.e)) / m.a - r.x,
      fy = (m.f - Math.round(m.f)) / m.d - r.y,
      key = `${W}x${H}/${E.id}/${fontKey()}/${r.x},${r.y},${r.w},${r.h}`,
      L = boardLayer(
        e,
        r.w,
        r.h,
        key,
        () => {
          X.translate(fx, fy);
          draw();
        },
        null
      );
    X.restore();
    putBoard(L);
  }
  function bar(r, title, jp, g) {
    const { s } = g,
      bh = s * 2.3;
    FR(r.x, r.y, r.w, bh, A('a'));
    const jw = MW(jp, FM(bh * 0.7)),
      f = FB(
        Math.min(
          bh * 0.62,
          fit(title, z => FB(z, 900), Math.max(4, r.w - jw - s * 2.4), 99, 0.92)
        ),
        900
      );
    T(title, r.x + s * 0.7, r.y + bh * 0.54, f, '#000', 'left', 'middle', 0.92);
    TS(jp, r.x + r.w - s * 0.7, r.y + bh * 0.56, FM(bh * 0.7), '#000', bh * 0.02, 'right', 'middle');
    SR(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, A('a', 0.7), Math.max(1, s * 0.12));
    return bh;
  }
  function drawStatic(g) {
    const { s } = g;
    ribbonStatic(g);
    traceStatic(g);
    ladderStatic(g);
    // footer rule with ticks
    const fy = g.bot + s * 1.2,
      m = g.m;
    X.strokeStyle = A('a', 0.55);
    X.lineWidth = 1;
    X.beginPath();
    X.moveTo(m, fy);
    X.lineTo(W - m, fy);
    for (let i = 0; i <= 80; i++) {
      const x = m + ((W - m * 2) * i) / 80;
      X.moveTo(x, fy);
      X.lineTo(x, fy - s * (i % 10 ? 0.35 : 0.8));
    }
    X.stroke();
  }
  // the ribbon: the title cell on the field colour, then each readout's label tab
  function ribbonStatic(g) {
    const { s } = g,
      C = cells(g),
      t = C.title,
      jt = '地震観測網',
      jf = Math.min(
        t.h * (g.land ? 0.5 : 0.56),
        fit(jt, z => FM(z), t.w * 0.9, 999)
      );
    FR(t.x, t.y, t.w, t.h, A('a'));
    TS(jt, t.x + s * 0.6, t.y + jf * 0.95, FM(jf), '#000', jf * 0.03, 'left', 'alphabetic');
    const ef = Math.min(
      t.h * 0.22,
      fit('SEISMIC ARRAY', z => FB(z, 900), t.w * 0.9, 99, 0.88)
    );
    T('SEISMIC ARRAY', t.x + s * 0.6, t.y + jf * 1.1 + ef * 0.85, FB(ef, 900), '#000', 'left', 'alphabetic', 0.88);
    if (g.land) {
      const sub = `MAGI GEOPHYSICAL MONITOR // ${pad(nS)} STATIONS // 観測点 ${pad(nS)} // RECORD ×${KD}`;
      T(
        sub,
        t.x + s * 0.6,
        t.y + t.h - s * 0.6,
        FC(
          Math.min(
            s * 1.2,
            fit(sub, z => FC(z, 700), t.w - s * 1.2, 99)
          ),
          700
        ),
        '#000'
      );
    }
    C.r.forEach((r, i) => {
      const th = Math.min(r.h * 0.3, s * 2.3),
        [en, jp] = CELLS[i];
      FR(r.x, r.y, r.w, th, A('a'));
      const jf2 = th * 0.66,
        jw = MW(jp, FM(jf2));
      T(
        en,
        r.x + s * 0.4,
        r.y + th * 0.56,
        FB(
          Math.min(
            th * 0.6,
            fit(en, z => FB(z, 900), r.w - jw - s * 1.4, 99, 0.9)
          ),
          900
        ),
        '#000',
        'left',
        'middle',
        0.9
      );
      if (r.w - jw > s * 5) T(jp, r.x + r.w - s * 0.4, r.y + th * 0.56, FM(jf2, 700), '#000', 'right', 'middle');
      SR(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, A('a', 0.7), Math.max(1, s * 0.12));
    });
  }
  function traceStatic(g) {
    const { s, Rp } = g,
      t = tg(g);
    bar(Rp, `WAVEFORM RECORD  //  ${Math.round(t.nw * DTS)} s  //  Z-COMP`, '地震波形', g);
    X.lineWidth = 1;
    for (let i = 0; i < nS; i++) {
      const y = t.y0 + i * t.rh,
        cy = y + t.rh / 2,
        nb = Math.min(t.rh * 0.6, s * 2.1),
        two = t.rh > s * 3.4;
      if (i) {
        X.strokeStyle = A('a', 0.28);
        L(Rp.x, Math.round(y) + 0.5, Rp.x + Rp.w, Math.round(y) + 0.5);
      }
      X.strokeStyle = A('g', 0.2);
      L(t.x0, Math.round(cy) + 0.5, t.x1, Math.round(cy) + 0.5);
      // the station's number on a solid tab, its code beside, 観測点 under it when there is room
      const bx = Rp.x + s * 0.5,
        bw = nb * 1.4;
      FR(bx, cy - nb / 2, bw, nb, A('a'));
      T(pad(i + 1), bx + bw / 2, cy + nb * 0.05, FB(nb * 0.72, 900), '#000', 'center', 'middle', 0.9);
      const cx = bx + bw + s * 0.45,
        cw = t.x0 - cx - s * 0.3;
      if (cw > s * 1.5) {
        const cf = Math.min(
          nb * (two ? 0.62 : 0.72),
          fit(sta[i].code, z => FB(z, 800), cw, 99, 0.9)
        );
        T(sta[i].code, cx, two ? cy - t.rh * 0.08 : cy + cf * 0.05, FB(cf, 800), A('a'), 'left', 'middle', 0.9);
        if (two)
          T('観測点', cx, cy + t.rh * 0.22, FM(Math.min(cf * 0.7, cw / 3.2), 700), A('a', 0.75), 'left', 'middle');
      }
    }
    X.strokeStyle = A('a', 0.6);
    L(t.x0 + 0.5, t.y0, t.x0 + 0.5, t.y1);
    if (t.sw) {
      L(t.x1 + 0.5, t.y0, t.x1 + 0.5, t.y1 + t.ax);
      const f = FB(Math.min(s * 1.05, t.ax * 0.45), 800),
        cw = s * 2.1,
        y = t.y1 + t.ax * 0.5;
      T('P', t.x1 + s * 0.5 + cw / 2, y, f, A('c'), 'center', 'middle');
      T('S', t.x1 + s * 0.8 + cw * 1.5, y, f, A('r'), 'center', 'middle');
      T('Δkm', Rp.x + Rp.w - s * 0.5, y, f, A('a', 0.8), 'right', 'middle');
    }
    X.strokeStyle = A('a', 0.6);
    L(Rp.x, t.y1 + 0.5, Rp.x + Rp.w, t.y1 + 0.5);
    T(
      'UTC+9',
      Rp.x + s * 0.5,
      t.y1 + t.ax * 0.55,
      FB(Math.min(s * 1.05, t.ax * 0.45), 800),
      A('a', 0.8),
      'left',
      'middle'
    );
  }
  // the ladder's bar and spine (the rungs themselves change, so they are drawn live)
  function ladderStatic(g) {
    const { s, Lp } = g;
    bar(Lp, 'EVENT SEQUENCE', '観測経過', g);
    const R = rungs(g),
      sx = Lp.x + s * 1.1;
    X.strokeStyle = A('a', 0.45);
    X.lineWidth = Math.max(1, s * 0.15);
    L(sx, R[0].y + R[0].h / 2, sx, R[R.length - 1].y + R[R.length - 1].h / 2);
    R.forEach(r => L(sx, r.y + r.h / 2, r.x, r.y + r.h / 2));
  }
  const blob = (cx, cy, r, ph) => {
    X.beginPath();
    for (let j = 0; j <= 48; j++) {
      const a = (j / 48) * TAU,
        q = r * (1 + 0.16 * Math.sin(2 * a + ph[0]) + 0.09 * Math.sin(3 * a + ph[1]) + 0.05 * Math.sin(5 * a + ph[2]));
      j ? X.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q) : X.moveTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q);
    }
    X.closePath();
  };
  function mapStatic(g) {
    const { s, Mp } = g,
      M = mg(g),
      P = (x, y) => [M.cx + x * M.ppk, M.cy - y * M.ppk];
    FR(Mp.x, Mp.y, Mp.w, Mp.h, '#000');
    bar(Mp, `EPICENTRE MAP  //  ${SPAN * 2} km`, '震央分布', g);
    SR(Mp.x + 0.5, Mp.y + 0.5, Mp.w - 1, Mp.h - 1, A('a'), Math.max(1.5, s * 0.22));
    X.save();
    X.beginPath();
    X.rect(M.x, M.y, M.w, M.h);
    X.clip();
    // relief: nested contours round a few summits; a lake in flat blue
    X.lineWidth = 1;
    for (const h of hills) {
      for (let l = 0; l < 4; l++) {
        const [x, y] = P(h.x, h.y);
        X.strokeStyle = A('a', l === 0 ? 0.26 : 0.15);
        blob(
          x,
          y,
          h.r * M.ppk * (1 - l * 0.22),
          h.ph.map(p => p + l * 0.35)
        );
        X.stroke();
      }
    }
    const [lx, ly] = P(lake.x, lake.y);
    blob(lx, ly, lake.r * M.ppk, lake.ph);
    X.fillStyle = A('c', 0.2);
    X.fill();
    X.strokeStyle = A('c', 0.6);
    X.stroke();
    // grid every 10 km
    X.strokeStyle = A('a', 0.13);
    X.beginPath();
    const nx = Math.ceil(M.w / 2 / M.ppk / 10),
      ny = Math.ceil(M.h / 2 / M.ppk / 10);
    for (let i = -nx; i <= nx; i++) {
      const x = Math.round(M.cx + i * 10 * M.ppk) + 0.5;
      X.moveTo(x, M.y);
      X.lineTo(x, M.y + M.h);
    }
    for (let j = -ny; j <= ny; j++) {
      const y = Math.round(M.cy + j * 10 * M.ppk) + 0.5;
      X.moveTo(M.x, y);
      X.lineTo(M.x + M.w, y);
    }
    X.stroke();
    // range rings round HQ
    X.setLineDash([s * 0.5, s * 0.45]);
    X.strokeStyle = A('a', 0.4);
    for (let r = 10; r <= 40; r += 10) {
      X.beginPath();
      X.arc(M.cx, M.cy, r * M.ppk, 0, TAU);
      X.stroke();
    }
    X.setLineDash([]);
    const lf = FT(Math.max(6, s * 0.9));
    for (let r = 10; r <= 40; r += 10)
      T(`${r}km`, M.cx + r * M.ppk * 0.707 + 3, M.cy - r * M.ppk * 0.707 - 2, lf, A('a', 0.6));
    // HQ: a square in a square
    const q = Math.max(3, s * 0.7);
    X.strokeStyle = A('w');
    X.lineWidth = Math.max(1, s * 0.15);
    X.strokeRect(M.cx - q, M.cy - q, q * 2, q * 2);
    FR(M.cx - q * 0.45, M.cy - q * 0.45, q * 0.9, q * 0.9, A('w'));
    T('HQ', M.cx + q * 1.5, M.cy + q * 1.2, FB(Math.max(6, s * 1), 800), A('w'), 'left', 'top');
    // the stations: outlined triangles with their codes
    X.strokeStyle = A('g');
    X.lineWidth = Math.max(1, s * 0.13);
    const tr = Math.max(3, s * 0.75),
      cf = FB(Math.max(6, s * 0.9), 800);
    sta.forEach(st => {
      const [x, y] = P(st.x, st.y);
      tri(x, y, tr);
      X.stroke();
      T(st.code, x + tr * 1.2, y + tr * 0.2, cf, A('g', 0.85), 'left', 'top');
    });
    X.restore();
    // north arrow and scale bar
    const nx0 = M.x + s * 1.5,
      ny0 = M.y + s * 1.4;
    X.fillStyle = A('a');
    X.beginPath();
    X.moveTo(nx0, ny0);
    X.lineTo(nx0 + s * 0.6, ny0 + s * 1.6);
    X.lineTo(nx0, ny0 + s * 1.2);
    X.lineTo(nx0 - s * 0.6, ny0 + s * 1.6);
    X.closePath();
    X.fill();
    T('N', nx0, ny0 + s * 2.6, FB(Math.max(6, s * 1), 800), A('a'), 'center', 'middle');
    const sbw = 10 * M.ppk,
      sx = M.x + M.w - s * 1.2 - sbw,
      sy = M.y + M.h - s * 1.2;
    FR(sx, sy - s * 0.3, sbw / 2, s * 0.3, A('a'));
    SR(sx + 0.5, sy - s * 0.3, sbw - 1, s * 0.3, A('a'), 1);
    T('10 km', sx + sbw / 2, sy - s * 0.6, FT(Math.max(6, s * 0.9)), A('a', 0.85), 'center', 'bottom');
  }
  const tri = (x, y, r) => {
    X.beginPath();
    X.moveTo(x, y - r);
    X.lineTo(x + r * 0.87, y + r * 0.5);
    X.lineTo(x - r * 0.87, y + r * 0.5);
    X.closePath();
  };

  /* ---------- the record ---------- */
  /* Restroking every trace once a record step cost ~8 ms a step at 1080p, so the record is drawn in one-second
     chunks (bands, traces, picks and the time axis for CH samples), each once, and every frame the five or six
     chunks under the window are copied into place, pixel for pixel. An arrival's pick mark is in its chunk from the
     start, but it shows only when the record reaches it, which is when it is picked. */
  const rec = { key: '', map: new Map(), pool: [] };
  function chunk(g, t, c) {
    const key = `${X.canvas.width}x${X.canvas.height}/${W}x${H}/${E.id}/${fontKey()}`;
    if (rec.key !== key) {
      for (const v of rec.map.values()) rec.pool.push(v);
      rec.map.clear();
      rec.key = key;
    }
    let o = rec.map.get(c);
    if (o) return o;
    o = rec.pool.pop() || document.createElement('canvas');
    const h = Math.max(1, Math.round((t.y1 + t.ax - t.y0) * t.k));
    if (o.width !== t.cw || o.height !== h) {
      o.width = t.cw;
      o.height = h;
    }
    const ctx = o.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, o.width, o.height);
    const back = retarget(ctx, W, H);
    try {
      ctx.setTransform(t.k, 0, 0, t.k, 0, -t.y0 * t.k);
      drawChunk(g, t, c);
    } finally {
      back();
    }
    rec.map.set(c, o);
    return o;
  }
  // chunk c in its own canvas: x from 0 (sample c·CH), y as on the page
  function drawChunk(g, t, c) {
    const { s } = g,
      nA = c * CH,
      xn = n => (n - nA) * t.px,
      cwc = t.cw / t.k;
    X.save();
    X.beginPath();
    X.rect(0, t.y0, cwc, t.y1 - t.y0);
    X.clip();
    // flat bands under the shaking, from the P arrival to well into the coda
    for (let i = 0; i < nS; i++)
      for (const e of evs) {
        const q = e.st[i],
          xa = xn(q.tP / DTS),
          xb = xn((q.tS + 14) / DTS);
        if (xb > 0 && xa < cwc)
          FR(xa, t.y0 + i * t.rh + 1, xb - xa, t.rh - 1, A(e.k === 2 ? 'r' : 'a', e.k === 2 ? 0.14 : 0.11));
      }
    // the traces, a sample or two past each edge so the chunks join, clipping at the rails
    const dn = t.px < 1.2 ? 2 : 1;
    X.strokeStyle = A('g');
    X.lineWidth = Math.max(1, s * 0.12);
    X.lineJoin = 'bevel';
    for (let i = 0; i < nS; i++) {
      const cy = t.y0 + (i + 0.5) * t.rh,
        a = t.rh * 0.45;
      X.beginPath();
      for (let n = nA - 2; n <= nA + CH + 2; n += dn) {
        const y = cy - clamp(sig(i, n), -CL, CL) * a;
        n === nA - 2 ? X.moveTo(xn(n), y) : X.lineTo(xn(n), y);
      }
      X.stroke();
    }
    // the picks: a mark through the row, its letter on a tab ahead of it (revealed as the record reaches it)
    const lab = t.rh > s * 1.6,
      tb = Math.min(t.rh * 0.36, s * 1.2),
      lf = FB(tb * 0.8, 900);
    X.lineWidth = Math.max(1.5, s * 0.16);
    for (let i = 0; i < nS; i++) {
      const y = t.y0 + i * t.rh;
      for (const e of evs) {
        const q = e.st[i];
        for (const [ta, col, ch] of [
          [q.tP, 'c', 'P'],
          [q.tS, 'r', 'S'],
        ]) {
          const x = (Math.round(xn(ta / DTS) * t.k) + 0.5) / t.k;
          if (x < -tb - 2 || x > cwc + 2) continue;
          X.strokeStyle = A(col);
          L(x, y + t.rh * 0.1, x, y + t.rh * 0.92);
          if (lab) {
            FR(x, y + t.rh * 0.06, tb * 0.95, tb, A(col));
            T(ch, x + tb * 0.48, y + t.rh * 0.06 + tb * 0.55, lf, '#000', 'center', 'middle');
          }
        }
      }
    }
    X.restore();
    // the time axis: a tick a second, the clock every ten
    const ay = t.y1;
    X.save();
    X.beginPath();
    X.rect(0, ay, cwc, t.ax);
    X.clip();
    X.strokeStyle = A('a', 0.8);
    X.lineWidth = 1;
    X.beginPath();
    for (let n = Math.ceil(nA / 12) * 12; n <= nA + CH; n += 12) {
      const x = (Math.round(xn(n) * t.k) + 0.5) / t.k;
      X.moveTo(x, ay);
      X.lineTo(x, ay + s * ((((n / 12) % 10) + 10) % 10 === 0 ? 0.7 : 0.3));
    }
    X.stroke();
    const af = FT(Math.min(s * 1.05, t.ax * 0.48));
    for (let n = Math.ceil((nA - 60) / 120) * 120; n <= nA + CH + 60; n += 120)
      T(clock(n * DTS)[0], xn(n), ay + t.ax * 0.68, af, A('a', 0.85), 'center', 'middle');
    X.restore();
  }
  /* the window: the chunks under it, copied into place; chunks gone off the left are recycled. The chunks are
     pictures in the whole screen's pixels (tg): when the canvas holds a close-up instead (core/canvas.js, the view),
     the chunks on it are drawn directly, at its own resolution. */
  function drawRecord(g, step) {
    const t = tg(g),
      nNow = step * SPN,
      n0 = nNow - t.nw,
      pd = t.pd,
      c0 = Math.floor(n0 / CH),
      whole = VM[0] === t.k && !VM[4] && !VM[5],
      vl = -VM[4] / VM[0], // the canvas's left and right edges on the screen
      vr = (X.canvas.width - VM[4]) / VM[0];
    for (let c = c0; c * CH < nNow; c++) {
      const a = Math.max(n0, c * CH),
        b = Math.min(nNow, (c + 1) * CH);
      if (b <= a) continue;
      if (whole) {
        const o = chunk(g, t, c),
          sx = (a - c * CH) * pd,
          sw = (b - a) * pd;
        X.drawImage(o, sx, 0, sw, o.height, t.x0 + ((a - n0) * pd) / t.k, t.y0, sw / t.k, o.height / t.k);
        continue;
      }
      const xa = t.x0 + (a - n0) * t.px,
        xb = t.x0 + (b - n0) * t.px;
      if (xb < vl || xa > vr) continue;
      X.save();
      X.beginPath();
      X.rect(xa, t.y0, xb - xa, t.y1 + t.ax - t.y0);
      X.clip();
      X.translate(t.x0 + (c * CH - n0) * t.px, 0);
      drawChunk(g, t, c);
      X.restore();
    }
    for (const c of rec.map.keys())
      if (c < c0 - 1 || c > Math.floor(nNow / CH) + 1) {
        rec.pool.push(rec.map.get(c));
        rec.map.delete(c);
      }
    // the status cells: P and S picked for the current event, and the station's distance from the source
    const qt = step / RHZ,
      cc = cur(qt);
    if (!t.sw || cc < 0) return;
    const { s, Rp } = g,
      e = evs[cc],
      cw = s * 2.1,
      ch = Math.min(t.rh * 0.6, s * 1.6),
      f = FB(ch * 0.62, 900),
      df = FT(Math.min(t.rh * 0.5, s * 1.15));
    for (let i = 0; i < nS; i++) {
      const q = e.st[i],
        cy = t.y0 + (i + 0.5) * t.rh,
        xP = t.x1 + s * 0.5,
        xS = xP + cw + s * 0.3,
        hp = qt >= q.pP,
        hs = qt >= q.pS;
      if (hp) FR(xP, cy - ch / 2, cw, ch, A('c'));
      else SR(xP + 0.5, cy - ch / 2 + 0.5, cw - 1, ch - 1, A('c', 0.4), 1);
      TI('P', xP + cw / 2, cy + ch * 0.04, f, hp ? '#000' : A('c', 0.4), 'center', 'middle');
      if (hs) FR(xS, cy - ch / 2, cw, ch, A('r'));
      else SR(xS + 0.5, cy - ch / 2 + 0.5, cw - 1, ch - 1, A('r', 0.4), 1);
      TI('S', xS + cw / 2, cy + ch * 0.04, f, hs ? '#000' : A('r', 0.4), 'center', 'middle');
      T(hs ? q.de.toFixed(1) : '--.-', Rp.x + Rp.w - s * 0.5, cy, df, hs ? A('w') : A('a', 0.45), 'right', 'middle');
    }
  }

  /* ---------- the map, live ---------- */
  function mapDyn(g, lt, qt) {
    const { s } = g,
      M = mg(g),
      P = (x, y) => [M.cx + x * M.ppk, M.cy - y * M.ppk],
      c = cur(qt),
      solved = evs.filter(e => qt >= e.tSol);
    X.save();
    X.beginPath();
    X.rect(M.x, M.y, M.w, M.h);
    X.clip();
    // the current event: stations lit as they pick, range circles closing on the source
    if (c >= 0) {
      const e = evs[c],
        tr = Math.max(3, s * 0.75);
      e.st.forEach((q, i) => {
        if (qt < q.pP) return;
        const [x, y] = P(sta[i].x, sta[i].y),
          fl = qt - (qt >= q.pS ? q.pS : q.pP) < 6 / 24 && flip(lt, 24);
        tri(x, y, tr);
        X.fillStyle = fl ? A('w') : A(qt >= q.pS ? 'b' : 'c');
        X.fill();
      });
      if (qt < e.tSol + 1.2 || c === 2)
        e.st.forEach((q, i) => {
          if (qt < q.pS) return;
          const k = clamp(Math.floor(((qt - q.pS) / CLOSE) * 6) / 6, 0, 1),
            [x, y] = P(sta[i].x, sta[i].y),
            r = q.de * M.ppk * (1 + 1.7 * (1 - k) ** 1.4);
          X.strokeStyle = k < 1 ? A('b') : A('g', qt >= e.tSol ? 0.35 : 0.7);
          X.lineWidth = k < 1 ? Math.max(1.5, s * 0.18) : 1;
          X.beginPath();
          X.arc(x, y, r, 0, TAU);
          X.stroke();
        });
      // the estimate: a cross and its error circle, jumping closer as circles close
      const nc = nClosed(e, qt);
      if (nc >= 3 && qt < tLock) {
        const f = errF(e, qt, nc),
          [x, y] = P(e.x + e.ex * f, e.y + e.ey * f),
          er = (0.8 + 6 * f) * M.ppk,
          cr = s * 0.9;
        X.strokeStyle = A('r');
        X.lineWidth = Math.max(1.5, s * 0.18);
        L(x - cr, y, x + cr, y);
        L(x, y - cr, x, y + cr);
        X.setLineDash([s * 0.4, s * 0.3]);
        X.beginPath();
        X.arc(x, y, Math.max(er, cr * 1.3), 0, TAU);
        X.stroke();
        X.setLineDash([]);
        if (qt < e.tSol)
          T(`EST ${pad(nc)}`, x + cr * 1.4, y - cr * 1.2, FB(Math.max(6, s * 0.95), 800), A('r'), 'left', 'bottom');
      }
    }
    // the solved epicentres: numbered rings joined into a track, projected on towards HQ
    if (solved.length) {
      const pts = solved.map(e => P(e.x, e.y));
      X.strokeStyle = A('a');
      X.lineWidth = Math.max(1.5, s * 0.22);
      X.beginPath();
      pts.forEach(([x, y], i) => (i ? X.lineTo(x, y) : X.moveTo(x, y)));
      X.stroke();
      if (solved.length >= 2) {
        const a = solved[solved.length - 2],
          b = solved[solved.length - 1],
          dx = b.x - a.x,
          dy = b.y - a.y,
          d = Math.hypot(dx, dy) || 1,
          ext = Math.hypot(b.x, b.y) * 1.25 + 4,
          [x0, y0] = P(b.x, b.y),
          [x1, y1] = P(b.x + (dx / d) * ext, b.y + (dy / d) * ext),
          ang = Math.atan2(y1 - y0, x1 - x0),
          ah = s * 1.1;
        X.strokeStyle = A('r');
        X.setLineDash([s * 0.7, s * 0.45]);
        L(x0, y0, x1, y1);
        X.setLineDash([]);
        X.fillStyle = A('r');
        X.beginPath();
        X.moveTo(x1, y1);
        X.lineTo(x1 - Math.cos(ang - 0.4) * ah, y1 - Math.sin(ang - 0.4) * ah);
        X.lineTo(x1 - Math.cos(ang + 0.4) * ah, y1 - Math.sin(ang + 0.4) * ah);
        X.closePath();
        X.fill();
        if (qt < tLock) T('PROJECTED', x1 + s * 0.6, y1, FB(Math.max(6, s * 0.95), 800), A('r'), 'left', 'middle');
      }
      const rr0 = Math.max(4, s * 0.95),
        nf = FB(rr0 * 1.15, 900);
      solved.forEach((e, i) => {
        const [x, y] = pts[i];
        FR(x - rr0, y - rr0, rr0 * 2, rr0 * 2, '#000');
        X.strokeStyle = A(e.k === 2 ? 'r' : 'a');
        X.lineWidth = Math.max(1.5, s * 0.2);
        X.beginPath();
        X.arc(x, y, rr0, 0, TAU);
        X.stroke();
        T(String(e.k + 1), x, y + rr0 * 0.08, nf, A(e.k === 2 ? 'r' : 'a'), 'center', 'middle');
      });
    }
    // the lock: crosshair across the map, a ring, the callout
    if (qt >= tLock) {
      const e = evs[2],
        [x, y] = P(e.x, e.y),
        r = s * 1.9;
      X.strokeStyle = A('w');
      X.lineWidth = Math.max(1.5, s * 0.16);
      L(M.x, y, x - r * 1.5, y);
      L(x + r * 1.5, y, M.x + M.w, y);
      L(x, M.y, x, y - r * 1.5);
      L(x, y + r * 1.5, x, M.y + M.h);
      X.beginPath();
      X.arc(x, y, r, 0, TAU);
      X.stroke();
    }
    X.restore();
    // the callout, kept inside the card
    if (qt >= tLock && (lt - tLock > 8 / 24 || flip(lt, 24))) {
      const e = evs[2],
        [x, y] = P(e.x, e.y),
        r = s * 1.9,
        right = x < M.cx,
        fs = Math.max(6, Math.min(s * 1.3, M.w / 16)),
        l3 = `HQ ${Math.hypot(e.x, e.y).toFixed(1)} km  BRG ${brg(e.x, e.y)}°`,
        bw =
          Math.max(
            MW('震源確定', FM(fs * 1.25, 900)),
            MW('EPICENTRE LOCKED', FC(fs, 700)),
            MW(l3, FC(fs * 0.72, 700))
          ) +
          fs * 1.1,
        bx = right ? Math.min(x + r * 1.8, M.x + M.w - bw - s * 0.3) : Math.max(x - r * 1.8, M.x + bw + s * 0.3),
        by = clamp(y - fs * 6.5, M.y + s * 0.5, M.y + M.h - fs * 6);
      mbox(
        [
          ['震源確定', 1.25],
          ['EPICENTRE LOCKED', 1],
          [l3, 0.72],
        ],
        bx,
        by,
        fs,
        'r',
        right ? 'left' : 'right'
      );
    }
  }

  /* ---------- the ribbon's readouts, live ---------- */
  function readDyn(g, lt, qt) {
    const { s } = g,
      R = cells(g).r.map(r => {
        const th = Math.min(r.h * 0.3, s * 2.3);
        return { x: r.x + s * 0.5, y: r.y + th, w: r.w - s * 1, h: r.h - th };
      }),
      c = cur(qt),
      e = c >= 0 ? evs[c] : null,
      nc = e ? nClosed(e, qt) : 0,
      ok = nc >= 3,
      f = e ? errF(e, qt, nc) : 1,
      sol = e && qt >= e.tSol,
      hot = e && !sol && flip(lt, 4),
      vx = r => r.x + r.w,
      // a value fitted to its cell; two lines when given two
      put = (r, v, col, big = 0.42) => {
        const ls = Array.isArray(v) ? v : [v],
          n = ls.length,
          fz = Math.min(...ls.map(l => Math.min((r.h * big * 1.6) / (n + 0.3), fit(l, FT, r.w * 0.96, 99))));
        ls.forEach((l, i) =>
          T(
            l,
            vx(r),
            r.y + r.h * ((i + 0.5) / n) * (n > 1 ? 0.92 : 1) + (n > 1 ? r.h * 0.06 : 0),
            FT(fz),
            col,
            'right',
            'middle'
          )
        );
      };
    // EVENT
    put(R[0], e ? [`EV-${pad(c + 1)}`, sol ? 'SOLVED' : 'LOCATING'] : 'NO EVENT', A(e && !sol ? 'b' : 'w'));
    // ORIGIN TIME: seven segments, hundredths beside
    const r1 = R[1],
      [hm, cs] = ok ? clock(e.o + (sol ? 0 : (hash(nc * 3.1 + c) - 0.5) * 3 * f)) : ['--:--:--', '--'],
      cw = MW('.00', FT(r1.h * 0.3)),
      sw0 = [...hm].reduce((a, ch) => a + (ch === ':' ? 0.3 : 0.52) + 0.14, -0.14), // seven()'s width per unit height
      sh = Math.min(r1.h * 0.62, (r1.w - cw - s * 0.6) / sw0);
    seven(
      hm,
      vx(r1) - cw - s * 0.3,
      r1.y + (r1.h - sh) / 2,
      sh,
      A(ok ? (sol ? 'w' : 'b') : 'a'),
      A('a', 0.08),
      'right'
    );
    T(
      '.' + cs,
      vx(r1),
      r1.y + (r1.h + sh) / 2,
      FT(Math.min(r1.h * 0.3, sh * 0.55)),
      A(ok ? 'w' : 'a', ok ? 1 : 0.5),
      'right',
      'bottom'
    );
    // MAGNITUDE: the giant number
    const r2 = R[2],
      mv = ok ? (e.M + (hash(nc * 1.7 + c) - 0.5) * 0.9 * f).toFixed(1) : '-.-',
      mf = Math.min(
        r2.h * 0.95,
        fit('0.0', z => FB(z, 900), r2.w * 0.66, 999, 0.86)
      ),
      mcol = A(!ok ? 'a' : c === 2 && sol ? 'r' : sol ? 'w' : 'b', ok ? 1 : 0.5);
    T(mv, vx(r2), r2.y + r2.h * 0.56, FB(mf, 900), mcol, 'right', 'middle', 0.86);
    T(
      'M',
      vx(r2) - MW(mv, FB(mf, 900)) * 0.86 - s * 0.4,
      r2.y + r2.h * 0.56 + mf * 0.28,
      FB(mf * 0.45, 900),
      mcol,
      'right',
      'alphabetic'
    );
    // DEPTH, EPICENTRE, PICKS, SOURCE
    const ex = e ? e.x + e.ex * f : 0,
      ey = e ? e.y + e.ey * f : 0;
    put(
      R[3],
      ok ? `${Math.max(0.1, e.z + (hash(nc * 2.9 + c) - 0.5) * 6 * f).toFixed(1)} km` : '--.- km',
      A(ok ? 'w' : 'a', ok ? 1 : 0.5)
    );
    put(
      R[4],
      ok ? [`BRG ${brg(ex, ey)}°`, `${Math.hypot(ex, ey).toFixed(1)} km`] : ['BRG ---°', '--.- km'],
      A(ok ? (hot ? 'b' : 'w') : 'a', ok ? 1 : 0.5)
    );
    const np = e ? e.st.filter(q => qt >= q.pP).length : 0,
      ns = e ? e.st.filter(q => qt >= q.pS).length : 0;
    put(R[5], [`P ${pad(np)}/${pad(nS)}`, `S ${pad(ns)}/${pad(nS)}`], A(e ? 'w' : 'a', e ? 1 : 0.5));
    const solved = evs.filter(q => qt >= q.tSol);
    let src = ['NONE'],
      scol = A('a', 0.5);
    if (solved.length >= 2) {
      const a = solved[solved.length - 2],
        b = solved[solved.length - 1],
        v = Math.hypot(b.x - a.x, b.y - a.y) / (b.o - a.o || 1);
      src =
        qt >= tLock
          ? ['CLOSING ON HQ', `${v.toFixed(2)} km/s`]
          : [`MOVING ${brg(b.x - a.x, b.y - a.y)}°`, `${v.toFixed(2)} km/s`];
      scol = A('r');
    } else if (solved.length) {
      src = ['SINGLE EVENT'];
      scol = A('w');
    }
    if (!(qt >= tLock && !flip(lt, 4))) put(R[6], src, scol);
  }

  /* ---------- the ladder: the event sequence, which is the status ---------- */
  function ladder(g, lt, qt) {
    const { s, Lp } = g,
      R = rungs(g),
      sx = Lp.x + s * 1.1;
    let at = 0;
    steps.forEach((st, i) => qt >= st[2] && (at = i));
    steps.forEach(([jp, en, t0, k, ev], i) => {
      const r = R[i],
        done = i < at,
        now = i === at,
        last = i === steps.length - 1,
        my = r.y + r.h / 2,
        nr = Math.max(2.5, Math.min(r.h * 0.22, s * 0.7));
      // the node on the spine
      X.beginPath();
      X.arc(sx, my, nr, 0, TAU);
      X.fillStyle = done || now ? A(now ? k : 'a', done ? 0.7 : 1) : '#000';
      X.fill();
      X.strokeStyle = A('a', 0.6);
      X.lineWidth = 1;
      X.stroke();
      // the rung: solid while it is the current step (flashing as it comes in), ticked once passed
      let solid = now,
        show = true;
      if (now && en === 'DETECTED') solid = qt - t0 >= 0.6 || flip(lt, 12);
      if (now && en === 'SOURCE MOVING') solid = flip(lt, 2);
      if (now && last) show = lt - tLock > 8 / 24 || flip(lt, 24);
      if (!show) return;
      const col = now ? A(k) : done ? A('a', 0.75) : A('a', 0.28);
      if (solid) FR(r.x, r.y, r.w, r.h, col);
      else SR(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, col, now ? Math.max(1.5, s * 0.2) : 1);
      const tc = solid ? '#000' : col,
        two = r.h > s * 3.2,
        tk = done ? Math.min(r.h, s * 2.2) : 0; // room for the tick
      if (two) {
        const e2 = ev ? `EV-${pad(ev)} ${en}` : en,
          jf = Math.min(
            r.h * (last ? 0.34 : 0.4),
            fit(jp, z => FM(z), r.w * 0.62, 999)
          ),
          ef = Math.min(
            r.h * 0.26,
            fit(e2, z => FB(z, 900), r.w * 0.86, 99, 0.9)
          );
        TI(jp, r.x + s * 0.5, r.y + r.h * 0.34, FM(jf), tc, 'left', 'middle', 1, now ? jf * 0.02 : 0);
        TI(e2, r.x + s * 0.5, r.y + r.h * 0.74, FB(ef, 900), tc, 'left', 'middle', 0.9);
      } else {
        // the event's number on a tab, the Japanese, the English to the right
        let x0 = r.x + s * 0.35;
        if (ev) {
          const tw = r.h * 1.05,
            th = r.h * 0.64;
          if (solid) FR(x0, my - th / 2, tw, th, '#000');
          else FR(x0, my - th / 2, tw, th, col);
          TI(pad(ev), x0 + tw / 2, my + th * 0.04, FB(th * 0.72, 900), solid ? col : '#000', 'center', 'middle', 0.9);
          x0 += tw + s * 0.4;
        }
        const jf = Math.min(
          r.h * 0.46,
          fit(jp, z => FM(z), r.w * 0.3, 999)
        );
        TI(jp, x0, my, FM(jf), tc, 'left', 'middle', 1, now ? jf * 0.02 : 0);
        const ex = x0 + MW(jp, FM(jf)) + s * 0.5,
          er = r.x + r.w - tk - s * 0.4,
          ef = Math.min(
            r.h * 0.42,
            fit(en, z => FB(z, 900), Math.max(4, er - ex), 99, 0.9)
          );
        TI(en, er, my, FB(ef, 900), tc, 'right', 'middle', 0.9);
      }
      // the step's tick once passed, and its time beside the current one
      if (done) {
        const cz = Math.min(r.h * 0.5, s * 1.2);
        X.strokeStyle = A('g', 0.85);
        X.lineWidth = Math.max(1.5, cz * 0.16);
        X.beginPath();
        X.moveTo(r.x + r.w - cz * 1.6, my);
        X.lineTo(r.x + r.w - cz * 1.15, my + cz * 0.4);
        X.lineTo(r.x + r.w - cz * 0.4, my - cz * 0.45);
        X.stroke();
      }
    });
  }

  // each event's first pick: a callout over the record for a second
  function callout(g, lt, qt) {
    const c = cur(qt);
    if (!(c >= 0 && qt - evs[c].p1 < 1.1 && (qt - evs[c].p1 > 6 / 24 || flip(lt, 24)))) return;
    const { s } = g,
      t = tg(g),
      fs = Math.max(6, Math.min(s * 1.6, (t.x1 - t.x0) / 14));
    mbox(
      [
        ['震動検知', 1.25],
        [`EVENT ${pad(c + 1)}  //  ${c === 2 ? 'NEAR FIELD' : c ? 'REGIONAL' : 'DISTANT'}`, 1],
      ],
      t.x1 - s * 1,
      t.y0 + s * 0.8,
      fs,
      c === 2 ? 'r' : 'b',
      'right'
    );
  }

  // the row tabs flash as their station picks
  function rowFlash(g, lt, qt) {
    const c = cur(qt);
    if (c < 0 || !flip(lt, 24)) return;
    const { s, Rp } = g,
      t = tg(g);
    evs[c].st.forEach((q, i) => {
      const a = qt - q.pP,
        b = qt - q.pS;
      if (!((a >= 0 && a < 6 / 24) || (b >= 0 && b < 6 / 24))) return;
      const cy = t.y0 + (i + 0.5) * t.rh,
        nb = Math.min(t.rh * 0.6, s * 2.1),
        bx = Rp.x + s * 0.5,
        bw = nb * 1.4;
      FR(bx, cy - nb / 2, bw, nb, A('w'));
      T(pad(i + 1), bx + bw / 2, cy + nb * 0.05, FB(nb * 0.72, 900), '#000', 'center', 'middle', 0.9);
    });
  }

  return flickered({
    dur: DUR,
    draw(lt) {
      const g = geo(),
        step = Math.floor(lt * RHZ),
        qt = step / RHZ,
        c = cur(qt);
      FR(0, 0, W, H, '#000');
      layer('base', { x: 0, y: 0, w: W, h: H }, () => drawStatic(g));
      drawRecord(g, step);
      once('in', true, () => sfx('stat'));
      once('ch' + Math.floor(lt / 1.6), lt > 0.4, () => chatS('chatter'));
      evs.forEach((e, k) => {
        once('e' + k, qt >= e.p1, () => sfx('field'));
        once('s' + k, qt >= e.tSol, () => sfx('relay'));
        e.st.forEach((q, i) => once(`p${k}.${i}`, qt >= q.pS, () => chatS('blip', 1600 + i * 120)));
      });
      once('lock', qt >= tLock, () => sfx('lock'));
      rowFlash(g, lt, qt);
      // the map card over the record's older end
      layer('map', g.Mp, () => mapStatic(g));
      mapDyn(g, lt, qt);
      readDyn(g, lt, qt);
      ladder(g, lt, qt);
      callout(g, lt, qt);
      // the footer: the picker's numbers
      const { s, m } = g;
      T(
        `MAGI SEISMIC NET // AUTO-PICK STA/LTA 3.0 // VP ${VP} VS ${VS} km/s // EVENTS ${pad(Math.max(0, c + 1))}/03 // FRAME ${pad(step, 4)}`,
        m,
        g.bot + s * 0.85,
        FT(
          Math.min(
            s * 0.95,
            fit(
              'MAGI SEISMIC NET // AUTO-PICK STA/LTA 3.0 // VP 5.9 VS 3.4 km/s // EVENTS 00/03 // FRAME 0000',
              FT,
              W - m * 2,
              99
            )
          )
        ),
        A('a', 0.75),
        'left',
        'bottom'
      );
    },
  });
});
