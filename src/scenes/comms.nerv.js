import { X } from '../core/canvas.js';
import { chance, clamp, flip, hash, mkOnce, pad, pick, ri, rr, shuffle } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, MW, T, TI, fit, fontKey } from '../core/type.js';
import { FR, flickered, lbox } from '../core/draw.js';
import { boardLayer, putBoard } from '../core/layer.js';
import { big, cap, stage } from '../core/nerv.js';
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
// the level bars: thirty segments a line on the toxicity rows' scale (-100 … +0 dB, CAUTION to +10, DANGER to +16)
const NSEG = 30,
  CZ = 21, // the first CAUTION segment (+0 dB)
  DZ = 26; // the first DANGER segment (+10 dB)

/* External communications, NERV version: the MENTAL TOXICITY LEVEL rows (87242: full-width rows of fat segmented
   bars, a big number at the left of each, the CAUTION / DANGER marks over them).
   - every outside line is one full-width row and the rows fill the screen under a header: the line's number giant
     at the left, its name small and boxed with its Japanese under it, its traffic as a fat bar of thirty segments
     moving on twos; the unlit segments tint the CAUTION and DANGER columns yellow and red down the whole stack;
   - calling, the number blinks; connecting, the bar climbs on twos in orange; SECURE, it settles green under +0;
     interference throws the struck bars about in yellow, up into CAUTION and DANGER;
   - a cut line goes red: one white cel, its bar broken by a black gap with 切断 CUT boxed in it, its number on a red
     slab swapping at 2.5 a second; the switch hunts a trunk (a block stepping along the dark bar on twos) and the bar
     re-lights in yellow on the new trunk (its T-number boxed by the name); in the lost variant (?v=lost|secure) the
     hunt fails and every other line drops one after another, 途絶 LOST boxed in each dark red row;
   - the count of secure lines (08 / 10) as a giant slab at the top right, orange, red while lines are cut, green
     at ALL LINES SECURE, red at COMMUNICATIONS LOST; the title and the status word boxed at the top left.
   Cost: the board is drawn into a layer only when what it shows changes (at most once an anime frame), and copied
   the rest of the time.
   Same random draws, timeline and sounds as the original (comms.js). */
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
  // ---- end of the copied setup ----
  void clk0;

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

  // ---- a line's bar: how many segments are lit, and in what colour ----
  const home = L => Math.round(13 + L.tgt * 1.5), // a secure line's level, under +0
    rer = (L, lt) => !lost && L.tr1 != null && lt >= L.tr1; // re-patched onto a spare trunk
  function lit(L, s, lt) {
    const a2 = Math.floor(lt * 12);
    if (s.st === 'SYNC') return Math.max(2, Math.round((home(L) * s.lvl) / L.tgt));
    if (s.st === 'SECURE') return Math.min(CZ, home(L) - 2 + Math.floor(hash(a2 * 1.37 + L.i * 7.3) * 4));
    if (s.st === 'NOISE') return clamp(8 + s.lvl * 4 + Math.floor(hash(a2 * 2.9 + L.i * 1.3) * 3), 4, NSEG);
    if (s.st === 'CUT') return home(L);
    return 0;
  }
  function barKey(L, s, lt) {
    if (s.wh) return 'w';
    if (s.st === 'SECURE' || s.st === 'SYNC') return rer(L, lt) ? 'b' : s.st === 'SECURE' ? 'g' : 'a';
    if (s.st === 'NOISE') return 'b';
    if (s.st === 'CUT' || s.st === 'LOST') return 'r';
    return 'a';
  }

  // ---- layout: a header, then the rows filling the rest ----
  function geo(w, h, port) {
    if (!port) {
      const M = 44,
        y0 = 196,
        rh = (h - 26 - y0) / n,
        nw = w < 1300 ? 84 : 104, // the number's column
        cw = w < 1300 ? 168 : 214; // the name's column
      return {
        port,
        M,
        y0,
        rh,
        bh: Math.round(rh * 0.7),
        ny: 0,
        nh: rh * 0.62,
        nx: M + nw - 14,
        tx: M + nw,
        bx0: M + nw + cw,
        bx1: w - M,
        fs: 16,
        slab: [w - M - Math.min(420, w * 0.3), 18, Math.min(420, w * 0.3), 128],
        st: [M, 106, 22],
        sc: y0 - 20,
      };
    }
    // a tall screen: the header stacked tighter when the screen is short (a tablet upright)
    const M = 40,
      short = h < 1500,
      y0 = short ? 330 : 420,
      rh = (h - 40 - y0) / n,
      bh = Math.round(clamp(rh * 0.5, 34, 90));
    return {
      port,
      M,
      y0,
      rh,
      bh,
      ny: (rh - 8 - bh) / 2 - 4, // the bar sits low in the row, the name over it
      nh: Math.min(rh * 0.5, 74),
      nx: M + 118,
      tx: M + 138,
      bx0: M + 138,
      bx1: w - M,
      fs: 18,
      slab: short ? [w - M - 380, 112, 380, 160] : [w - M - 380, 136, 380, 190],
      st: [M, short ? 136 : 168, 26],
      sc: y0 - 14,
    };
  }

  // ---- the board: the header, the scale and the rows, as the rows look (R) ----
  function paint(w, h, port, R, b, nSec) {
    const g = geo(w, h, port),
      { M } = g,
      pitch = (g.bx1 - g.bx0) / NSEG,
      sl = Math.max(3, pitch * 0.68),
      // the segments, gathered by colour and filled once a colour
      paths = new Map(),
      seg = (j, y, k, a = 1) => {
        const id = k + a;
        let p = paths.get(id);
        if (!p) paths.set(id, (p = [new Path2D(), A(k, a)]));
        p[0].rect(g.bx0 + j * pitch + (pitch - sl) / 2, y, sl, g.bh);
      };
    const [en, jp] = BW[b.mode];

    // ---- the header: the title and the status at the left, the count slab at the right ----
    cap('EXTERNAL COMMUNICATIONS', `通信回線   SWITCH No.${sw}   MODE ${mode}`, M, port ? 50 : 26, port ? 28 : 24);
    {
      const [sx, sy, fs] = g.st,
        bw = lbox(en, sx, sy, fs, b.k, !!b.inv, 'left', '#000');
      if (port) TI(jp, sx, sy + fs * 1.45 + fs * 1.3, FM(fs * 1.1, 900), A(b.k), 'left', 'alphabetic');
      else TI(jp, sx + bw + 14, sy + fs * 1.1, FM(fs, 900), A(b.k), 'left', 'alphabetic');
    }
    {
      const [x, y, sw2, sh] = g.slab,
        k = b.mode === 'fin' ? 'g' : b.mode === 'lost' || b.mode === 'drop' || b.mode === 'cut' ? 'r' : 'a',
        solid = b.mode !== 'lost' || b.inv,
        ink = solid ? '#000' : A(k),
        s = pad(nSec) + ' / ' + pad(n),
        lf = port ? 22 : 20;
      if (solid) FR(x, y, sw2, sh, A(k));
      else {
        FR(x, y, sw2, 6, A(k));
        FR(x, y + sh - 6, sw2, 6, A(k));
        FR(x, y, 6, sh, A(k));
        FR(x + sw2 - 6, y, 6, sh, A(k));
      }
      T('LINES SECURE', x + 16, y + lf + 10, FB(lf, 900), ink, 'left', 'alphabetic', 0.9);
      TI('回線確保', x + 16, y + lf * 2 + 22, FM(lf, 900), ink, 'left', 'alphabetic');
      const ch = Math.min(sh - 30, fit('00 / 00', z => FB(z, 900), sw2 - 176, 999, 0.72) * 0.72);
      TI(s, x + sw2 - 18, y + sh / 2 + ch / 2, FB(ch / 0.72, 900), ink, 'right', 'alphabetic', 0.72);
    }

    // ---- the scale over the first row: the dB marks, CAUTION and DANGER boxed over their columns ----
    {
      const y = g.sc,
        xs = j => g.bx0 + j * pitch,
        f = FB(port ? 20 : 19, 900),
        cf = port ? 16 : 15;
      T('-100.0 dB', xs(0), y, f, A('a'), 'left', 'alphabetic', 0.9);
      for (const [j, j1, v, word, k] of [
        [CZ, DZ, '+0', 'CAUTION', 'b'],
        [DZ, NSEG, '+10.0', 'DANGER', 'r'],
      ]) {
        T(v, xs(j), y, f, A(k), 'left', 'alphabetic', 0.9);
        const vw = MW(v, f) * 0.9 + 10;
        if (xs(j1) - xs(j) - vw >= MW(word, FC(cf, 700)) + cf * 0.9 + 4)
          lbox(word, xs(j) + vw, y - cf * 1.18, cf, k, false, 'left', null);
      }
      FR(xs(0), y + 6, g.bx1 - xs(0), 6, A('a'));
    }

    // ---- the rows: first every bar (gathered by colour, filled once a colour), then the numbers and boxes ----
    const bf = port ? 22 : 20,
      rows = R.map(({ L, s, k, n0, sc, slab, show, trunk }, i) => {
        const ry = g.y0 + i * g.rh,
          by = Math.round(ry + (g.rh - g.bh) / 2 + (port ? g.ny + 10 : 0)),
          gone = s.st === 'LOST',
          // a gap where the bar breaks round the CUT box (or under the LOST box)
          word = s.st === 'CUT' && !s.wh ? '切断 CUT' : gone && !s.wh ? '途絶 LOST' : '',
          gj0 = s.st === 'CUT' ? 5 : 0,
          gj1 = word ? gj0 + Math.ceil((MW(word, FB(bf, 700)) + bf * 2.2) / pitch) : -1;
        // lit, the trunk hunt's block, or unlit (tinting the CAUTION and DANGER columns down the stack)
        for (let j = 0; j < NSEG; j++) {
          if (j >= gj0 && j < gj1) continue;
          if (j < n0) seg(j, by, k);
          else if (sc >= 0 && j >= sc && j < sc + 3) seg(j, by, 'a');
          else if (gone) seg(j, by, 'r', 0.16);
          else seg(j, by, j >= DZ ? 'r' : j >= CZ ? 'b' : 'a', j >= DZ ? 0.26 : j >= CZ ? 0.2 : 0.13);
        }
        return { L, s, ry, by, k, word, gj0, slab, show, trunk };
      });
    for (const [p, c] of paths.values()) {
      X.fillStyle = c;
      X.fill(p);
    }
    const nw = MW('00', FB(g.nh / 0.72, 900)) * 0.8;
    for (const { L, s, ry, by, k, word, gj0, slab, show, trunk } of rows) {
      // the number, giant: on a red slab swapping at 2.5 a second while cut
      const nc = s.st === 'IDLE' ? A('a', 0.4) : A(k),
        nby = port ? by + g.bh / 2 + g.nh / 2 : ry + g.rh / 2 + g.nh / 2;
      if (slab) FR(g.nx - nw - 10, nby - g.nh - 8, nw + 20, g.nh + 16, A('r'));
      if (show) big(pad(L.no), g.nx, nby, g.nh, slab ? '#000' : nc, 'right', 0.8);
      // the name, small and boxed, its Japanese under it (beside it on a tall screen)
      const lk = s.st === 'IDLE' ? A('a', 0.5) : A(k === 'w' ? 'a' : k);
      if (!port) {
        const ny = ry + g.rh / 2 - g.fs * 1.32;
        lbox(L.en, g.tx, ny, g.fs, lk, false, 'left', null);
        TI(L.jp, g.tx + 2, ny + g.fs * 1.45 + g.fs * 1.1, FM(g.fs, 900), lk, 'left', 'alphabetic');
        if (trunk) lbox('T' + (L.col2 + 1), g.bx0 - 12, ny, g.fs, 'b', true, 'right', null);
      } else {
        const ny = by - g.fs * 1.45 - 10,
          bw = lbox(L.en, g.tx, ny, g.fs, lk, false, 'left', null);
        TI(L.jp, g.tx + bw + 12, ny + g.fs * 1.08, FM(g.fs, 900), lk, 'left', 'alphabetic');
        if (trunk) lbox('T' + (L.col2 + 1), g.bx1, ny, g.fs, 'b', true, 'right', null);
      }
      // 切断 CUT in the gap, 途絶 LOST at the start of a dead bar
      if (word) lbox(word, g.bx0 + gj0 * pitch + 4, by + g.bh / 2 - (bf * 1.45) / 2, bf, 'r', slab, 'left', '#000');
    }
  }

  const lay = {};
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
        a2 = Math.floor(lt * 12),
        S = LS.map(Ln => ls(Ln, lt)),
        b = bandState(lt),
        nSec = S.filter(s => s.st === 'SECURE').length,
        // every row as it looks in this frame
        R = LS.map((L, i) => {
          const s = S[i];
          return {
            L,
            s,
            k: barKey(L, s, lt),
            n0: lit(L, s, lt),
            sc: s.st === 'REROUTE' ? (a2 * 2 + L.i * 5) % (NSEG - 3) : -1, // the trunk hunt's block
            slab: s.st === 'CUT' && !s.wh && flip(lt - L.tx, 5), // the number on red, CUT solid
            show: !(s.st === 'CALL' && !s.ph), // a calling line's number blinks
            trunk: rer(L, lt),
          };
        }),
        key = [w, h, E.id, fontKey(), b.mode, b.inv ? 1 : 0, nSec]
          .concat(R.map(r => [r.s.st, r.k, r.n0, r.sc, r.slab ? 1 : 0, r.show ? 1 : 0, r.trunk ? 1 : 0].join(',')))
          .join('|');
      // the board changes at most once an anime frame: drawn into a layer then, copied the rest of the time
      putBoard(boardLayer(lay, w, h, key, () => paint(w, h, port, R, b, nSec)));
      X.restore();
    },
  });
});
