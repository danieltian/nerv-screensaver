import { X } from '../core/canvas.js';
import { chance, clamp, flip, hash, mkOnce, pad, ri, rr, strobe } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, MW, T, TI, fit } from '../core/type.js';
import { FR, SR, flickered, hexP, lbox } from '../core/draw.js';
import { big, cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24,
  snap = t => Math.round(t * 24) * AF,
  FX = s => FC(s, 700); // a label (the narrow face; its Japanese falls back to Gothic)

const RE = 6371, // km
  ALT = 800, // the satellites' altitude, km
  D2R = Math.PI / 180,
  wrap = a => ((((a + 180) % 360) + 360) % 360) - 180,
  slant = el => Math.sqrt((RE + ALT) ** 2 - (RE * Math.cos(el * D2R)) ** 2) - RE * Math.sin(el * D2R);
// a square spiral of search points around the predicted position (the original's; it drives the dish's search)
const SPIRAL = (() => {
  const o = [[0, 0]];
  let x = 0,
    y = 0,
    d = 0,
    n = 1;
  const dirs = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ];
  while (o.length < 40) {
    for (let r = 0; r < 2; r++) {
      for (let i = 0; i < n; i++) {
        x += dirs[d][0];
        y += dirs[d][1];
        o.push([x, y]);
      }
      d = (d + 1) % 4;
    }
    n++;
  }
  return o;
})();

/* Satellite uplink, NERV version: the hexagon node network (16558 NETWORK STATUS ANALYSIS, 20027): the uplink drawn
   as a network, not a sky plot.
   - a flat honeycomb of thin green links fills the field, every junction a small orange node with its number; the
     ground station is a big hexagon at its foot, the two relay satellites big hexagons near its top, each with a
     boxed label (name, elevation, red once it sinks under 10°);
   - the route from the ground station to the satellite being acquired: dashed yellow while the dish slews, the
     corner brackets closing on the node in steps once it is on target, then lit green hop by hop as the lock chain
     comes in; the field inverts (flat orange, the links black) on two-cel flips when the lock completes;
   - beside it the dish's AZ and EL as two big readouts (yellow while slewing), the lock chain as four boxed rows
     (CARRIER, BIT SYNC, FRAME SYNC, UPLINK) filling green, and the status box.
   At the handover a 衛星切替 plate cuts in, the first route goes dark and the dish slews to the second satellite;
   in the reacquire variant (?v=reacq|clean) it is not where its ephemeris put it: 信号喪失, the bracket turns red
   and walks the nodes round the predicted one (the original's search spiral, step for step) until the carrier
   turns up, then 再捕捉. It ends inverted green under 回線確立 / LINK ESTABLISHED.
   Same random draws, timeline, dish simulation and sounds as the original (satlink.js). */
