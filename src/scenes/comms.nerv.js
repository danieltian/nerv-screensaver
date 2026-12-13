import { X } from '../core/canvas.js';
import { chance, flip, hash, mkOnce, pad, pick, ri, rr, shuffle } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, FT, T, TI } from '../core/type.js';
import { FR, SR, flickered, hexP, lbox, mbox } from '../core/draw.js';
import { cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24,
  qa = t => Math.round(t * 24) * AF; // a time on the anime-frame grid

// the outside lines (invented): English name, Japanese tag (as the original's)
const POOL = [
  ['UN PACIFIC CMD', '国連軍'],
  ['JSSDF CENTRAL', '戦自'],
  ['TOKYO-3 CITY HALL', '市役所'],
  ['MAGI-2 MATSUSHIRO', '松代'],
  ['CABINET OFFICE', '内閣府'],
  ['DEFENSE AGENCY', '防衛庁'],
  ['CIVIL DEFENSE', '民間防衛'],
  ['FIRE DEPT. HQ', '消防本部'],
  ['PREFECTURE POLICE', '県警'],
  ['POWER GRID CTRL', '電力'],
  ['RAIL TRAFFIC CTRL', '鉄道'],
  ['MET. AGENCY', '気象庁'],
  ['NERV-2 BRANCH', '第２支部'],
  ['SATELLITE UPLINK', '衛星回線'],
  ['OUTPOST No.7', '第７哨所'],
  ['HAKONE RELAY', '箱根中継'],
  ['MED. CENTER', '医療センター'],
  ['SHELTER NETWORK', '避難所網'],
];

/* Communications, NERV version: the support-line diagram (v4-S34, still 17830): flat numbered plates on thick lines
   round NERV HQ, a hexagon in the middle.
   - each outside line is a plate (its number in a box, its name, its Japanese over it) on a thick line to the hub;
     calling, the plate blinks over a dashed line; connecting, the line runs out from the hub in steps on twos while
     the cipher syncs; SECURE, plate and line green;
   - interference: the struck lines thrash yellow; then one to three are CUT (one white cel, the line red and broken
     round a CUT chip, the plate swapping red and outline at 2.5 a second); the switch hunts a free trunk for each (a
     trunk chip stepping T1…T8 on twos) and re-patches it, or, in about one in four (?v=lost|secure), the search fails
     and the other lines drop one after another;
   - one count (LINES SECURE) and the status word with its Japanese: ALL LINES SECURE / 回線確保 or COMMUNICATIONS
     LOST / 通信途絶 at the end, swapping for 1.4 s, then held.
   Same lines, timeline, variants and sounds as the original (comms.js), whose setup is copied so both versions show
   the same run. The crossbar matrix, signal monitor and log go. */
EVN('comms', { tv: 1.2, eoe: 1.4, rb: 1.0 }, 'tension', () => {
  // ---- copied from comms.js: the same random draws in the same order ----
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    lost = pin === 'lost' || (pin !== 'secure' && chance(0.27)),
    n = pick([10, 11, 12, 12]),
    K = 8,
    sw = ri(1, 4),
    mode = pick(['A-7', 'B-2', 'K-11', 'S-4']),
    clk0 = ri(2, 50) * 60 + ri(0, 59),
    picks = shuffle(POOL).slice(0, n),
    LS = picks.map(([en, jp], i) => ({
      i,
      no: i + 1,
      en,
      jp,
      ch: `CH-${pad(ri(1, 64))}  ${rr(0.8, 9.9).toFixed(2)}GHz`,
      tgt: ri(3, 5),
      col: ri(0, K - 1),
    }));
  // connecting, in a random order, about 0.28 s apart
  shuffle(LS).forEach((L, k) => {
    L.tc = qa(0.45 + k * rr(0.24, 0.3));
    L.tCall = L.tc - ri(4, 7) * AF;
    L.tk = L.tc + ri(7, 11) * AF; // the cipher locks: SECURE
  });
  const tI0 = qa(Math.max(...LS.map(L => L.tk)) + rr(0.35, 0.5)), // interference
    noisy = shuffle(LS).slice(0, ri(4, 5)),
    cut = noisy.slice(0, lost ? ri(2, 3) : ri(1, 3));
  noisy.forEach((L, j) => {
    L.tn0 = tI0 + j * 2 * AF;
    L.tn1 = qa(tI0 + 1.5 + j * 3 * AF);
  });
  cut.forEach((L, j) => (L.tx = qa(tI0 + 0.6 + j * rr(0.22, 0.34))));
  const tX0 = Math.min(...cut.map(L => L.tx)),
    tR0 = qa(Math.max(...cut.map(L => L.tx)) + rr(0.9, 1.1)); // re-routing begins
  let tF = 0,
    tEnd;
  if (!lost) {
    cut.forEach((L, j) => {
      L.tr0 = qa(tR0 + j * 0.45);
      L.tr1 = qa(L.tr0 + rr(1.1, 1.4));
      L.col2 = (L.col + ri(1, K - 1)) % K;
      L.tk2 = L.tr1 + ri(7, 10) * AF;
    });
    tEnd = qa(Math.max(...cut.map(L => L.tk2)) + 0.3);
  } else {
    tF = qa(tR0 + rr(1.5, 1.8)); // every route search gives up
    cut.forEach((L, j) => {
      L.tr0 = qa(tR0 + j * 0.3);
      L.tr1 = tF;
    });
    // the rest drop one after another, each stuttering into noise first
    let t = tF + 0.35;
    shuffle(LS.filter(L => !cut.includes(L))).forEach(L => {
      L.td = qa(t);
      t += ri(3, 5) * AF;
    });
    tEnd = qa(t + 0.2);
  }

  // ---- the state of a line at time lt ----
  function ls(L, lt) {
    const af = Math.floor(lt * 24),
      a2 = Math.floor(af / 2),
      wob = hash(Math.floor(af / 6) * 1.7 + L.i * 9.1) < 0.22 ? 1 : 0,
      blink = flip(lt, 6) ? 'a' : 0,
      thrash = Math.floor(hash(a2 * 3.3 + L.i * 5.7) * 6);
    if (lt < L.tCall) return { st: 'IDLE', lvl: 0, lamp: 0, col: -1 };
    if (lt < L.tc) return { st: 'CALL', lvl: 0, lamp: 0, col: -1, ph: flip(lt, 6) };
    if (L.td != null && lt >= L.td - 6 * AF) {
      if (lt >= L.td) return { st: 'LOST', lvl: 0, lamp: 'r', col: -1, old: L.col, wh: lt < L.td + AF };
      return { st: 'NOISE', lvl: thrash, lamp: blink, col: L.col, kind: 'noise', ph: flip(lt, 12) };
    }
    if (L.tx != null && lt >= L.tx) {
      if (lt < L.tr0) return { st: 'CUT', lvl: 0, lamp: 'r', col: L.col, kind: 'cut', wh: lt < L.tx + AF };
      if (lt < L.tr1)
        return { st: 'REROUTE', lvl: 0, lamp: blink, col: -1, scan: (a2 + L.i * 3) % K, old: L.col, ph: flip(lt, 6) };
      if (lost) return { st: 'LOST', lvl: 0, lamp: 'r', col: -1, old: L.col, wh: lt < L.tr1 + AF };
      if (lt < L.tk2)
        return {
          st: 'SYNC',
          lvl: Math.min(L.tgt, Math.floor((lt - L.tr1) * 12) + 1),
          lamp: blink,
          col: L.col2,
          kind: 'sync',
        };
      return { st: 'SECURE', lvl: L.tgt - wob, lamp: 'g', col: L.col2, kind: 'ok' };
    }
    if (L.tn0 != null && lt >= L.tn0 && lt < L.tn1)
      return { st: 'NOISE', lvl: thrash, lamp: blink, col: L.col, kind: 'noise', ph: flip(lt, 12) };
    if (lt < L.tk)
      return {
        st: 'SYNC',
        lvl: Math.min(L.tgt, Math.floor((lt - L.tc) * 12) + 1),
        lamp: blink,
        col: L.col,
        kind: 'sync',
      };
    return { st: 'SECURE', lvl: L.tgt - wob, lamp: 'g', col: L.col, kind: 'ok' };
  }
  const SK = { IDLE: 'a', CALL: 'a', SYNC: 'a', SECURE: 'g', NOISE: 'b', CUT: 'r', REROUTE: 'a', LOST: 'r' };
  // ---- end of the copied setup ----

  function bandState(lt) {
    if (lt >= tEnd)
      return { mode: lost ? 'lost' : 'fin', inv: lt - tEnd > 1.4 || flip(lt - tEnd, 5), k: lost ? 'r' : 'g' };
    if (lost && lt >= tF) return { mode: 'drop', k: 'r', inv: false };
    if (lt >= tR0) return { mode: 'rer', k: 'a', inv: false };
    if (lt >= tX0) return { mode: 'cut', k: 'r', inv: flip(lt - tX0, 5) };
    if (lt >= tI0) return { mode: 'noise', k: 'b', inv: false };
    return { mode: 'conn', k: 'a', inv: false };
  }
  const BW = {
    conn: ['ESTABLISHING LINES', '回線接続中'],
    noise: ['INTERFERENCE DETECTED', '電波障害'],
    cut: ['LINE CUT', '回線切断'],
    rer: ['REROUTING TRUNKS', '迂回路設定'],
    drop: ['LINES DROPPING', '回線断続'],
    fin: ['ALL LINES SECURE', '回線確保'],
    lost: ['COMMUNICATIONS LOST', '通信途絶'],
  };

  // the hub and the plates: round an ellipse on a wide screen, in two columns either side of the hub on a tall one
  const PW = 262,
    PH = 58;
  function geo(w, h, port) {
    if (!port) {
      const cx = w / 2,
        cy = 470,
        rx = w / 2 - 70 - PW / 2,
        ry = 296,
        step = (Math.PI * 2) / n,
        pl = LS.map((L, i) => {
          // a squarer ellipse (|cos|^0.5 across), so the plates near the top and foot stand apart
          const a = -Math.PI / 2 + step / 2 + i * step,
            c = Math.cos(a);
          return [cx + Math.sign(c) * Math.sqrt(Math.abs(c)) * rx, cy + Math.sin(a) * ry];
        });
      return { cx, cy, hr: 116, pl, M: 60 };
    }
    const cx = w / 2,
      cy = 250 + (h - 650) / 2,
      nl = Math.ceil(n / 2),
      y0 = 250,
      y1 = h - 400,
      pl = LS.map((L, i) => {
        const right = i >= nl,
          k = right ? n - 1 - i : i,
          m = right ? n - nl : nl;
        return [right ? w - 30 - PW / 2 : 30 + PW / 2, y0 + ((k + 0.5) * (y1 - y0)) / m];
      });
    return { cx, cy, hr: 96, pl, M: 50 };
  }

  return flickered({
    dur: tEnd + (lost ? 2.4 : 2.6),
    draw(lt) {
      once('in', true, () => sfx('stat'));
      for (const Ln of LS) {
        once('c' + Ln.i, lt >= Ln.tc, () => chatS('relay'));
        once('k' + Ln.i, lt >= Ln.tk, () => chatS('blip', 1700 + Ln.i * 70));
      }
      once('noise', lt >= tI0, () => sfx('radio'));
      once('cut', lt >= tX0, () => (sfx('ng'), sfx('alarm')));
      for (const Ln of cut) {
        once('x' + Ln.i, lt >= Ln.tx, () => chatS('lock'));
        once('r' + Ln.i, lt >= Ln.tr0, () => chatS('chatter'));
        if (!lost) once('s' + Ln.i, lt >= Ln.tk2, () => chatS('relay'));
      }
      if (lost) {
        once('fail', lt >= tF, () => sfx('ng'));
        for (const Ln of LS) if (Ln.td != null) once('d' + Ln.i, lt >= Ln.td, () => chatS('lock'));
        once('end', lt >= tEnd, () => sfx('down'));
      } else once('end', lt >= tEnd, () => sfx('ok'));

      const { w, h, port } = stage(),
        g = geo(w, h, port),
        { cx, cy } = g,
        S = LS.map(Ln => ls(Ln, lt)),
        a2 = Math.floor(lt * 12);
      let nSec = 0;
      // the lines, under the hub and the plates
      X.lineCap = 'butt';
      S.forEach((s, i) => {
        const [px, py] = g.pl[i],
          dx = px - cx,
          dy = py - cy,
          d = Math.hypot(dx, dy),
          ux = dx / d,
          uy = dy / d,
          k = SK[s.st],
          C = A(k);
        if (s.st === 'SECURE') nSec++;
        if (s.st === 'IDLE' || s.st === 'CALL' || s.st === 'LOST') {
          pen(s.st === 'IDLE' ? A('a', 0.35) : C, s.st === 'IDLE' ? 2 : 3, [10, 10]);
          X.beginPath();
          X.moveTo(cx, cy);
          X.lineTo(px, py);
          X.stroke();
          X.setLineDash([]);
        } else if (s.st === 'SYNC' || s.st === 'SECURE') {
          // connecting, the line runs out from the hub a step at a time
          const f = s.st === 'SYNC' ? Math.min(1, s.lvl / LS[i].tgt) : 1,
            e = g.hr + (d - g.hr) * f;
          pen(C, 10);
          X.beginPath();
          X.moveTo(cx, cy);
          X.lineTo(cx + ux * e, cy + uy * e);
          X.stroke();
        } else if (s.st === 'NOISE') {
          // thrashing: the line broken into jagged pieces, a new drawing on twos
          pen(C, 6);
          X.beginPath();
          X.moveTo(cx, cy);
          for (let q = 1; q < 10; q++) {
            const j = (hash(a2 * 3.3 + i * 5.7 + q * 1.9) - 0.5) * 30,
              t = (q / 10) * d;
            X.lineTo(cx + ux * t - uy * j, cy + uy * t + ux * j);
          }
          X.lineTo(px, py);
          X.stroke();
        } else {
          // CUT and REROUTE: broken round the middle (CUT), or dashed while a trunk is hunted
          const m = (g.hr + d) / 2;
          if (s.st === 'CUT') {
            pen(C, 10);
            X.beginPath();
            X.moveTo(cx, cy);
            X.lineTo(cx + ux * (m - 46), cy + uy * (m - 46));
            X.moveTo(cx + ux * (m + 46), cy + uy * (m + 46));
            X.lineTo(px, py);
            X.stroke();
          } else {
            pen(C, 6, [14, 10]);
            X.beginPath();
            X.moveTo(cx, cy);
            X.lineTo(px, py);
            X.stroke();
            X.setLineDash([]);
          }
        }
      });
      // the hub
      hexP(cx, cy, g.hr);
      X.fillStyle = A('a');
      X.fill();
      pen('#000', 6);
      hexP(cx, cy, g.hr * 0.85);
      X.stroke();
      TI('NERV HQ', cx, cy - g.hr * 0.12, FB(g.hr * 0.36, 900), '#000', 'center', 'middle', 0.8);
      TI('本部', cx, cy + g.hr * 0.3, FM(g.hr * 0.34, 900), '#000', 'center', 'middle');
      // chips on the lines: CUT at the break, the trunk being hunted, the trunk a re-patched line is on
      S.forEach((s, i) => {
        const L = LS[i],
          [px, py] = g.pl[i],
          d = Math.hypot(px - cx, py - cy),
          f = (g.hr + d) / 2 / d,
          mx = cx + (px - cx) * f,
          my = cy + (py - cy) * f;
        if (s.st === 'CUT') lbox(s.wh ? '' : 'CUT', mx, my - 16, 22, s.wh ? 'w' : 'r', true, 'center');
        else if (s.st === 'REROUTE') lbox(`T${s.scan + 1}`, mx, my - 16, 22, 'a', s.ph, 'center');
        else if (L.tr1 != null && lt >= L.tr1 && !lost)
          lbox(`T${L.col2 + 1}`, mx, my - 16, 20, SK[s.st], false, 'center');
      });
      // the plates
      S.forEach((s, i) => {
        const L = LS[i],
          [px, py] = g.pl[i],
          x = px - PW / 2,
          y = py - PH / 2,
          k = s.wh ? 'w' : SK[s.st],
          C = A(k),
          cutT = L.tx != null ? L.tx : L.td != null ? L.td : 0,
          solid =
            s.wh ||
            s.st === 'SECURE' ||
            (s.st === 'CALL' && s.ph) ||
            (s.st === 'NOISE' && s.ph) ||
            (s.st === 'CUT' && flip(lt - cutT, 5)),
          dim = s.st === 'IDLE';
        FR(x, y, PW, PH, solid ? C : '#000');
        if (!solid) SR(x + 1.5, y + 1.5, PW - 3, PH - 3, dim ? A('a', 0.45) : C, 3);
        FR(x + 7, y + 7, 46, PH - 14, solid ? '#000' : dim ? A('a', 0.45) : C);
        TI(String(L.no), x + 30, y + PH / 2 + 1, FB(32, 900), solid ? C : '#000', 'center', 'middle');
        TI(L.en, x + 64, y + PH / 2 + 1, FC(23, 700), solid ? '#000' : dim ? A('a', 0.5) : C, 'left', 'middle');
        TI(L.jp, x + 4, y - 12, FM(19), dim ? A('a', 0.5) : C, 'left', 'alphabetic');
        if (s.st === 'LOST' || s.st === 'CUT' || s.st === 'REROUTE' || s.st === 'NOISE')
          TI(s.st, x + PW - 4, y - 12, FB(17, 900), C, 'right', 'alphabetic');
      });

      // the title, the switch, the count, the status word
      const M = g.M,
        b = bandState(lt),
        [en, jp] = BW[b.mode],
        s = Math.floor(lt * 24) + clk0 * 24;
      cap('EXTERNAL COMMUNICATIONS', `通信回線   SWITCH No.${sw}   MODE ${mode}`, M, 40, 28);
      T(
        `T+ ${pad(Math.floor(s / 1440) % 60)}:${pad(Math.floor(s / 24) % 60)}.${pad(s % 24)}`,
        w - M,
        port ? 150 : 66,
        FT(24),
        A('a'),
        'right',
        'middle'
      );
      mbox(
        [
          ['LINES SECURE', 0.7],
          [pad(nSec) + ' / ' + pad(n), 1.6],
        ],
        M,
        port ? h - 300 : 762,
        32,
        b.mode === 'fin' ? 'g' : b.mode === 'lost' || b.mode === 'drop' ? 'r' : 'a'
      );
      const sy = port ? h - 160 : 790,
        sx = w - M;
      lbox(en, sx, sy, port ? 34 : 32, b.k, b.inv, 'right');
      TI(jp, sx, sy + (port ? 96 : 88), FM(port ? 34 : 30), A(b.k), 'right', 'alphabetic');
      X.restore();
    },
  });
});
