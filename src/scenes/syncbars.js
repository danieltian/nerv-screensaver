import { H, W, X } from '../core/canvas.js';
import { chance, clamp, hash, mkOnce, quant, rr } from '../core/util.js';
import { E } from '../core/era.js';
import { FB, FC, T } from '../core/type.js';
import { FR, L } from '../core/draw.js';
import { cue } from '../audio/music.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

const AF = 1 / 24;
const pal = () =>
  E.id === 'rb'
    ? {
        lit: '#36f0ff',
        red: '#86123a',
        redE: '#c8386a',
        tab: '#ffb070',
        wire: '#ff5a3a',
        lab: '#ff7048',
        dk: '#08404a',
      }
    : {
        lit: '#6cfeb8',
        red: '#9c1409',
        redE: '#d23c1e',
        tab: '#ffa020',
        wire: '#c8401c',
        lab: '#ff6a30',
        dk: '#0a5034',
      };

// one slanted bar, given its lower-left corner; d = 1 rises to the right ('/'), -1 falls ('\')
function barPath(x, y0, l, rise, th, d) {
  const y1 = y0 - rise * d;
  X.beginPath();
  X.moveTo(x, y0);
  X.lineTo(x + l, y1);
  X.lineTo(x + l, y1 - th);
  X.lineTo(x, y0 - th);
  X.closePath();
}
// the small end tab across the upper half of the bar's left end
function tab(x, y0, l, rise, th, d, c) {
  const k = 0.13,
    dy = -rise * d * k;
  X.beginPath();
  X.moveTo(x, y0 - th);
  X.lineTo(x + l * k, y0 - th + dy);
  X.lineTo(x + l * k, y0 - th * 0.5 + dy);
  X.lineTo(x, y0 - th * 0.5);
  X.closePath();
  X.fillStyle = c;
  X.fill();
}