EVN('satlink', { tv: 1.1, eoe: 1.0, rb: 1.3 }, 'plan', () => {
  // ---- the original's setup, draw for draw ----
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    reacq = pin === 'reacq' || (pin !== 'clean' && chance(0.35)),
    sd = rr(0, 99),
    clk0 = ri(3, 40) * 60 + ri(0, 59),
    stn = ri(2, 9),
    nA = `NV-${pad(ri(1, 19))}`,
    nB = `NV-${pad(ri(20, 39))}`,
    tHO = snap(rr(5.8, 6.4)),
    eA = rr(50, 76),
    dA = (chance(0.5) ? 1 : -1) * rr(130, 180),
    azRA = rr(0, 360),
    vA = rr(0.045, 0.058),
    uHA = 1 - Math.asin(11 / eA) / Math.PI,
    eB = rr(45, 70),
    dB = (chance(0.5) ? 1 : -1) * rr(120, 170),
    vB = rr(0.045, 0.058),
    uHB = Math.asin(14 / eB) / Math.PI,
    azRB = azRA + dA + (chance(0.5) ? 1 : -1) * rr(35, 70) - uHB * dB,
    NS = ri(9, 13), // reacq: the spiral step where the carrier turns up
    SSTEP = 0.8,
    off = reacq ? [SPIRAL[NS][0] * SSTEP, SPIRAL[NS][1] * SSTEP] : [0, 0];
  const pass = (azR, d, em, u) => ({ az: azR + d * u, el: em * Math.sin(Math.PI * u) }),
    uA = t => uHA + (t - tHO) * vA,
    uB = t => uHB + (t - tHO) * vB,
    satA = t => pass(azRA, dA, eA, uA(t)),
    satB = t => pass(azRB, dB, eB, uB(t)),
    satBx = t => {
      const p = satB(t);
      return { az: p.az + off[0], el: p.el + off[1] };
    };
  // the dish, simulated on twos
  const SR12 = 12,
    MAXT = 24,
    DA = [],
    DE = [],
    GA = [],
    GE = [];
  let tA = null,
    tB = null,
    tF = null;
  {
    const a0 = satA(0);
    let az = a0.az + (chance(0.5) ? 1 : -1) * rr(70, 120),
      el = 88;
    for (let k = 0; k <= MAXT * SR12; k++) {
      const t = k / SR12;
      let g;
      if (t < tHO) g = satA(t);
      else if (reacq && tB !== null && tF === null) {
        const s = Math.min(NS, Math.floor((k - Math.round(tB * SR12)) / 2)),
          p = satB(t);
        g = { az: p.az + SPIRAL[s][0] * SSTEP, el: p.el + SPIRAL[s][1] * SSTEP };
      } else g = tF !== null ? satBx(t) : satB(t);
      DA.push(az);
      DE.push(el);
      GA.push(g.az);
      GE.push(g.el);
      const da = wrap(g.az - az),
        de = g.el - el,
        err = Math.hypot(da, de);
      if (tA === null && t < tHO && err < 0.4) tA = snap(t);
      if (tB === null && t >= tHO && err < 0.4) tB = snap(t);
      if (reacq && tB !== null && tF === null && k >= Math.round(tB * SR12) + NS * 2 + 1 && err < 0.4) tF = snap(t);
      az += clamp(da, -6, 6);
      el += clamp(de, -3.5, 3.5);
    }
    tA = tA ?? 2;
    tB = tB ?? tHO + 1.5;
    tF = reacq ? (tF ?? tB + 2) : tB;
  }
  const LK = 4 * AF,
    tLA = tA + 4 * LK + 2 * AF,
    tLB = tF + 4 * LK + 2 * AF,
    dur = tLB + 2.3,
    dish = t => {
      const k = clamp(Math.floor(t * SR12 + 1e-6), 0, DA.length - 1);
      return { az: DA[k], el: DE[k], gaz: GA[k], gel: GE[k] };
    },
    lamp = (i, t) => (t >= tA + (i + 1) * LK && t < tHO) || t >= tF + (i + 1) * LK,
    linked = t => (t >= tLA - 2 * AF && t < tHO) || t >= tLB - 2 * AF,
    target = t => (t < tHO ? satA(t) : tF !== null && t >= tF ? satBx(t) : satB(t)),
    searching = t => reacq && t >= tB && t < tF;
  // the link budget's constants (drawn here as in the original, so both versions run the same; the margin decides
  // when the target's label warns)
  const EIRP = rr(66, 70),
    GT = rr(11, 14),
    REQ = rr(112, 114),
    margin = el => {
      const e = Math.max(1, el),
        fs = 92.45 + 20 * Math.log10(30) + 20 * Math.log10(slant(e)),
        at = Math.min(9.5, 1.3 / Math.sin(e * D2R));
      return EIRP - fs - at + GT + 228.6 - REQ;
    };
  const PH = [
    [tA, 'ACQUIRING', '捕捉中', 'a'],
    [tLA, 'SYNCHRONIZING', '同期中', 'b'],
    [tHO, `TRACKING ${nA}`, '追尾中', 'a'],
    [tB, 'HANDOVER', '衛星切替', 'b'],
    ...(reacq
      ? [
          [tF, 'SIGNAL LOST', '信号喪失', 'r'],
          [tLB, 'REACQUIRED', '再捕捉', 'b'],
        ]
      : [[tLB, 'SYNCHRONIZING', '同期中', 'b']]),
    [1e9, 'LINK ESTABLISHED', '回線確立', 'g'],
  ];

  // ---- the network: a flat honeycomb in the field [x, y, w, h], built once a layout ----
  let net = null;
  function build(x, y, w, h, key) {
    if (net && net.key === key) return net;
    const r = Math.min(w, h) / 6.6,
      dx = r * 1.5,
      dy = r * Math.sqrt(3),
      V = [],
      vid = new Map(),
      E = new Set(),
      adj = [];
    const node = (px, py) => {
      const k = Math.round(px) + ',' + Math.round(py);
      if (!vid.has(k)) {
        if (px < x - 1 || px > x + w + 1 || py < y - 1 || py > y + h + 1) return -1;
        vid.set(k, V.length);
        V.push([px, py]);
        adj.push([]);
      }
      return vid.get(k);
    };
    const nc = Math.ceil(w / dx) + 2,
      nr = Math.ceil(h / dy) + 2,
      ox = x + (w - (nc - 2) * dx) / 2,
      oy = y + (h - (nr - 2) * dy) / 2;
    for (let c = -1; c < nc; c++)
      for (let rw = -1; rw < nr; rw++) {
        const cx = ox + c * dx,
          cy = oy + rw * dy + (c & 1 ? dy / 2 : 0),
          ids = [];
        for (let k = 0; k < 6; k++)
          ids.push(node(cx + r * Math.cos((k * Math.PI) / 3), cy + r * Math.sin((k * Math.PI) / 3)));
        for (let k = 0; k < 6; k++) {
          const a = ids[k],
            b = ids[(k + 1) % 6];
          if (a < 0 || b < 0) continue;
          const ek = a < b ? a + ',' + b : b + ',' + a;
          if (E.has(ek)) continue;
          E.add(ek);
          adj[a].push(b);
          adj[b].push(a);
        }
      }
    // drop junctions left without links at the field's edge
    const near = (px, py, skip = []) => {
      let best = -1,
        bd = 1e9;
      V.forEach(([vx, vy], i) => {
        if (adj[i].length < 2 || skip.includes(i)) return;
        const d = Math.hypot(vx - px, vy - py);
        if (d < bd) {
          bd = d;
          best = i;
        }
      });
      return best;
    };
    const j = (hash(sd * 1.7) - 0.5) * 0.12,
      gnd = near(x + w * 0.5, y + h * 0.94),
      sA = near(x + w * (0.2 + j), y + h * 0.1),
      sB = near(x + w * (0.8 - j), y + h * 0.1, [sA]);
    // breadth-first order from a node, with the parents for a route back
    const bfs = s => {
      const o = [s],
        par = new Map([[s, -1]]);
      for (let i = 0; i < o.length; i++)
        for (const n of adj[o[i]])
          if (!par.has(n)) {
            par.set(n, o[i]);
            o.push(n);
          }
      return { o, par };
    };
    const fromG = bfs(gnd),
      route = to => {
        const p = [];
        for (let n = to; n >= 0; n = fromG.par.get(n)) p.push(n);
        return p.reverse();
      },
      // the reacquire search: the predicted node's neighbours ring by ring, as the dish walks its spiral
      walk = bfs(sB)
        .o.filter(n => n !== gnd && n !== sA)
        .slice(0, NS + 1),
      sBx = reacq ? walk[Math.min(NS, walk.length - 1)] : sB;
    net = {
      key,
      r,
      V,
      E: [...E].map(s => s.split(',').map(Number)),
      no: V.map((_, i) => pad(Math.floor(hash(i * 7.3 + sd) * 9000) + 100, 4)),
      gnd,
      sA,
      sB,
      sBx,
      walk,
      rA: route(sA),
      rB: route(sBx),
      rBp: route(sB),
    };
    return net;
  }

  // ---- layout ----
  function geo(w, h, port) {
    if (!port)
      return {
        port,
        net: [40, 128, w - 470, h - 168],
        rx: w - 390,
        rw: 340,
        az: 66,
        el: 198,
        lock: 346,
        st: h - 160,
      };
    const nh = Math.min(1100, h - 830);
    return {
      port,
      net: [30, 150, w - 60, nh],
      rx: 50,
      rw: w - 100,
      az: 190 + nh,
      el: 190 + nh,
      lock: 340 + nh,
      st: 600 + nh,
    };
  }

  // the network, in one ink (inverted: black on a flat field)
  function drawNet(n, inv) {
    const ink = (k, a = 1) => (inv ? '#000' : A(k, a));
    pen(ink('g', 0.55), inv ? 2 : 1.5);
    X.beginPath();
    for (const [a, b] of n.E) {
      X.moveTo(n.V[a][0], n.V[a][1]);
      X.lineTo(n.V[b][0], n.V[b][1]);
    }
    X.stroke();
    const er = n.r * 0.13;
    pen(ink('a', 0.85), 1.5);
    X.beginPath();
    n.V.forEach(([x, y]) => {
      X.moveTo(x + er, y);
      X.ellipse(x, y, er, er * 0.55, 0, 0, Math.PI * 2);
    });
    X.stroke();
    const f = FC(Math.max(11, n.r * 0.17), 700);
    n.V.forEach(([x, y], i) => {
      if (i === n.gnd || i === n.sA || i === n.sB || i === n.sBx) return;
      T(n.no[i], x, y - er * 0.9, f, ink('a', 0.8), 'center', 'bottom');
    });
  }
  // a route: its first m links, in colour c, w thick (dashed if dash)
  function drawRoute(n, rt, m, c, lw, dash) {
    if (m <= 0) return;
    pen(c, lw, dash);
    X.beginPath();
    X.moveTo(n.V[rt[0]][0], n.V[rt[0]][1]);
    for (let i = 1; i <= Math.min(m, rt.length - 1); i++) X.lineTo(n.V[rt[i]][0], n.V[rt[i]][1]);
    X.stroke();
    X.setLineDash([]);
  }
  // a big hexagon node with its boxed label, below it or (side) to its right
  function bigNode(n, i, k, solid, lab, sub, subK, inv, side = false) {
    const [x, y] = n.V[i],
      R = n.r * 0.3,
      c = inv ? '#000' : A(k);
    hexP(x, y, R + 6);
    X.fillStyle = inv ? A(k) : '#000';
    X.fill();
    hexP(x, y, R);
    if (solid) {
      X.fillStyle = c;
      X.fill();
    } else {
      pen(c, 3);
      X.stroke();
    }
    const fs = Math.max(16, n.r * 0.2),
      lx = side ? x + R + 18 : x,
      ly = side ? y - fs * 0.72 : y + R + 12,
      al = side ? 'left' : 'center';
    lbox(lab, lx, ly, fs, inv ? '#000' : k, false, al, inv ? null : '#000');
    if (sub) T(sub, lx, ly + fs * 1.45 + fs * 0.95, FX(fs * 0.85), inv ? '#000' : A(subK), al);
  }
  // corner brackets round a node, s from the centre
  function brackets(x, y, s, c) {
    pen(c, 3);
    X.beginPath();
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      X.moveTo(x + sx * s, y + sy * (s - 12));
      X.lineTo(x + sx * s, y + sy * s);
      X.lineTo(x + sx * (s - 12), y + sy * s);
    }
    X.stroke();
  }
  // a giant bilingual plate over the network
  function plate(g, jp, en, k) {
    const [x, y, w, h] = g.net,
      pw = Math.min(w * 0.8, 760),
      ph = Math.min(h * 0.5, 300),
      px = x + (w - pw) / 2,
      py = y + (h - ph) / 2;
    FR(px, py, pw, ph, '#000');
    SR(px + 2, py + 2, pw - 4, ph - 4, A(k), 4);
    SR(px + 14, py + 14, pw - 28, ph - 28, A(k), 2);
    const js = Math.min(
        ph * 0.42,
        fit(jp, z => FM(z), pw * 0.8, 999)
      ),
      es = Math.min(ph * 0.13, fit(en, z => FB(z, 900), pw * 0.8, 999, 0.8) * 0.72);
    TI(jp, px + pw / 2, py + ph * 0.42, FM(js, 900), A(k), 'center', 'middle');
    big(en, px + pw / 2, py + ph * 0.8, es, A(k), 'center', 0.8);
  }

  return flickered({
    dur,
    draw(lt) {
      const k12 = Math.floor(lt * SR12 + 1e-6),
        d = dish(lt),
        slew = Math.hypot(wrap(d.gaz - d.az), d.gel - d.el) > 1;
      once('in', true, () => (sfx('stat'), sfx('hydraulic')));
      if (slew) once('sv' + Math.floor(k12 / 5), true, () => chatS('servo'));
      for (let i = 0; i < 4; i++) {
        once('la' + i, lt >= tA + (i + 1) * LK && lt < tHO, () => chatS(i === 3 ? 'relay' : 'stepper'));
        once('lb' + i, lt >= tF + (i + 1) * LK, () => chatS(i === 3 ? 'relay' : 'stepper'));
      }
      once('lockA', lt >= tLA, () => sfx('lock'));
      once('ho', lt >= tHO, () => (sfx('relay'), sfx('hydraulic')));
      if (reacq) {
        once('lost', lt >= tB, () => sfx('ng'));
        if (searching(lt)) once('s' + Math.floor(k12 / 2), true, () => chatS('tick', true));
        once('found', lt >= tF, () => sfx('lock'));
      }
      once('fin', lt >= tLB, () => sfx('ok'));

      const { w, h, port } = stage(),
        g = geo(w, h, port),
        [nx, ny, nw, nh] = g.net,
        n = build(nx, ny, nw, nh, `${nx}|${ny}|${nw}|${nh}`),
        ua = lt - tLA,
        ub = lt - tLB,
        inv = (ua >= 0 && ua < 1 && flip(ua, 5)) || (ub >= 0 && (ub > 0.8 || flip(ub, 5))),
        fk = lt >= tLB - 2 * AF ? 'g' : 'a',
        second = lt >= tHO,
        srch = searching(lt),
        found = !reacq || lt >= tF,
        ta = second ? tF : tA,
        lk = linked(lt),
        lit = [0, 1, 2, 3].filter(i => lamp(i, lt)).length;
      // the field: inverted on the lock's flips and at the end
      if (inv) FR(nx - 12, ny - 12, nw + 24, nh + 24, A(fk));
      drawNet(n, inv);
      // the routes: the first one while it is in use; the second (predicted, then found)
      const rt = !second ? n.rA : found ? n.rB : n.rBp,
        ink = k => (inv ? '#000' : A(k));
      if (lt < ta || srch) {
        if (flip(lt, 6) || !slew) drawRoute(n, rt, 99, srch ? ink('r') : ink('b'), 3, [10, 8]);
      } else {
        drawRoute(n, rt, 99, ink('w'), 2);
        const m = lk ? rt.length : Math.ceil(((rt.length - 1) * lit) / 4);
        drawRoute(n, rt, m, ink('g'), 9);
      }
      // the search: every node walked so far marked, the current one boxed
      if (srch) {
        const s = Math.min(NS, n.walk.length - 1, Math.floor((k12 - Math.round(tB * SR12)) / 2));
        for (let i = 0; i <= Math.max(0, s); i++) {
          const [x, y] = n.V[n.walk[i]];
          FR(x - 7, y - 7, 14, 14, A('r'));
        }
        const [x, y] = n.V[n.walk[Math.max(0, s)]];
        if (flip(lt, 6)) brackets(x, y, 30, A('r'));
      }
      // the nodes: the ground station and the satellites
      const pA = satA(lt),
        pB = found ? target(lt) : satB(lt),
        elS = (p, b) => (p.el < 0 ? (b ? 'NOT RISEN' : 'SET') : `EL ${p.el.toFixed(1)}°`),
        elK = p => (p.el < 10 ? 'r' : 'a');
      bigNode(n, n.gnd, 'a', true, `GROUND STN 0${stn}`, 'NERV 地上局', 'a', inv, true);
      bigNode(n, n.sA, second || pA.el < 0 ? 'a' : lk ? 'g' : 'w', !second && lk, nA, elS(pA), elK(pA), inv);
      const bk = srch ? 'r' : second && lk ? 'g' : 'c';
      if (reacq && second && lt >= tB && !found) bigNode(n, n.sB, 'r', false, nB, 'NO CARRIER', 'r', inv);
      else bigNode(n, found ? n.sBx : n.sB, bk, second && lk, nB, elS(pB, true), elK(pB), inv);
      // the bracket on the target node: wide while slewing, closing in steps once it is on target
      if (!srch) {
        const tn = rt[rt.length - 1],
          [x, y] = n.V[tn],
          st = slew || lt < ta ? 0 : Math.min(3, Math.floor((lt - ta) / (2 * AF)) + 1),
          bo = [64, 52, 44, 38][st] * (n.r / 110);
        if (st > 0 || flip(lt, 6)) brackets(x, y, Math.max(26, bo), inv ? '#000' : A(slew ? 'b' : lk ? 'g' : 'w'));
      }
      // the title and the readouts
      cap('SATELLITE UPLINK', `衛星通信   GROUND STN 0${stn} // KA 30 GHz`, 50, 38, 28);
      const rx = g.rx,
        dk = slew ? 'b' : srch ? 'r' : 'w',
        az = (((d.az % 360) + 360) % 360).toFixed(2),
        el = d.el.toFixed(2);
      const hw = port ? g.rw / 2 - 10 : g.rw,
        ry = port ? [g.az, g.az] : [g.az, g.el],
        rxs = port ? [rx, rx + hw + 20] : [rx, rx],
        nf = FB((port ? 80 : 70) / 0.72, 900);
      [
        ['AZIMUTH  方位角', az],
        ['ELEVATION  仰角', el],
      ].forEach(([lab, v], i) => {
        T(lab, rxs[i], ry[i], FX(port ? 22 : 19), A('a'));
        T(v + '°', rxs[i] + hw, ry[i] + (port ? 100 : 86), nf, A(dk), 'right', 'alphabetic', 0.62);
      });
      // the lock chain: four boxed rows (a 2 × 2 block in portrait)
      LAMPS.forEach(([en, jp], i) => {
        const bw = port ? g.rw / 2 - 10 : g.rw,
          bh = port ? 92 : 76,
          x = rx + (port ? (i % 2) * (bw + 20) : 0),
          y = g.lock + (port ? Math.floor(i / 2) * (bh + 18) : i * (bh + 12)),
          on = lamp(i, lt),
          miss = i === 0 && srch,
          kk = miss ? 'r' : on ? 'g' : 'a';
        if (on || (miss && flip(lt, 3))) FR(x, y, bw, bh, A(kk));
        else SR(x + 1, y + 1, bw - 2, bh - 2, A(kk, miss ? 1 : 0.8), 2);
        const c = on || (miss && flip(lt, 3)) ? '#000' : A(kk);
        T(`${en}  ${jp}`, x + 12, y + bh * 0.3, FX(port ? 20 : 16), c, 'left', 'middle');
        TI(
          miss ? 'NO CARRIER' : on ? 'LOCKED' : 'STANDBY',
          x + 12,
          y + bh * 0.7,
          FB((port ? 30 : 22) / 0.72, 900),
          on || miss ? c : A('a', 0.55),
          'left',
          'middle',
          0.7
        );
      });
      // the status: the phase, swapping solid / outline on alerts and the verdict
      const pi = PH.findIndex(p => lt < p[0]),
        [, en, jp, k] = PH[pi],
        tBeg = pi ? PH[pi - 1][0] : 0,
        fin = pi === PH.length - 1,
        alert = k === 'r' && !fin,
        sv = alert ? flip(lt - tBeg, 5) : fin ? lt - tBeg > 1.2 || flip(lt - tBeg, 5) : false;
      T(`STATUS  状況   ${pad(pi + 1)}/${pad(PH.length)}`, rx, g.st - 12, FX(port ? 20 : 17), A('a'));
      if (!(pi > 0 && lt - tBeg < 2 * AF)) {
        const bh = port ? 116 : 96,
          c = sv ? '#000' : A(k),
          js = Math.min(
            bh * 0.4,
            fit(jp, z => FM(z, 900), g.rw - 32, 999)
          ),
          es = Math.min(bh * 0.2, fit(en, z => FB(z, 900), g.rw - 32, 999, 0.7) * 0.72);
        FR(rx, g.st, g.rw, bh, sv ? A(k) : '#000');
        SR(rx + 1.5, g.st + 1.5, g.rw - 3, bh - 3, A(k), 3);
        TI(jp, rx + 16, g.st + bh * 0.36, FM(js, 900), c, 'left', 'middle');
        big(en, rx + 16, g.st + bh * 0.84, es, c, 'left', 0.7);
      }
      // the target's link margin, warning as it runs out
      const mg = margin(target(lt).el);
      if (lk && mg < 3 && flip(lt, 3))
        lbox(mg < 0 ? 'MARGIN NEGATIVE' : 'MARGIN LOW', nx + nw, ny + nh - 40, 20, mg < 0 ? 'r' : 'b', true, 'right');
      // the plates, on the original's strobes
      if (strobe(lt - tHO, 5, [1, 1, 1, 1, 5], false)) plate(g, '衛星切替', `HANDOVER ${nA} > ${nB}`, 'b');
      if (reacq && strobe(lt - tB, 5, [1, 1, 1, 1, 4], false)) plate(g, '信号喪失', 'SIGNAL LOST', 'r');
      if (reacq && strobe(lt - tF, 5, [1, 1, 3], false)) plate(g, '再捕捉', 'REACQUIRED', 'b');
      if (ub > 0.4) plate(g, '回線確立', 'LINK ESTABLISHED', 'g');
      X.restore();
    },
  });
});
const LAMPS = [
  ['CARRIER', '搬送波'],
  ['BIT SYNC', 'ビット同期'],
  ['FRAME SYNC', '枠同期'],
  ['UPLINK', '送信'],
];
