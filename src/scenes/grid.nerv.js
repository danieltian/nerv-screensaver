import { X } from '../core/canvas.js';
import { chance, clamp, flip, hash, mkOnce, pad, pick, quant, ri, rr, shuffle } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, MW, T, TI, fit } from '../core/type.js';
import { FR, SR, flickered, stripes } from '../core/draw.js';
import { big, cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24,
  snap = t => Math.round(t * 24) * AF;
// sector kinds; the last three are never shed
const KIND = [
  ['RESIDENTIAL', '住宅'],
  ['COMMERCIAL', '商業'],
  ['INDUSTRIAL', '工業'],
  ['TRANSIT', '交通'],
  ['PUMPING', '排水'],
  ['WATER', '上水'],
  ['LIGHTING', '街灯'],
  ['HOSPITAL', '病院'],
  ['SHELTERS', '避難所'],
  ['DEFENSE', '防衛'],
];
const CRIT = new Set(['HOSPITAL', 'SHELTERS', 'DEFENSE']);

/* Power grid, NERV version: the support-line diagram (17830) turned into a vertical bus: the 66 kV bus is a thick
   upright bar split by its tie; the four supplies come in from the left and the feeders leave to the right as thick
   lines, each through a breaker drawn as a flat slab, each ending on a flat numbered plate (the supply's name; the
   sector's number, kind and load). Live lines are solid green, dead ones hollow red; a breaker is a solid slab when
   closed, one white cel when it operates, a red outline when open.
   - the frequency is the one big readout beside it (yellow under 49.8 Hz, red under 49.0, green once stable), with
     the load against the capacity under it;
   - the timeline is the original's: a surge, an external line trips and the tie opens, three sectors are shed one
     after another (their plates go dark, 停電), the emergency generator starts and synchronises (its slab two-cel
     yellow), closes in, the tie closes and the sectors are restored; the status box swaps solid / outline at each
     change and ends GRID STABLE / 系統安定, or (?v=blackout|stable) the last feeder will not reclose (FAIL,
     LOCKOUT), the screen goes to a giant red 停電 for a moment and the box ends BLACKOUT // SECTOR nn.
   On a tall screen the frequency sits over the diagram. Same random draws, timeline and sounds as the original
   (grid.js). */
EVN('grid', { tv: 1.3, eoe: 1.1, rb: 1.1 }, 'tension', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    blackout = pin === 'blackout' || (pin !== 'stable' && chance(0.4)),
    nF = pick([6, 7, 7, 8, 8]),
    sub = ri(2, 9),
    clk0 = ri(3, 40) * 60 + ri(0, 59);
  // the sectors: at least four sheddable, two or three critical
  const kinds = shuffle([
    ...shuffle(KIND.slice(0, 7)).slice(0, nF - ri(2, 3)),
    ...shuffle(KIND.slice(7)).slice(0, 3),
  ]).slice(0, nF);
  const secs = kinds.map((k, i) => ({
    i,
    no: i + 1,
    kind: k,
    crit: CRIT.has(k[0]),
    L0: ri(60, 170),
    sg: rr(0.16, 0.36),
  }));
  const LB = secs.reduce((a, s) => a + s.L0, 0);
  // the supplies: two external lines, the underground plant, the standby generator
  const src = [
    { nm: 'EXT LINE 1', jp: '外部系統１', gen: false, cap: Math.round(LB * 0.44) },
    { nm: 'EXT LINE 2', jp: '外部系統２', gen: false, cap: Math.round(LB * 0.4) },
    { nm: 'GEOFRONT PLANT', jp: '地下発電所', gen: true, cap: Math.round(LB * 0.34) },
    { nm: 'EMERG. GEN', jp: '非常用発電機', gen: true, cap: Math.round(LB * 0.42), stby: true },
  ];
  src.forEach((s, i) => (s.no = i + 1));
  const ts = pick([0, 1]); // the line that trips

  // ---- timing ----
  const tS = snap(rr(1.6, 2.0)), // the surge
    tT = snap(tS + rr(1.2, 1.5)), // the line trips
    tTie = tT + 6 * AF,
    shedable = shuffle(secs.filter(s => !s.crit)),
    nShed = Math.min(3, shedable.length),
    shed = shedable.slice(0, nShed).sort((p, q) => p.i - q.i);
  let t = tT + snap(rr(0.45, 0.6));
  shuffle(shed).forEach((s, k) => {
    s.tShed = t;
    s.stage = k + 1;
    t += snap(rr(0.5, 0.62));
  });
  const tE = snap(t + 0.2), // the generator starts
    tSy = tE + snap(rr(0.7, 0.85)), // synchronising
    tGc = tSy + 14 * AF, // its breaker closes
    tTc = tGc + 8 * AF; // and the tie
  let tr = tTc + snap(rr(0.35, 0.5));
  const rest = shed.slice().sort((p, q) => p.tShed - q.tShed);
  rest.forEach(s => {
    s.tRest = tr;
    tr += snap(rr(0.5, 0.62));
  });
  const lock = blackout ? rest[rest.length - 1] : null;
  if (lock) lock.lock = true;
  const tAll = tr + snap(lock ? 0.6 : 0.3),
    byShed = shed.slice().sort((p, q) => p.tShed - q.tShed);

  // ---- states at time lt ----
  function feederAt(s, lt) {
    if (!s.tShed || lt < s.tShed) return 'closed';
    if (lt < s.tShed + AF) return 'white';
    if (lt < s.tRest) return 'open';
    if (s.lock) return lt < s.tRest + 0.75 ? 'fail' : 'lock';
    return lt < s.tRest + AF ? 'white' : 'closed';
  }
  function srcAt(i, lt) {
    if (i === ts) return lt < tT ? 'closed' : lt < tT + AF ? 'white' : 'trip';
    if (src[i].stby)
      return lt < tE ? 'open' : lt < tSy ? 'start' : lt < tGc ? 'sync' : lt < tGc + AF ? 'white' : 'closed';
    return 'closed';
  }
  const tieAt = lt =>
    lt < tTie ? 'closed' : lt < tTie + AF ? 'white' : lt < tTc ? 'open' : lt < tTc + AF ? 'white' : 'closed';
  const live = st => st === 'closed' || st === 'white';
  function loadAt(s, lt) {
    const q = quant(lt, 12),
      f = feederAt(s, lt);
    if (!live(f)) return 0;
    const up = clamp((q - tS) / (tT - tS + 0.5), 0, 1),
      down = clamp((q - tE) / 2.4, 0, 1),
      k = 1 + s.sg * up * (1 - down * 0.8) + 0.03 * (hash(Math.floor(q * 4) * 3.1 + s.i * 7.7) - 0.5);
    return Math.round(s.L0 * k);
  }
  const capAt = lt => src.reduce((a, s, i) => a + (live(srcAt(i, lt)) ? s.cap : 0), 0);
  // the frequency: keyframes, quantised to twos, with a hundredth of jitter
  const FK = [
    [0, 50.0],
    [tS, 49.99],
    [tT, 49.52],
    [tT + 0.4, 49.04],
  ];
  let fc = 49.02;
  byShed.forEach((s, k) => {
    FK.push([s.tShed, fc], [s.tShed + 0.3, fc + 0.26]);
    fc += 0.2;
    const nx = byShed[k + 1] ? byShed[k + 1].tShed : tE;
    FK.push([nx - AF, fc]);
  });
  FK.push([tE + 0.4, Math.max(fc, 49.7)], [tGc, 49.82], [tGc + 0.4, 49.95]);
  rest.forEach(s => {
    if (s.lock) FK.push([s.tRest, 49.96], [s.tRest + 0.3, 49.97]);
    else FK.push([s.tRest, 49.96], [s.tRest + 0.15, 49.86], [s.tRest + 0.5, 49.96]);
  });
  FK.push([tAll, 50.0], [tAll + 60, 50.0]);
  FK.sort((p, q) => p[0] - q[0]);
  function freqAt(lt) {
    const q = quant(lt, 12);
    let i = 0;
    while (i < FK.length - 2 && q >= FK[i + 1][0]) i++;
    const [t0, f0] = FK[i],
      [t1, f1] = FK[i + 1],
      f = f0 + (f1 - f0) * clamp((q - t0) / Math.max(1e-6, t1 - t0), 0, 1),
      j = Math.round((hash(Math.floor(q * 6) * 3.7) - 0.5) * 2) * 0.01;
    return Math.round((f + j) * 100) / 100;
  }

  const nA = Math.ceil(nF / 2),
    nB = nF - nA;

  // ---- the status box (the original's stamp) ----
  function stampState(lt) {
    if (lt >= tAll)
      return { mode: 'fin', inv: lt - tAll > (lock ? 1.6 + 1.2 : 1.2) || flip(lt - tAll, 5), k: lock ? 'r' : 'g' };
    if (lt >= tT && lt < tT + 1.2) return { mode: 'trip', inv: flip(lt - tT, 5), k: 'r' };
    if (lt >= tT && lt < tE) return { mode: 'shed', inv: false, k: 'r', st: byShed.filter(s => lt >= s.tShed).length };
    if (lt >= tE && lt < tTc) return { mode: 'gen', inv: lt < tE + 0.8 && flip(lt - tE, 5), k: 'b' };
    if (lt >= tTc) return { mode: 'rest', inv: false, k: 'a' };
    if (lt >= tS) return { mode: 'surge', inv: lt < tS + 0.8 && flip(lt - tS, 5), k: 'b' };
    return { mode: 'norm', inv: false, k: 'a' };
  }
  const stampText = b =>
    b.mode === 'fin'
      ? lock
        ? [`BLACKOUT // SECTOR ${pad(lock.no)}`, '停電']
        : ['GRID STABLE', '系統安定']
      : b.mode === 'trip'
        ? [`${src[ts].nm} TRIPPED // BUS TIE OPEN`, '遮断器動作']
        : b.mode === 'shed'
          ? [`LOAD SHEDDING // STAGE ${Math.max(1, b.st)}`, '負荷遮断']
          : b.mode === 'gen'
            ? ['EMERGENCY GENERATOR // SYNC', '系統切替']
            : b.mode === 'rest'
              ? ['RESTORING FEEDERS', '送電再開']
              : b.mode === 'surge'
                ? ['LOAD SURGE // DEMAND > SUPPLY', '過負荷']
                : ['NORMAL SUPPLY // ALL FEEDERS', '送電中'];

  // ---- layout: the diagram across [x, x + dw], the bus upright in it; the frequency beside it (over it on a tall
  // screen) ----
  function geo(w, h, port) {
    const rc = port ? w - 100 : clamp(w * 0.28, 330, 440),
      rx = port ? 50 : w - 50 - rc,
      x = 50,
      dw = port ? w - 100 : rx - 100,
      y0 = port ? 470 : 150,
      y1 = port ? h - 300 : h - 50,
      ym = (y0 + y1) / 2;
    return {
      port,
      rc,
      rx,
      y0,
      y1,
      ym,
      gap: 34,
      sp: [x, x + dw * (port ? 0.3 : 0.25)], // the supplies' plates
      sb: x + dw * (port ? 0.39 : 0.37), // their breakers
      bx: x + dw * (port ? 0.48 : 0.47), // the bus
      fb: x + dw * (port ? 0.57 : 0.58), // the feeders' breakers
      fp: [x + dw * (port ? 0.64 : 0.66), x + dw], // their plates
      lw: port ? 12 : 11,
      fq: port ? 150 : 140, // the frequency's label
      st: port ? h - 150 : h - 160, // the status box
    };
  }
  // a row's height in a bus section holding n rows, and where row k sits
  const secY = (g, sec) => (sec ? [g.ym + g.gap, g.y1] : [g.y0, g.ym - g.gap]),
    rowY = (g, sec, k, n) => {
      const [a, b] = secY(g, sec);
      return a + ((k + 0.5) * (b - a)) / n;
    },
    rowH = (g, n) => Math.min(96, ((g.ym - g.gap - g.y0) / Math.max(2, n)) * 0.74);
  // a run along the screen: live is a solid green bar, dead a hollow red one
  function run(x0, y0, x1, y1, on, lw) {
    const vx = x0 === x1,
      x = Math.min(x0, x1) - (vx ? lw / 2 : 0),
      y = Math.min(y0, y1) - (vx ? 0 : lw / 2),
      rw = vx ? lw : Math.abs(x1 - x0),
      rh = vx ? Math.abs(y1 - y0) : lw;
    if (on) FR(x, y, rw, rh, A('g'));
    else SR(x + 1, y + 1, rw - 2, rh - 2, A('r', 0.75), 2);
  }
  // a breaker: a flat slab across its line (upright across a level line, level across the upright bus)
  function slab(x, y, st, ph, up, lab, fs) {
    const sw = up ? 24 : 58,
      sh = up ? 58 : 24,
      bx = x - sw / 2,
      by = y - sh / 2;
    FR(bx - 4, by - 4, sw + 8, sh + 8, '#000');
    const k = { closed: 'a', white: 'w', open: 'r', trip: 'r', lock: 'r', fail: 'r', sync: 'b', start: 'a' }[st],
      solid = st === 'closed' || st === 'white' || st === 'lock' || ((st === 'sync' || st === 'fail') && ph);
    if (solid) FR(bx, by, sw, sh, A(k));
    else SR(bx + 1.5, by + 1.5, sw - 3, sh - 3, A(k, st === 'start' ? 0.7 : 1), 3);
    if (st === 'lock') {
      pen('#000', 3);
      X.beginPath();
      X.moveTo(bx + 4, by + 4);
      X.lineTo(bx + sw - 4, by + sh - 4);
      X.moveTo(bx + sw - 4, by + 4);
      X.lineTo(bx + 4, by + sh - 4);
      X.stroke();
    }
    if (lab)
      T(lab, x, up ? by - 8 : by + sh / 2, FC(fs, 700), A(k, 0.9), up ? 'center' : 'left', up ? 'bottom' : 'middle');
  }
  // a plate: a flat slab with its number in a black square; dark (outline, 停電) when dead
  function plate(x, y, pw, ph, no, en, jp, k, lit, right, word) {
    const by = y - ph / 2,
      c = lit ? '#000' : A(k);
    if (lit) FR(x, by, pw, ph, A(k));
    else {
      FR(x, by, pw, ph, '#000');
      if (k === 'r') stripes(x + 3, by + 3, pw - 6, ph - 6, A('r', 0.18), 8, 0);
      SR(x + 1.5, by + 1.5, pw - 3, ph - 3, A(k), 3);
    }
    const sq = Math.min(ph - 14, pw * 0.24),
      sy = y - sq / 2;
    if (lit) FR(x + 7, sy, sq, sq, '#000');
    else SR(x + 7, sy, sq, sq, A(k), 2);
    TI(no, x + 7 + sq / 2, y + 2, FB((sq * 0.56) / 0.72, 900), A(k), 'center', 'middle', 0.8);
    const tx = x + sq + 18,
      tw = pw - sq - 26,
      ef = Math.min(ph * 0.3, fit(en, z => FB(z, 900), tw, 999, 0.8) * 0.72);
    big(en, tx, by + ph * 0.42, ef, c, 'left', 0.8);
    if (jp) TI(jp, tx, by + ph * 0.79, FM(Math.min(ph * (word ? 0.3 : 0.24), tw * 0.3), 900), c, 'left', 'middle');
    if (right || word)
      T(word || right, x + pw - 10, by + ph * 0.8, FC(Math.min(ph * 0.26, 22), 700), c, 'right', 'middle');
  }
  // the blackout: for a moment the screen is dark but for the word, swapping full and dim
  function blackoutWord(lt, w, h) {
    const on = lt - tAll > 1.2 || flip(lt - tAll, 5),
      e = `BLACKOUT // SECTOR ${pad(lock.no)}`,
      js = Math.min(h * 0.46, w * 0.4);
    TI('停電', w / 2, h * 0.44, FM(js, 900), A('r', on ? 1 : 0.32), 'center', 'middle');
    big(
      e,
      w / 2,
      h * 0.84,
      Math.min(h * 0.07, fit(e, z => FB(z, 900), w * 0.86, 999, 0.8) * 0.72),
      A('r'),
      'center',
      0.8
    );
  }

  return flickered({
    dur: clamp(tAll + (lock ? 3.4 : 2.4), 10, 14),
    draw(lt) {
      once('in', true, () => sfx('stat'));
      once('surge', lt >= tS, () => (sfx('alarm'), sfx('fan')));
      once('trip', lt >= tT, () => sfx('down'));
      once('tie', lt >= tTie, () => chatS('relay'));
      byShed.forEach((s, k) => once('sh' + k, lt >= s.tShed, () => (sfx('relay'), chatS('ratchet'))));
      once('gen', lt >= tE, () => (sfx('servo'), sfx('fan')));
      once('sync', lt >= tSy, () => chatS('stepper'));
      once('gc', lt >= tGc, () => sfx('stamp'));
      once('tc', lt >= tTc, () => chatS('relay'));
      rest.forEach((s, k) => once('rs' + k, lt >= s.tRest, () => (s.lock ? sfx('ng') : chatS('lock'))));
      once('all', lt >= tAll, () => (lock ? sfx('alarm') : sfx('ok')));

      const { w, h, port } = stage();
      if (lock && lt >= tAll && lt < tAll + 1.6) {
        blackoutWord(lt, w, h);
        X.restore();
        return;
      }
      const g = geo(w, h, port),
        ph = flip(lt, 6),
        S = src.map((_, i) => srcAt(i, lt)),
        F = secs.map(s => feederAt(s, lt)),
        tie = tieAt(lt),
        on = i => live(S[i]),
        own = [on(0) || on(1), on(2) || on(3)],
        sec = [own[0] || (live(tie) && own[1]), own[1] || (live(tie) && own[0])],
        lw = g.lw,
        fs = port ? 17 : 15;
      // the bus: two upright sections and the tie between them
      for (const k of [0, 1]) {
        const [a, b] = secY(g, k);
        run(g.bx, a, g.bx, b, sec[k], lw * 1.7);
        T(k ? 'BUS B' : '66kV BUS A', g.bx + lw * 1.4, k ? b : a, FC(fs, 700), A('a'), 'left', k ? 'bottom' : 'top');
      }
      run(g.bx, g.ym - g.gap, g.bx, g.ym + g.gap, live(tie) && (sec[0] || sec[1]), lw);
      slab(g.bx, g.ym, tie === 'open' ? 'trip' : tie, 1, false, '52T', fs);
      // the supplies, two to a section, in from the left
      const sh = rowH(g, 2),
        pw = g.sp[1] - g.sp[0];
      src.forEach((s, i) => {
        const y = rowY(g, i >> 1, i & 1, 2),
          st = S[i],
          up = st !== 'trip' && st !== 'white' ? !s.stby || st !== 'open' : false,
          k = st === 'trip' ? 'r' : st === 'sync' || st === 'start' ? 'b' : 'a';
        run(g.sp[1], y, g.sb, y, up || st === 'white', lw);
        run(g.sb, y, g.bx, y, sec[i >> 1], lw);
        slab(g.sb, y, st, ph, true, `52-${s.no}`, fs);
        const wd = { trip: 'TRIP', open: 'STBY', start: 'START', sync: 'SYNC' }[st];
        plate(g.sp[0], y, pw, sh, String(s.no), s.nm, s.jp, k, st !== 'open', null, null);
        if (wd && (st !== 'sync' || ph)) T(wd, g.sp[0], y - sh / 2 - 6, FC(fs, 700), A(k), 'left', 'bottom');
      });
      // the feeders, out to the right to the sectors
      const fh = rowH(g, Math.max(nA, nB)),
        fw = g.fp[1] - g.fp[0];
      secs.forEach((s, i) => {
        const b = i < nA ? 0 : 1,
          y = rowY(g, b, b ? i - nA : i, b ? nB : nA),
          st = F[i],
          lit = live(st) && sec[b];
        run(g.bx, y, g.fb, y, sec[b], lw);
        run(g.fb, y, g.fp[0], y, lit, lw);
        slab(g.fb, y, st, ph, true, `F${s.no}`, fs);
        const k = !lit ? 'r' : st === 'white' ? 'w' : s.crit ? 'g' : 'a',
          word = lit ? null : st === 'lock' ? 'LOCKOUT' : st === 'fail' ? 'FAIL' : 'SHED',
          jp = lit ? s.kind[1] : st !== 'fail' || ph ? '停電' : '';
        plate(g.fp[0], y, fw, fh, pad(s.no), s.kind[0], jp, k, lit, lit ? `${loadAt(s, lt)} MW` : null, word);
      });
      // the title, the frequency and the status
      cap(
        'POWER GRID',
        `電力系統   MUNICIPAL DISTRIBUTION // SUBSTATION ${pad(sub)} // 66kV`,
        50,
        38,
        28,
        lt >= tAll ? (lock ? 'r' : 'g') : 'a'
      );
      const f = freqAt(lt),
        fk = f < 49.0 ? 'r' : f < 49.8 ? 'b' : lt >= tAll && !lock ? 'g' : 'w',
        rx = g.rx,
        rc = g.rc,
        nh = Math.min(150, fit('00.00', z => FB(z, 900), rc * 0.74, 999, 0.62) * 0.72),
        ny = g.fq + 22 + nh;
      T('SYSTEM FREQUENCY  周波数', rx, g.fq, FC(port ? 22 : 19, 700), A('a'));
      T('Hz', rx + rc, ny, FB(nh * 0.3, 900), A(fk), 'right');
      T(f.toFixed(2), rx + rc - nh * 0.62, ny, FB(nh / 0.72, 900), A(fk), 'right', 'alphabetic', 0.62);
      const tot = secs.reduce((a, s) => a + loadAt(s, lt), 0),
        cp = capAt(lt);
      T(`LOAD ${tot} MW  /  CAPACITY ${cp} MW`, rx, ny + 40, FC(port ? 22 : 19, 700), A(tot > cp ? 'r' : 'a'));
      const b = stampState(lt),
        [en, jp] = stampText(b),
        bh = port ? 116 : 104,
        c = b.inv ? '#000' : A(b.k),
        js = Math.min(
          bh * 0.4,
          fit(jp, z => FM(z, 900), rc - 32, 999)
        ),
        es = Math.min(bh * 0.2, fit(en, z => FB(z, 900), rc - 32, 999, 0.72) * 0.72);
      T('STATUS  系統状態', rx, g.st - 12, FC(port ? 20 : 17, 700), A('a'));
      FR(rx, g.st, rc, bh, b.inv ? A(b.k) : '#000');
      SR(rx + 1.5, g.st + 1.5, rc - 3, bh - 3, A(b.k), 3);
      TI(jp, rx + 16, g.st + bh * 0.36, FM(js, 900), c, 'left', 'middle');
      big(en, rx + 16, g.st + bh * 0.84, es, c, 'left', 0.72);
      X.restore();
    },
  });
});