// The SYNC chevron board.
//   v4-S09b → S10/S13 → S11a: every bar is drawn, dark red until it converts to mint (≈10 bars/s), then a close-up
//     at the BORDER-LINE where the level jitters every anime frame, crossings come faster, the plate inverts to
//     cream on breakthrough, and the wide board is block-erased in 1.1 s.
//   v2-S10–S13 → v4-S31a: dim bars light up through the dark-green / bright "SYNC" states, then switch off in a
//     ragged left-to-right sweep.
EV('syncbars', { tv: 2.2, eoe: 1.3, rb: 1.5 }, 'plan', () => {
  const once = mkOnce(),
    sync = chance(0.35),
    erase = sync ? chance(0.3) : chance(0.75),
    sd = rr(0, 99),
    // story beats (seconds): cut to the close-up, breakthrough (from the cut), cut back wide, exit starts
    T1 = 4.3,
    SB = 2.95,
    T2 = sync ? 0 : T1 + SB + 1.6,
    TE = sync ? 6.6 : T2 + 0.3,
    TX = erase ? 1.1 : 2.7,
    cross = [];
  // v4-S13: "across the border" frames at shrinking gaps (≈12 → 4 vf)
  for (let t = 0.95, g = 0.3; t < SB - 0.06; t += g, g = Math.max(AF * 2, g * 0.78)) cross.push(Math.floor(t * 24));

  // ---------- wide board ----------
  const P = 205,
    BL = 118,
    BR = 68,
    BT = 36,
    PR = 84,
    TYPE = [1, 1, -1, 1, -1],
    PFX = ['A0', 'MT-0', 'D', 'WT 000', 'S'],
    ctype = i => TYPE[((i % 5) + 5) % 5],
    cx0 = i => i * P - BL / 2 - 40,
    coff = i => Math.floor(hash(i * 7.31 + sd) * PR);
  /* the wide board's scale and origin. Landscape shows the 1600×900 board around its middle. Portrait (W < H) would
     squeeze all eight columns into the width, so it shows the board's lower-left corner instead: the columns
     beside the SYNC box pair (design x −745 … −110) across the width, the pair near the bottom, more rows above */
  const wgeo = () => {
    if (W >= H) return { u: Math.min(W / 1600, H / 900), ox: W / 2, oy: H / 2 };
    const u = Math.min(W / 635, H / 900);
    return { u, ox: 745 * u, oy: H - 450 * u };
  };
  function wide(lt, st) {
    const p = pal(),
      { u, ox, oy } = wgeo(),
      port = W < H,
      hw = W / 2 / u,
      hh = H / 2 / u,
      i0 = port ? Math.floor((-ox / u - P) / P) : Math.floor((-hw - P) / P),
      i1 = port ? Math.ceil((W - ox) / u / P) + 1 : Math.ceil(hw / P) + 1,
      fs = 13 * u;
    X.lineWidth = Math.max(1, 1.6 * u);
    for (let i = i0; i <= i1; i++) {
      const d = ctype(i),
        x = ox + cx0(i) * u,
        off = coff(i),
        j0 = port ? Math.floor((-oy / u - off) / PR) - 1 : Math.floor((-hh - off) / PR) - 1,
        j1 = port ? Math.ceil(((H - oy) / u + BR + BT - off) / PR) + 1 : Math.ceil((hh + BR + BT - off) / PR) + 1,
        on = st(i, j0, j1, null, i0, i1);
      if (on < 0) continue;
      // wiring: a bus left of the column with a stub to every bar, and a couple of elbows across the gap
      X.strokeStyle = p.wire;
      X.beginPath();
      X.moveTo(x - 14 * u, 0);
      X.lineTo(x - 14 * u, H);
      for (let k = 0; k < 2; k++) {
        const y = oy + (off + (Math.floor(hash(i * 3.7 + k) * 8) - 4) * PR - 40) * u,
          xr = x + (BL + 20 + k * 16) * u;
        X.moveTo(x + BL * u, y);
        X.lineTo(xr, y);
        X.lineTo(xr, y + 46 * u);
        X.lineTo(x + (P - 14) * u, y + 46 * u);
      }
      X.stroke();
      for (let j = j0; j <= j1; j++) {
        const y0 = oy + (j * PR + off) * u,
          s = st(i, j0, j1, j, i0, i1);
        // the column beside the SYNC box pair stops above it
        if (s < 0 || (i === -3 && j * PR + off > 236)) continue;
        X.strokeStyle = p.wire;
        L(x - 14 * u, y0 - BT * 0.75 * u, x, y0 - BT * 0.75 * u);
        barPath(x, y0, BL * u, BR * u, BT * u, d);
        if (s === 0 && !sync) {
          X.fillStyle = p.red;
          X.fill();
          X.strokeStyle = p.redE;
          L(x, y0 - BT * u, x + BL * u, y0 - (BT + BR * d) * u);
        } else if (s > 0) {
          X.fillStyle = s === 1 ? p.dk : p.lit;
          X.fill();
        }
        tab(x, y0, BL * u, BR * u, BT * u, d, p.tab);
        if (sync && s < 3) {
          // v2: the SYNC tag rides on the bar until it is fully lit
          X.save();
          X.translate(x + BL * 0.55 * u, y0 - (BR * d * 0.55 + BT * 0.5) * u);
          X.rotate(-Math.atan2(BR * d, BL));
          T(
            'SYNC',
            0,
            0,
            FB(fs * 1.05, 800),
            s === 0 ? 'rgba(80,240,170,.38)' : s === 1 ? p.lit : p.dk,
            'center',
            'middle'
          );
          X.restore();
        }
        T(
          PFX[((i % 5) + 5) % 5] + (130 + j + ((i * 7) & 15)),
          x + (BL + 8) * u,
          y0 - (BR * d + BT * 0.5) * u,
          FC(fs, 700),
          p.lab,
          'left',
          'middle'
        );
      }
    }
    // the 2×2 pair of horizontal SYNC boxes at the lower left; they follow the column they sit beside
    const s = st(-3, 0, 0, 0, i0, i1),
      bx = ox - 700 * u,
      by = oy + 300 * u;
    if (s >= 0)
      for (let k = 0; k < 4; k++) {
        const x = bx + (k % 2) * 104 * u,
          y = by + Math.floor(k / 2) * 34 * u;
        FR(x, y, 92 * u, 24 * u, s === 0 ? (sync ? 'rgba(0,0,0,0)' : p.red) : s === 1 ? p.dk : p.lit);
        FR(x, y, 12 * u, 10 * u, p.tab);
        if (sync && s < 3)
          T(
            'SYNC',
            x + 50 * u,
            y + 12 * u,
            FB(fs, 800),
            s === 0 ? 'rgba(80,240,170,.38)' : s === 1 ? p.lit : p.dk,
            'center',
            'middle'
          );
      }
  }
  // conversion / lighting front: bar k of a column switches 2.5 af after bar k-1 (≈10 bars/s)
  const front = (i, j0, j1, j, t0) => {
    const up = ctype(i) < 0 && hash(i * 5.3 + sd) > 0.35,
      k = j === null || j0 === j1 ? 0 : up ? j1 - j : j - j0;
    return quant(t0, 24) + Math.floor(k * 2.5) * AF;
  };
  // columns start left to right, counted from the first one on screen
  const colStart = (i, step, base) => {
    const { u, ox } = wgeo(),
      v = W < H ? Math.ceil((-ox / u - BL + 40) / P) : Math.ceil((-W / 2 / u - BL + 40) / P);
    return base + Math.max(0, i - v) * step + hash(i * 2.9 + sd) * 0.15;
  };
  // exits: S11a block erase (right → left, top → down, a new state every field) or S31a left-to-right switch-off
  function erased(lt, i, j, i0, i1, j0) {
    if (lt < TE) return false;
    const { u, ox } = wgeo();
    if (erase) {
      const t0 = TE + ((i1 - i) / (i1 - i0 + 1)) * 0.8 + hash(i * 3.1 + sd) * 0.12,
        tf = Math.floor((lt - t0) * 60) / 60;
      if (tf < 0) return false;
      const rows = Math.floor((tf / 0.3) * 5) * 3; // three rows per block step
      return j === null ? tf > 0.32 : j - j0 < rows;
    }
    const x = ox + cx0(i) * u,
      ofs = j === null ? 0.2 : (hash(i * 9.1 + j * 1.7 + sd) - 0.5) * 0.35;
    return lt >= quant(TE + clamp(x / W, 0, 1) * 2.3 + ofs, 24);
  }

  // ---------- close-up at the BORDER-LINE (v4-S10, S13) ----------
  const CP = 470,
    CL = 330,
    CR = 165,
    CT = 82,
    CPR = 176,
    CTYPE = { '-2': -1, '-1': 1, 0: 1, 1: -1, 2: 1 },
    CPFX = { '-2': 'B', '-1': 'A', 0: 'D', 1: 'C', 2: 'E' },
    CBASE = { '-2': 40, '-1': 15, 0: 25, 1: 51, 2: 70 },
    COFF = { '-2': 30, '-1': 52, 0: 0, 1: -70, 2: 64 };
  function close(s) {
    // portrait (W < H) frames the middle column with its labels and the plate (design x −294 … +342) across the
    // width, and draws more rows so the columns reach the top and bottom
    const port = W < H,
      p = pal(),
      u = port ? Math.min(W / 700, H / 900) : Math.min(W / 1200, H / 900),
      ox = port ? W / 2 - 24 * u : W / 2,
      oy = H / 2 + 130 * u,
      fs = 22 * u,
      thru = s >= SB,
      kf = Math.floor(s * 24);
    once('cut1', true, () => sfx('stat'));
    // mint level in the middle column: bars counted down from the top, 4 = just above the plate, 5 = across it
    let n = s < 0.3 ? 2 : s < 0.62 ? 3 : 1 + Math.floor(hash(kf * 1.37 + sd) * 4 * 0.999);
    if (s >= 0.62 && n < 3 && hash(kf * 0.71 + sd) < 0.55) n = 3 + (kf & 1);
    if (cross.includes(kf)) {
      n = 5;
      once('x' + kf, true, () => chatS('tick', true));
    }
    if (thru)
      once('thru', true, () => {
        sfx('stamp');
        sfx('ok');
        cue('db');
      });
    X.lineWidth = Math.max(1, 2 * u);
    for (let i = -2; i <= 2; i++) {
      const d = CTYPE[i],
        x = ox + (-150 + i * CP) * u;
      if (x > W + 50 || x + CL * u < -50) continue;
      // wiring: a bus right of the column with a stub from every bar end
      const pale = thru && i === 0;
      X.strokeStyle = pale ? '#f8f0b0' : p.tab;
      L(x + (CL + 42) * u, 0, x + (CL + 42) * u, H);
      for (let r = port ? -7 : -4; r <= (port ? 6 : 4); r++) {
        if (i === 0 && r === 0) continue;
        const y0 = oy + (r * CPR + COFF[i]) * u,
          y1 = y0 - CR * d * u;
        if (y0 + CR * u < -20 || y0 - CR * u - CT * u > H + 20) continue;
        // state: mint or red
        let lit;
        if (i < 0) lit = true;
        else if (i === 0) lit = thru || (r < 0 ? r <= -5 + n : r === 1 && n === 5);
        else if (i === 1) lit = thru && s >= SB + 0.3 + (r + 4) * AF;
        else lit = false;
        X.strokeStyle = pale ? '#f8f0b0' : p.tab;
        L(x + CL * u, y1 - CT * 0.5 * u, x + (CL + 42) * u, y1 - CT * 0.5 * u);
        barPath(x, y0, CL * u, CR * u, CT * u, d);
        X.fillStyle = lit ? p.lit : p.red;
        X.fill();
        if (!lit) {
          X.strokeStyle = p.redE;
          L(x, y0 - CT * u, x + CL * u, y1 - CT * u);
        }
        tab(x, y0, CL * u, CR * u, CT * u, d, p.tab);
        T(
          CPFX[i] + (CBASE[i] + r - (i === 0 && r > 0)),
          x - 12 * u,
          y0 - CT * 0.55 * u,
          FB(fs, 800),
          p.tab,
          'right',
          'middle'
        );
      }
    }
    // the BORDER-LINE plate lies along the slant in the middle column's row 0; it inverts to cream at breakthrough
    const x = ox - 168 * u,
      y0 = oy + 9 * u,
      pl = (CL + 36) * u,
      sk = CR / CL;
    X.save();
    X.translate(x, y0);
    X.transform(1, -sk, 0, 1, 0, 0);
    FR(0, -CT * 1.02 * u, pl, CT * 1.02 * u, thru ? '#f8f0b0' : '#a01010');
    for (const cx of [0, pl - 26 * u]) {
      X.save();
      X.beginPath();
      X.rect(cx, -CT * 1.02 * u, 26 * u, CT * 1.02 * u);
      X.clip();
      FR(cx, -CT * 1.02 * u, 26 * u, CT * 1.02 * u, '#000');
      X.fillStyle = '#ffa020';
      for (let q = -4; q < 8; q++) {
        X.beginPath();
        X.moveTo(cx + q * 14 * u, 0);
        X.lineTo(cx + q * 14 * u + 7 * u, 0);
        X.lineTo(cx + q * 14 * u + 7 * u + CT * u, -CT * 1.02 * u);
        X.lineTo(cx + q * 14 * u + CT * u, -CT * 1.02 * u);
        X.fill();
      }
      X.restore();
    }
    X.restore();
    X.save();
    X.translate(x + pl * 0.5, y0 - sk * pl * 0.5 - CT * 0.51 * u);
    X.rotate(-Math.atan(sk));
    T('BORDER-LINE', 0, 0, FB(CT * 0.56 * u, 900), thru ? '#ff8a10' : '#ffa020', 'center', 'middle', 0.9);
    X.restore();
    // ABSOLUTE-L ×2, ABSOLUTE LINE ×2 (vertical), and the tiny strand codes
    const lf = FB(fs * 0.9, 800);
    T('ABSOLUTE-L', x - 6 * u, y0 - CT * 1.25 * u, lf, p.tab, 'right', 'middle');
    T('ABSOLUTE-L', x + (CL + 60) * u, y0 - (CR + CT * 1.2) * u, lf, p.tab, 'left', 'middle');
    for (const [vx, vy] of [
      [x + (CL + 62) * u, y0 - (CR + CT * 2.4) * u],
      [x + (CL + 62 + CP) * u, y0 - (CR + CT * 3.2) * u],
    ]) {
      X.save();
      X.translate(vx, vy);
      X.rotate(Math.PI / 2);
      T('ABSOLUTE LINE', 0, 0, lf, thru && vx < ox + 300 * u ? '#f8f0b0' : p.tab, 'right', 'middle');
      X.restore();
    }
    T('AGTC01001', x - 90 * u, y0 - CPR * 2.1 * u, FC(fs * 0.62, 700), p.tab, 'left', 'middle');
    T('ATCA0108', x + (CL + 70) * u, y0 + CPR * 0.55 * u, FC(fs * 0.62, 700), p.tab, 'left', 'middle');
  }

  return {
    dur: TE + TX + 0.35,
    draw(lt) {
      FR(0, 0, W, H, '#000');
      once('c', true, () => sfx('chatter'));
      if (sync) {
        // v2: a dim board lights up column by column, each bar stepping dim → dark-green SYNC → bright SYNC → mint
        wide(lt, (i, j0, j1, j, i0, i1) => {
          if (erased(lt, i, j, i0, i1, j0)) return -1;
          const t0 = colStart(i, 0.38, 0.3);
          if (j === null) return 0;
          once('l' + i, lt >= t0, () => chatS('relay'));
          const tk = front(i, j0, j1, j, t0),
            st = Math.floor((lt - tk) / (2.5 * AF));
          return lt < tk ? 0 : clamp(st + 1, 1, 3);
        });
      } else if (lt < T1 || lt >= T2) {
        // v4: red until a mint front sweeps each column; after the close-up the board is almost all mint
        wide(lt, (i, j0, j1, j, i0, i1) => {
          if (erased(lt, i, j, i0, i1, j0)) return -1;
          if (lt >= T2) return j0 < j1 && hash(i * 13.1 + j * 7.7 + sd) < 0.04 ? 0 : 3;
          const t0 = colStart(i, 0.34, 1.0);
          if (j === null) return 0;
          once('l' + i, lt >= t0, () => chatS('relay'));
          return lt >= front(i, j0, j1, j, t0) ? 3 : 0;
        });
      } else close(lt - T1);
      if (lt >= TE) once('ex', true, () => (erase ? sfx('down') : chatS('chatter')));
    },
  };
});
