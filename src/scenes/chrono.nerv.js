import { X } from '../core/canvas.js';
import { chance, clamp, flip, mkOnce, n1, pad, pick, quant, ri, rr, shuffle } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, MW, T, TI, fit } from '../core/type.js';
import { FR, SR, flickered, stripes } from '../core/draw.js';
import { big, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24,
  snap = t => Math.round(t * 24) * AF;
// invented outstations of the base's time network
const STN = [
  ['SUBSTATION 4', '第四変電所'],
  ['PUMP HOUSE B', 'Ｂ揚水所'],
  ['RELAY TOWER 12', '第十二中継塔'],
  ['OBSERVATORY 2', '第二観測所'],
  ['NORTH DEPOT 9', '北第九車庫'],
  ['TRANSIT HUB', '交通中枢'],
  ['WEST GRID', '西送電網'],
  ['CABLE VAULT 3', '第三電纜庫'],
  ['WATER WORKS', '浄水施設'],
  ['SIGNAL HUT 6', '第六信号所'],
  ['LEVEL 5 RELAY', '第五層中継所'],
  ['FREIGHT CONTROL', '貨物管制室'],
  ['RADAR SITE 2', '第二電探所'],
  ['DAM GATE 1', '第一堰堤'],
  ['VENT SHAFT 8', '第八換気塔'],
];
const SW = {
  drift: ['DRIFT', 'a'],
  slew: ['SLEW', 'b'],
  lock: ['LOCK 同期', 'g'],
  white: ['LOCK 同期', 'w'],
  nolock: ['NO LOCK', 'r'],
  iso: ['ISOLATED 切離', 'r'],
};

/* Clock synchronization, NERV version: the intruder trace's red field (108904 INTRUDER TRACE PATH): the whole screen
   one flat red, a boxed title at the top left, the master clock as a giant time at the bottom right with the
   network's largest error under it, and two black triangles that fire with every sync pulse.
   - across the middle a black band holds the stations as a short row of boxed offsets (a 2 × 5 block on a tall
     screen): each its number and name, the offset in milliseconds and its state; DRIFT while the offsets wander,
     SLEW (two-cel) once the command's first pulse arrives, then LOCK, one white cel and a solid green box, one
     after another, faster and faster;
   - when every station is in the whole band turns green and the status box ends ALL CLOCKS SYNCED / 同期完了; in the
     isolate variant (?v=isolate|clean) one station hunts and never settles: NO LOCK (red, two-cel), then ISOLATED,
     its box hatched, and the status ends STATION nn ISOLATED / 回線切離.
   Same random draws, timeline and sounds as the original (chrono.js). */
EVN('chrono', { tv: 1.1, eoe: 1.1, rb: 1.1 }, 'plan', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    iso = pin === 'isolate' || (pin !== 'clean' && chance(0.4)),
    n = pick([8, 9, 10, 10]),
    net = pick(['A', 'B', 'C', 'E']) + '-' + ri(1, 4),
    clk0 = ri(0, 23) * 3600 + ri(0, 59) * 60 + ri(0, 59), // the master's time of day when the board comes up
    tc = snap(rr(2.3, 2.8)), // the sync command
    T2 = snap(rr(7.9, 8.4)), // the last station locks
    st = shuffle(STN)
      .slice(0, n)
      .map((nm, i) => ({
        no: i + 1,
        en: nm[0],
        jp: nm[1],
        o0: (chance(0.5) ? 1 : -1) * rr(5, 42),
        d: rr(-6, 6), // drift, ms a second
        wa: rr(0.4, 1.8),
        ph: rr(0, 60),
        w: rr(5.5, 9), // the loop's ringing, rad/s
        ts: snap(tc + 0.5 + rr(0, 0.3)), // the first pulse arrives: slewing starts
      }));
  const ord = shuffle(st),
    fs = iso ? ord.pop() : null;
  ord.forEach((s, k) => {
    const u = clamp((k + rr(-0.3, 0.3)) / Math.max(1, ord.length - 1), 0, 1);
    s.tl = snap(Math.max(s.ts + 1, tc + 1.5 + (T2 - tc - 1.5) * Math.sqrt(u)));
  });
  if (fs) {
    fs.fail = true;
    fs.o0 = Math.sign(fs.o0) * rr(26, 40);
    fs.tf = snap(rr(6.4, 6.9)); // NO LOCK declared
    fs.ti = snap(Math.max(T2 + 0.4, fs.tf + 1.5)); // cut off
  }
  const tEnd = (fs ? fs.ti : Math.max(...ord.map(s => s.tl))) + 0.4,
    dur = tEnd + 2.6;

  // ---- a station's offset and state at time t ----
  const raw = (s, t) => s.o0 + s.d * t + s.wa * n1(t * 1.3 + s.ph);
  st.forEach(s => {
    s.oS = raw(s, s.ts);
  });
  function off(s, t) {
    if (t < s.ts) return raw(s, t);
    const u = t - s.ts;
    if (s.fail) return s.oS * (0.3 + 0.7 * Math.exp(-u / 0.6)) * Math.cos(s.w * 0.7 * u) + Math.sign(s.oS) * u * 1.8;
    if (t >= s.tl) return 0;
    // a cubic envelope: the offset rings round zero, wide at first, the last digits settling last
    return s.oS * (1 - u / (s.tl - s.ts)) ** 3 * Math.cos(s.w * u);
  }
  function state(s, t) {
    if (s.fail) return t >= s.ti ? 'iso' : t >= s.tf ? 'nolock' : t >= s.ts ? 'slew' : 'drift';
    if (t >= s.tl) return t < s.tl + AF ? 'white' : 'lock';
    return t >= s.ts ? 'slew' : 'drift';
  }
  const fmt = v => (Math.abs(v) < 0.0005 ? '0.000' : (v < 0 ? '-' : '+') + Math.abs(v).toFixed(3));

  // ---- the status (the original's) ----
  function statusAt(lt) {
    const locked = st.filter(s => !s.fail && lt >= s.tl).length;
    if (lt >= tEnd)
      return fs
        ? { l: ['ISOLATED', `STATION ${pad(fs.no)}`, '回線切離'], k: 'r', inv: lt - tEnd > 1.2 || flip(lt - tEnd, 5) }
        : { l: ['SYNCED', 'ALL CLOCKS', '同期完了'], k: 'g', inv: lt - tEnd > 1.2 || flip(lt - tEnd, 5) };
    if (fs && lt >= fs.tf)
      return { l: ['NO LOCK', `STATION ${pad(fs.no)}`, '同期不能'], k: 'r', inv: flip(lt - fs.tf, 5) };
    if (lt >= tc && lt < tc + 0.85)
      return { l: ['SYNC CMD', 'ISSUED 1PPS', '同期指令'], k: 'b', inv: flip(lt - tc, 5) };
    if (lt >= tc) return { l: ['SYNC', `${pad(locked)} OF ${pad(n)} LOCKED`, '同期中'], k: 'b', inv: false };
    return { l: ['DRIFT', 'OFFSETS WANDERING', '時刻誤差検出'], k: 'a', inv: false };
  }

  // ---- layout ----
  function geo(w, h, port) {
    if (!port) {
      const bh = 168;
      return {
        port,
        band: [0, 330, w, bh],
        cols: n,
        rows: 1,
        tri: [w / 2, 330 - 40, 330 + bh + 40],
        clk: [w - 70, h - 200],
      };
    }
    const bh = 5 * 128 + 40;
    return {
      port,
      band: [0, 470, w, bh],
      cols: 2,
      rows: 5,
      tri: [w / 2, 470 - 36, 470 + bh + 36],
      clk: [w - 50, h - 420],
    };
  }
  // a station's box
  function box(s, x, y, bw, bh, lt, tq, all) {
    const sk = state(s, lt),
      v = sk === 'lock' || sk === 'white' ? 0 : off(s, tq),
      [word, k] = SW[sk],
      ph = sk === 'slew' ? flip(lt, 6) : sk === 'nolock' ? flip(lt, 5) : true,
      solid = sk === 'lock' || sk === 'white' || (sk === 'nolock' && ph),
      kk = all ? 'g' : k,
      c = solid ? '#000' : all ? '#000' : A(k, sk === 'slew' && !ph ? 0.6 : 1);
    if (solid) FR(x, y, bw, bh, A(kk));
    if (sk === 'iso') stripes(x + 3, y + 3, bw - 6, bh - 6, A('r', 0.5), 7, 0);
    SR(x + 1.5, y + 1.5, bw - 3, bh - 3, all ? '#000' : A(k), 3);
    const fs = Math.min(17, bw * 0.1);
    T(
      `${pad(s.no)}  ${s.en}`,
      x + 10,
      y + fs * 1.3,
      FC(
        fit(`${pad(s.no)}  ${s.en}`, z => FC(z, 700), bw - 20, fs),
        700
      ),
      c
    );
    const vs = Math.min(bh * 0.3, fit('-00.000', z => FB(z, 900), bw - 20, 999, 0.72) * 0.72);
    T(
      sk === 'iso' ? '--.---' : fmt(v),
      x + 10,
      y + bh * 0.42 + vs / 2,
      FB(vs / 0.72, 900),
      c,
      'left',
      'alphabetic',
      0.72
    );
    T(word, x + 10, y + bh - 12, FC(fs, 700), c, 'left', 'alphabetic');
  }
  // a triangle pointing up (d -1) or down (d 1), solid or outlined
  function tri(x, y, s, d, solid) {
    X.beginPath();
    X.moveTo(x - s, y - (d * s) / 2);
    X.lineTo(x + s, y - (d * s) / 2);
    X.lineTo(x, y + (d * s) / 2);
    X.closePath();
    if (solid) {
      X.fillStyle = '#000';
      X.fill();
    } else {
      pen('#000', 4);
      X.stroke();
    }
  }

  return flickered({
    dur,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      const sec = Math.floor(lt);
      once('t' + sec, lt >= 0.2, () => chatS('tick', lt >= tc));
      once('cmd', lt >= tc, () => sfx('relay'));
      once('slew', lt >= tc + 0.5, () => sfx('stepper'));
      for (const s of st) if (!s.fail) once('l' + s.no, lt >= s.tl, () => chatS('lock'));
      if (fs) {
        once('nl', lt >= fs.tf, () => sfx('ng'));
        once('iso', lt >= fs.ti, () => sfx('stamp'));
      } else once('ok', lt >= tEnd, () => sfx('ok'));

      const { w, h, port } = stage(),
        g = geo(w, h, port),
        tq = quant(lt, 12),
        all = !fs && lt >= tEnd,
        Y = A('b');
      // the field
      FR(0, 0, w, h, A('r', 0.56));
      // the title: a boxed label, its Japanese and the network under it
      const tf = port ? 40 : 44,
        tx = port ? 50 : 70;
      T('CLOCK SYNCHRONIZATION', tx + tf * 0.45, 52 + tf * 0.78, FB(tf, 900), Y, 'left', 'middle', 0.8);
      SR(tx, 52, MW('CLOCK SYNCHRONIZATION', FB(tf, 900)) * 0.8 + tf * 0.9, tf * 1.55, Y, 4);
      TI('時刻同期', tx, 52 + tf * 1.55 + 76, FM(64, 900), '#000', 'left', 'alphabetic');
      T(`TIME NETWORK ${net} // ${n} STATIONS // 1PPS`, tx + 290, 52 + tf * 1.55 + 70, FC(port ? 20 : 22, 700), '#000');
      // the band and the stations in it
      const [, by, , bh] = g.band;
      FR(0, by, w, bh, all ? A('g') : '#000');
      const m = port ? 40 : 30,
        gp = port ? 20 : 12,
        bw = (w - 2 * m - (g.cols - 1) * gp) / g.cols,
        rh = port ? 128 : bh - 40;
      st.forEach((s, i) => {
        const c = i % g.cols,
          r = Math.floor(i / g.cols),
          x = m + c * (bw + gp),
          y = by + 20 + r * rh;
        box(s, x, y, bw, rh - (port ? 14 : 0), lt, tq, all);
      });
      // the triangles: solid for four frames with every pulse, outlined between
      const tp = lt >= tc ? tc + Math.floor(lt - tc) : -1,
        fire = tp >= 0 && (lt - tp) * 12 < 4,
        [tx0, ty0, ty1] = g.tri;
      tri(tx0, ty0 - 20, 46, -1, fire);
      tri(tx0, ty1 + 20, 46, 1, fire);
      // the master clock, giant, and the largest error under it
      const t = clk0 + sec,
        hms = `${pad(Math.floor(t / 3600) % 24)}:${pad(Math.floor(t / 60) % 60)}:${pad(t % 60)}`,
        ms = pad(Math.floor(tq * 1000) % 1000, 3),
        live = st.filter(s => !(s.fail && lt >= s.ti)),
        mx = Math.max(...live.map(s => Math.abs(state(s, lt) === 'lock' ? 0 : off(s, tq)))),
        [cx, cy] = g.clk,
        ch = port ? 112 : 104;
      T('MASTER CLOCK  基準時刻', cx, cy - ch - 22, FC(port ? 20 : 22, 700), '#000', 'right');
      const mf = FB((ch * 0.42) / 0.72, 900),
        mw = MW(`.${ms}`, mf) * 0.72;
      T(`.${ms}`, cx, cy, mf, Y, 'right', 'alphabetic', 0.72);
      T(hms, cx - mw - 8, cy, FB(ch / 0.72, 900), Y, 'right', 'alphabetic', 0.72);
      T(
        `±${mx.toFixed(3)}`,
        cx,
        cy + ch + 24,
        FB(ch / 0.72, 900),
        mx < 0.0005 ? '#000' : Y,
        'right',
        'alphabetic',
        0.72
      );
      T('MAX ERROR ms  最大誤差', cx, cy + ch + 58, FC(port ? 20 : 22, 700), '#000', 'right');
      // the status: a black box on the field, swapping solid at each change
      const b = statusAt(lt),
        sx = port ? 50 : 70,
        sy = port ? h - 200 : h - 230,
        sw = port ? w - 100 : Math.min(560, w * 0.36),
        sh = port ? 150 : 170,
        c = b.inv ? A(b.k === 'a' ? 'b' : b.k) : '#000';
      if (b.inv) FR(sx, sy, sw, sh, '#000');
      else SR(sx + 2, sy + 2, sw - 4, sh - 4, '#000', 4);
      T('STATUS  同期状況', sx + 16, sy + 26, FC(port ? 18 : 17, 700), c);
      const s1 = Math.min(sh * 0.34, fit(b.l[0], z => FB(z, 900), sw * 0.6, 999, 0.72) * 0.72);
      big(b.l[0], sx + 16, sy + 40 + s1, s1, c, 'left', 0.72);
      T(b.l[1], sx + 16, sy + sh - 18, FC(port ? 22 : 22, 700), c);
      TI(b.l[2], sx + sw - 16, sy + sh - 18, FM(Math.min(sh * 0.26, sw * 0.09), 900), c, 'right', 'alphabetic');
      X.restore();
    },
  });
});
