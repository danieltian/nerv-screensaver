import { X } from '../core/canvas.js';
import { TAU, chance, clamp, flip, mkOnce, pad, pick, quant, ri, rr, shuffle } from '../core/util.js';
import { A, E } from '../core/era.js';
import { CJK, FB, FC, FM, FV, MW, T, TI, TS, fontKey } from '../core/type.js';
import { FR, SR, flickered, lbox } from '../core/draw.js';
import { big, cap, pen, stage } from '../core/nerv.js';
import { sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const TW = 1 / 12, // one drawing on twos
  snap = t => Math.round(t * 12) * TW,
  COLS = 46, // print columns (the schedule's, as the original)
  DC = 30; // the sheet's columns: the report condensed to its big lines

// a print line's characters: { ch, col, w } in columns
function cells(s, x2) {
  const out = [];
  let col = 0;
  for (const ch of s) {
    const w = CJK.test(ch) || x2 ? 2 : 1;
    if (ch !== ' ') out.push({ ch, col, w });
    col += w;
  }
  return { cs: out, n: col };
}
const colsOf = (s, x2) => cells(s, x2).n;
const center = (s, x2) => ' '.repeat(Math.max(0, Math.floor((COLS - colsOf(s, x2)) / 2 / (x2 ? 2 : 1)))) + s;

/* the sheet's line for a print line: its fields (runs of two spaces or more split them) cut down to what reads
   big, kana and kanji two columns wide */
const colW = s => colsOf(s, false),
  cutTo = (s, n) => {
    let o = '';
    for (const ch of s) {
      if (colW(o + ch) > n) break;
      o += ch;
    }
    return o;
  },
  shorter = s =>
    s
      .replace('REPORT NO. ', 'REPORT ')
      .replace(/^ORIGIN /, '')
      .replace('DATE ', '')
      .replace('TIME ', '');
function sheetLines(LINES) {
  const D = LINES.map(l => {
    const t = l.s.trim();
    if (!t) return { kind: 'blank' };
    if (/^=+$/.test(t)) return { kind: 'rule', dbl: true };
    if (/^-+$/.test(t)) return { kind: 'rule', dbl: false };
    // a section's heading: its name and kanji, without the number
    if (/^SEC\.\d/.test(t)) return { kind: 'text', f: t.split(/\s{2,}/).slice(1), sec: true };
    return { kind: 'text', f: shorter(t).split(/\s{2,}/), cen: l.s[0] === ' ' };
  });
  // a table (a run of lines of three fields or more): its first column padded, its second set right
  const tab = d => d.kind === 'text' && !d.sec && !d.cen && d.f.length >= 3;
  for (let i = 0; i < D.length;) {
    if (!tab(D[i])) {
      i++;
      continue;
    }
    let j = i;
    while (j < D.length && tab(D[j])) j++;
    const run = D.slice(i, j),
      w0 = Math.max(...run.map(d => d.f[0].length)),
      w1 = Math.max(...run.map(d => d.f[1].length));
    for (const d of run) d.al = [w0, w1];
    i = j;
  }
  for (const d of D) {
    if (d.kind === 'rule') Object.assign(d, { x0: 0, n: DC, cs: [] });
    if (d.kind !== 'text') continue;
    const f = d.f,
      z = f[f.length - 1],
      o = [];
    if (d.al) o.push(f[0].padEnd(d.al[0]) + '  ' + f[1].padStart(d.al[1]) + '  ' + z);
    o.push(f.join('  '), f.join(' '));
    if (f.length > 3) o.push([f[0], f[1], z].join(' '));
    if (f.length > 1) o.push(f[0] + '  ' + z);
    o.push(f[0]);
    const s = o.find(v => colW(v) <= DC) ?? cutTo(f[0], DC),
      c = cells(s, false);
    Object.assign(d, { s, cs: c.cs, n: c.n, x0: d.cen ? Math.floor((DC - c.n) / 2) : 0, plain: !CJK.test(s) });
  }
  return D;
}

/* Teleprinter, NERV version: the orange data sheet (7729 / 8077 MULTINOMINAL ANALYSIS: flat orange sheets with
   black type), as one huge sheet of tractor-feed paper running the screen's height beside a giant job number.
   - the MAGI report prints in big black dot-matrix type, about ten lines on the sheet: each line the original's,
     cut down to its first, second and last fields (the tables kept in columns); the rules print as fat black bars,
     and the lines the original inks red (titles, HIGH, CONTACT, REJECT, the errors) as black bars with orange type;
   - the print head, a black slab, steps along the line on twos (alternate lines right to left, as the
     bidirectional head does); at each line feed the paper steps up a line in two held drawings; a column of
     sprocket holes runs down each edge with the paper, a perforation crosses it at each page break, and at the
     end the form feed runs the page up to its perforation;
   - beside the sheet the job number giant, the line count, and the printer's state boxed (RECEIVING, PRINTING,
     FORM FEED, then END OF REPORT / 出力終了 in green);
   - a paper jam (?v=jam|clean) stops the head red and puts a red PAPER JAM / 紙詰まり card over the sheet, on and
     off 2.5 times a second, until the feed is restored.
   Same random draws, timeline and sounds as the original (teletype.js). */
EVN('teletype', { tv: 1.3, eoe: 1.0, rb: 0.9 }, 'plan', () => {
  // ---- the original's setup, copied as it is (the slider replays the same random state) ----
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    jam = pin === 'jam' || (pin !== 'clean' && chance(0.4)),
    job = ri(120, 980),
    jobS = `${pad(job, 4)}-${pick(['A', 'B', 'C', 'D'])}${ri(1, 9)}`,
    term = `${pad(ri(1, 12))}${pick(['A', 'B', 'C'])}`,
    lp = `LP-${pad(ri(2, 9))}`,
    tod = ri(8, 21) * 3600 + ri(0, 59) * 60 + ri(0, 59), // time of day when the showing starts
    hms = s => `${pad(Math.floor(s / 3600) % 24)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;

  /* ---------- the report ---------- */
  const ln = (s, ink = 'w', x2 = false) => ({ s, ink, x2 }),
    sg = v => (v >= 0 ? '+' : '-') + Math.abs(v).toFixed(1),
    SECS = {
      power: k => {
        const r = [ln(`SEC.${k}  POWER DISTRIBUTION  電力配分`), ln('BLOCK     LOAD MW    RATED    DIFF  STATUS')];
        for (let i = 0; i < ri(3, 5); i++) {
          const rated = ri(8, 14) * 100,
            ld = rated + rr(-60, 40),
            hi = ld - rated > 25;
          r.push(
            ln(
              `${('A-' + pad(i + 1)).padEnd(8)}${ld.toFixed(1).padStart(9)}${String(rated).padStart(9)}${sg(ld - rated).padStart(8)}  ${hi ? 'HIGH' : ld - rated < -45 ? 'LOW' : 'NORMAL'}`,
              hi ? 'r' : 'w'
            )
          );
        }
        return r;
      },
      coolant: k => {
        const r = [ln(`SEC.${k}  COOLANT LOOPS  冷却系統`), ln('LOOP    TEMP C   FLOW L/S   PRESS   STATUS')];
        for (let i = 0; i < ri(3, 5); i++) {
          const tc = rr(18, 46),
            hot = tc > 41;
          r.push(
            ln(
              `${('C-' + pad(i + 1)).padEnd(6)}${tc.toFixed(1).padStart(8)}${rr(120, 980).toFixed(0).padStart(11)}${rr(2, 9).toFixed(2).padStart(9)}   ${hot ? 'CHECK' : 'NORMAL'}`,
              hot ? 'r' : 'w'
            )
          );
        }
        return r;
      },
      magi: k => {
        const rej = ri(0, 3),
          v = i => (i === rej ? 'REJECT' : 'APPROVE'),
          r = [ln(`SEC.${k}  MAGI DELIBERATION  審議記録`), ln('UNIT           VOTE      CONF   LATENCY')];
        ['MELCHIOR-1', 'BALTHASAR-2', 'CASPER-3'].forEach((u, i) =>
          r.push(
            ln(
              `${u.padEnd(15)}${v(i).padEnd(9)}${(i === rej ? rr(0.2, 0.5) : rr(0.9, 0.99)).toFixed(3).padStart(5)}${(rr(2, 9) / 1000).toFixed(3).padStart(9)}s`,
              i === rej ? 'r' : 'w'
            )
          )
        );
        r.push(ln(rej < 3 ? 'RESULT   2-1   MOTION CARRIED' : 'RESULT   3-0   UNANIMOUS'));
        return r;
      },
      sensor: k => {
        const r = [ln(`SEC.${k}  SENSOR SWEEP  観測記録`), ln('SECT    BEARING   RANGE KM    RETURN')];
        for (let i = 0; i < ri(3, 5); i++) {
          const hit = chance(0.2);
          r.push(
            ln(
              `${('S-' + pad(ri(1, 36))).padEnd(6)}${rr(0, 359.9).toFixed(1).padStart(9)}${rr(0.5, 40).toFixed(2).padStart(11)}    ${hit ? 'CONTACT' : 'NEGATIVE'}`,
              hit ? 'r' : 'w'
            )
          );
        }
        return r;
      },
      errors: k => {
        const r = [ln(`SEC.${k}  ERROR LOG  異常記録`), ln('TIME      CODE     UNIT     MESSAGE')],
          M = ['RIBBON LOW', 'PARITY ERR', 'RETRY OK', 'LINK DROP', 'CRC FAIL', 'TIMEOUT', 'BUFFER OVF'];
        let s = tod - ri(600, 3000);
        for (let i = 0; i < ri(3, 5); i++) {
          s += ri(20, 400);
          const m = pick(M);
          r.push(
            ln(
              `${hms(s)}  E-${ri(256, 4095).toString(16).toUpperCase().padStart(4, '0')}   ${pick(['MAGI-1', 'MAGI-2', 'MAGI-3', lp, 'NET-04'])}   ${m}`,
              m === 'RETRY OK' ? 'w' : 'r'
            )
          );
        }
        return r;
      },
    },
    secs = shuffle(Object.keys(SECS)).slice(0, 2),
    mo = ri(1, 12),
    origin = pick(['MAGI-01 MELCHIOR', 'MAGI-02 BALTHASAR', 'MAGI-03 CASPER']),
    REP = [
      ln(center('MAGI SYSTEM REPORT', true), 'r', true),
      ln(center('定時報告書'), 'r'),
      ln('='.repeat(COLS)),
      ln(`REPORT NO. ${jobS}`.padEnd(36) + 'PAGE 01/01'),
      ln(`DATE 2015.${pad(mo)}.${pad(ri(1, 28))}   TIME ${hms(tod)}   TERM ${term}`),
      ln(`ORIGIN ${origin}`.padEnd(32) + 'CLASS A-1'),
      ln('-'.repeat(COLS)),
      ...SECS[secs[0]](1),
      ln('-'.repeat(COLS)),
      ...SECS[secs[1]](2),
      ln('='.repeat(COLS)),
      ln(center('END OF REPORT', true), 'r', true),
      ln(center('出力終了'), 'r'),
    ];
  // the previous job's tail, already on the paper
  const PRE = [];
  {
    let s = tod - ri(240, 900);
    const pj = pad(job - 1, 4);
    for (let i = 0; i < 58; i++) {
      s += ri(1, 9);
      PRE.push(
        i % 9 === 8
          ? ln(i % 18 === 17 ? '' : '-'.repeat(COLS))
          : ln(
              `${hms(s)}  J-${pj}  SEQ ${pad(i + 40, 4)}  ${pick(['CHK', 'XFR', 'SYN', 'LOG'])}  ${chance(0.1) ? 'RETRY' : 'OK'}`
            )
      );
    }
    PRE.push(
      ln('-'.repeat(COLS)),
      ln(`TOTAL ${ri(180, 900)} RECORDS   ERRORS ${pad(ri(0, 3), 3)}`),
      ln(center(`*** END OF JOB ${pj} ***`), 'r'),
      ln(''),
      ln('')
    );
  }
  const P0 = PRE.length, // the report's first line on the paper
    PL = REP.length + ri(3, 5), // its page
    N = P0 + PL, // the paper after the report's page: the next page
    LINES = [...PRE, ...REP, ...Array.from({ length: PL - REP.length }, () => ln(''))].map(l => ({
      ...l,
      ...cells(l.s, l.x2),
    }));

  // ---- the print schedule (print time), snapped to twos ----
  // each line's speed and the pause after its feed are drawn once; the whole report is then sped up if need be so
  // that the page reaches its perforation by about 9.4 s (the arc stays within 9–14 s, a jam included)
  for (let n = P0; n < N; n++) {
    LINES[n].cps0 = rr(125, 165) * (n - P0 < 2 ? 0.8 : 1);
    LINES[n].gap = n >= P0 + REP.length ? 0 : chance(0.35) ? TW : 0;
  }
  let t = 0;
  for (let pass = 0, sp = 1; pass < 4; pass++) {
    let dir = 1,
      head = 0;
    t = 0.5;
    for (let n = P0; n < N; n++) {
      const l = LINES[n],
        cs = l.cs;
      l.h0 = head;
      if (cs.length) {
        const a = cs[0].col,
          b = cs[cs.length - 1].col + cs[cs.length - 1].w;
        l.dir = dir;
        l.a = a;
        l.b = b;
        l.cps = l.cps0 * sp;
        l.tS = t;
        l.tE = t + snap((b - a) / l.cps + TW * 0.5);
        head = dir > 0 ? b : a;
        dir = -dir;
        t = l.tE;
      } else l.tS = l.tE = t;
      l.tF = t + TW; // the line feed
      t = l.tF + l.gap;
    }
    if (t <= 9.4) break;
    sp *= (t - 3) / (9.4 - 3); // about 3 s of the schedule are feeds and pauses
  }
  const tDone = t; // the page is at its perforation
  // the jam: part way through a long row in the middle of the report
  let tJ = 1e9,
    JH = 0;
  if (jam) {
    const cand = [];
    for (let n = P0 + 8; n < P0 + REP.length - 4; n++) if (LINES[n].b - LINES[n].a >= 28) cand.push(n);
    const l = LINES[cand.length ? pick(cand) : P0 + 9];
    tJ = snap(l.tS + (l.tE - l.tS) * rr(0.35, 0.6));
    JH = snap(rr(1.4, 1.8));
  }
  const tR = tJ + JH,
    pt = lt => (lt < tJ ? lt : lt < tR ? tJ : lt - JH),
    tAll = tDone + JH + TW,
    jammed = lt => lt >= tJ && lt < tR,
    totalChars = LINES.slice(P0, P0 + REP.length).reduce((a, l) => a + l.cs.length, 0);
  // the paper and head at print time q
  function at(q) {
    let fed = P0;
    while (fed < N && LINES[fed].tF <= q) fed++;
    let col = 0,
      k = 0,
      busy = false;
    if (fed < N) {
      const l = LINES[fed];
      if (!l.cs.length || q < l.tS) col = l.h0;
      else if (q >= l.tE) col = l.dir > 0 ? l.b : l.a;
      else {
        k = Math.floor((q - l.tS) * l.cps);
        col = l.dir > 0 ? Math.min(l.b, l.a + k) : Math.max(l.a, l.b - k);
        busy = true;
      }
    }
    let printed = 0;
    for (let n = P0; n < Math.min(fed + 1, P0 + REP.length); n++) {
      const l = LINES[n];
      printed += n < fed || q >= l.tE ? l.cs.length : busy && n === fed ? l.cs.filter(c => shows(l, c, col)).length : 0;
    }
    return { fed, col, busy, printed };
  }
  // is this character on the paper yet, with the head at col
  const shows = (l, c, col) => (l.dir > 0 ? c.col < col : c.col >= col);
  const complete = (n, q) => n < P0 || n >= N || q >= LINES[n].tE;
  void [term, totalChars, complete];

  /* ---------- sound: the printer itself, mechanical only (as the original) ---------- */
  const panOf = col => (col / COLS - 0.5) * 0.8;
  function printSound(l, q0, col0) {
    const tau0 = Math.max(0, q0 - l.tS),
      d = Math.max(0.03, l.tE - l.tS - tau0),
      span = [];
    for (const c of l.cs) {
      const a = (l.dir > 0 ? c.col - l.a : l.b - c.col - c.w) / l.cps - tau0,
        b = a + c.w / l.cps;
      if (b > 0) span.push([Math.max(0, a), b]);
    }
    span.sort((x, y) => x[0] - y[0]);
    const runs = [];
    for (const r of span) {
      const last = runs[runs.length - 1];
      if (last && r[0] - last[1] < 0.3 / l.cps) last[1] = Math.max(last[1], r[1]);
      else runs.push(r);
    }
    sfx('printLine', d, l.cps, runs, panOf(col0), panOf(l.dir > 0 ? l.b : l.a));
  }
  function bandState(lt, q) {
    if (lt >= tAll) return { mode: 'fin', inv: lt - tAll > 1.2 || flip(lt - tAll, 5), k: 'g' };
    if (jammed(lt)) return { mode: 'jam', inv: flip(lt - tJ, 5), k: 'r' };
    if (jam && lt >= tR && lt < tR + 0.9) return { mode: 'resume', inv: false, k: 'b' };
    if (q >= LINES[P0 + REP.length - 1].tF) return { mode: 'ff', inv: false, k: 'g' };
    return { mode: q < LINES[P0].tS ? 'wait' : 'print', inv: false, k: 'g' };
  }
  const SM = {
    wait: ['RECEIVING', '受信中'],
    print: ['PRINTING', '印字中'],
    resume: ['FEED RESTORED', '印字再開'],
    ff: ['FORM FEED', '改頁'],
    jam: ['PAPER JAM', '紙詰まり'],
    fin: ['END OF REPORT', '出力終了'],
  };

  /* ---------- the sheet ---------- */
  const D = sheetLines(LINES);
  // where the head rests once line n is printed (the end it finished at), in the sheet's columns
  const REST = [];
  {
    let r = 0;
    for (let n = 0; n < N; n++) {
      const l = LINES[n],
        d = D[n];
      if (n >= P0 && l.cs.length) r = l.dir > 0 ? d.x0 + d.n : d.x0;
      REST.push(r);
    }
  }
  // the head's column on the sheet while line n prints, its print column at col
  function headOn(n, col) {
    const l = LINES[n],
      d = D[n],
      u = clamp((l.dir > 0 ? col - l.a : l.b - col) / Math.max(1, l.b - l.a), 0, 1);
    return d.x0 + (l.dir > 0 ? u : 1 - u) * d.n;
  }
  // the head at print time q: its column and which way it runs
  function headAt(q, s) {
    const n = Math.min(s.fed, N - 1),
      l = LINES[n];
    if (s.fed < N && l.cs.length && q >= l.tS) return [q >= l.tE ? REST[n] : headOn(n, s.col), l.dir];
    let k = n - (s.fed < N ? 1 : 0);
    while (k > P0 && !LINES[k].cs.length) k--;
    return [k >= P0 ? REST[k] : 0, k >= P0 ? LINES[k].dir : 1];
  }

  // the face's advance and cap height at size 100, measured once a font state
  const met = new Map(),
    metOf = () => {
      const k = E.id + '|' + fontKey();
      if (!met.has(k)) {
        X.font = FV(100);
        met.set(k, [MW('M'.repeat(20), FV(100)) / 20, X.measureText('M').actualBoundingBoxAscent || 70]);
      }
      return met.get(k);
    },
    fitK = new Map(),
    fitJ = (s, mw, mh) => {
      const k = s + '|' + mw + '|' + mh + '|' + E.id + '|' + fontKey();
      if (!fitK.has(k)) fitK.set(k, Math.min(mh, (mh * mw) / Math.max(1, MW(s, FB(mh / 0.72, 900)) * 0.62)));
      return fitK.get(k);
    };

  // ---- layout: the sheet down the left (in portrait under the job number), its columns and line pitch ----
  function geo(w, h, port) {
    let o;
    if (!port) {
      const rw = clamp(w * 0.3, 340, 520),
        sw = Math.min(w - rw - 90, 1240);
      o = { sx0: 40, sx1: 40 + sw, top: 0, yH: h - clamp(h * 0.22, 160, 240) };
      o.strip = clamp(sw * 0.055, 40, 62);
      o.cx = o.sx1 + 50;
      o.cw2 = w - 50 - o.cx;
    } else {
      const top = clamp(h * 0.29, 420, 600);
      o = { sx0: 24, sx1: w - 24, top, yH: h - clamp(h * 0.13, 170, 280), strip: 46 };
      o.jh = clamp(top - 270, 140, 270);
    }
    const tp = o.strip * 0.6,
      cw = (o.sx1 - o.sx0 - 2 * o.strip - 2 * tp) / DC,
      lh = clamp(cw * (port ? 2.9 : 2.3), 62, 96);
    return {
      ...o,
      port,
      tx0: o.sx0 + o.strip + tp,
      cw,
      lh,
      ch: Math.min(lh * (port ? 0.42 : 0.48), cw * 1.3),
      hr: Math.min(o.strip * 0.22, lh * 0.18),
    };
  }

  return flickered({
    dur: tAll + 2.3,
    draw(lt) {
      const q = quant(pt(lt), 12),
        s = at(q);
      once('in', true, () => sfx('headHome'));
      if (s.busy && !jammed(lt))
        once('p' + s.fed + (lt >= tR ? 'r' : ''), true, () => printSound(LINES[s.fed], pt(lt), s.col));
      if (s.fed < P0 + REP.length && q >= LINES[s.fed].tE && !jammed(lt))
        once('f' + s.fed, true, () => sfx('lineFeed'));
      once('ff', q >= LINES[P0 + REP.length - 1].tF, () => sfx('formFeed'));
      if (jam) {
        once('jam', lt >= tJ, () => sfx('printJam'));
        once('res', lt >= tR, () => sfx('printOnline'));
      }
      once('all', lt >= tAll, () => sfx('printOnline'));

      const { w, h, port } = stage(),
        g = geo(w, h, port),
        { cw, lh, ch, tx0, sx0, sx1, top } = g,
        [adv100, asc100] = metOf(),
        fs = (100 * ch) / asc100,
        sx = cw / ((adv100 * fs) / 100),
        f = FV(fs),
        lw = ch * 0.09,
        jm = jammed(lt),
        fed = s.fed,
        O = A('a'),
        // the feed steps the paper a line in two drawings: the first cel after it holds it short of the line
        mid = fed > P0 && fed <= N && q - LINES[fed - 1].tF < TW / 2,
        pos = fed - (mid ? 0.45 : 0),
        yOf = n => g.yH - (pos - n) * lh,
        k0 = Math.floor(pos - (g.yH - top) / lh) - 1,
        k1 = Math.ceil(pos + (h - g.yH) / lh) + 1;

      // ---- the sheet: flat orange, its sprocket holes and perforations moving with it ----
      X.save();
      X.beginPath();
      X.rect(sx0, top, sx1 - sx0, h - top);
      X.clip();
      FR(sx0, top, sx1 - sx0, h - top, O);
      X.fillStyle = '#000';
      X.beginPath();
      for (let k = k0; k <= k1; k++) {
        const y = yOf(k) - ch * 0.5;
        for (const x of [sx0 + g.strip / 2, sx1 - g.strip / 2]) {
          X.moveTo(x + g.hr, y);
          X.arc(x, y, g.hr, 0, TAU);
        }
      }
      X.fill();
      // the strips' tear lines, and the page breaks (over the report's first line and under its page)
      pen('#000', 4, [12, 10]);
      X.lineDashOffset = -((pos * lh) % 22);
      X.beginPath();
      for (const x of [sx0 + g.strip, sx1 - g.strip]) {
        X.moveTo(x, top);
        X.lineTo(x, h);
      }
      X.stroke();
      X.lineDashOffset = 0;
      pen('#000', 6, [18, 12]);
      X.beginPath();
      for (const n of [P0, N]) {
        const y = yOf(n) - lh / 2 - ch * 0.45;
        if (y > top && y < h) {
          X.moveTo(sx0, y);
          X.lineTo(sx1, y);
        }
      }
      X.stroke();
      X.setLineDash([]);

      // ---- the printed lines ----
      const [hc, hd] = headAt(q, s),
        // a line's characters (all of them, or those the head has passed) at baseline y
        line = (n, y, part) => {
          const d = D[n],
            l = LINES[n];
          if (d.kind === 'blank') return;
          // the extent printed, in columns
          let a = d.x0,
            b = d.x0 + d.n;
          if (part) {
            if (l.dir > 0) b = Math.min(b, hc);
            else a = Math.max(a, hc);
            if (b <= a) return;
          }
          if (d.kind === 'rule') {
            const t = Math.max(6, lh * 0.08);
            for (const yy of d.dbl ? [y - ch * 0.85, y - ch * 0.15 - t] : [y - ch * 0.5 - t / 2])
              FR(tx0 + a * cw, yy, (b - a) * cw, t, '#000');
            return;
          }
          const inv = l.ink === 'r',
            c = inv ? O : '#000';
          if (inv) {
            const pa = part && l.dir < 0 ? a : a - 0.45,
              pb = part && l.dir > 0 ? b : b + 0.45;
            FR(tx0 + pa * cw, y - ch * 1.4, (pb - pa) * cw, ch * 1.85, '#000');
          }
          if (!part && d.plain) {
            TI(d.s, tx0 + d.x0 * cw, y, f, c, 'left', 'alphabetic', sx, lw);
            return;
          }
          for (const k of d.cs) {
            const x = tx0 + (d.x0 + k.col) * cw;
            if (part && (l.dir > 0 ? d.x0 + k.col >= hc : d.x0 + k.col < hc)) continue;
            if (k.w === 2) T(k.ch, x + cw, y + ch * 0.06, FM(Math.min(ch * 1.5, cw * 1.9), 900), c, 'center');
            else TS(k.ch, x, y, f, c, lw, 'left', 'alphabetic', sx);
          }
        };
      for (let n = Math.max(0, k0); n <= Math.min(fed, N - 1); n++) {
        const l = LINES[n],
          printing = n === fed && n >= P0;
        if (!printing || q >= l.tE) line(n, yOf(n), false);
        else if (l.cs.length && q >= l.tS) line(n, yOf(n), true);
      }

      // ---- the head: a black slab on the line (red while the paper is jammed) ----
      if (lt < tAll) {
        const x = tx0 + hc * cw,
          hw = cw * 1.35;
        FR(hd > 0 ? x - cw * 0.12 : x - hw + cw * 0.12, g.yH - ch * 1.55, hw, ch * 2.1, jm ? A('r') : '#000');
      }
      // the jam: a red card over the sheet, on and off
      if (jm && flip(lt - tJ, 5)) {
        const cw2 = Math.min((sx1 - sx0) * 0.8, 760),
          chh = Math.min(cw2 * 0.42, 300),
          cx = (sx0 + sx1) / 2,
          cy = top + (g.yH - top) * 0.48;
        FR(cx - cw2 / 2 - 8, cy - chh / 2 - 8, cw2 + 16, chh + 16, '#000');
        FR(cx - cw2 / 2, cy - chh / 2, cw2, chh, A('r'));
        const js = chh * 0.22,
          jw = MW('紙詰まり', FM(js, 900)) + js;
        SR(cx - jw / 2, cy - chh * 0.4, jw, js * 1.5, '#000', 4);
        T('紙詰まり', cx, cy - chh * 0.4 + js * 0.78, FM(js, 900), '#000', 'center', 'middle');
        const es = Math.min(chh * 0.36, fitJ('PAPER JAM', cw2 * 0.86, 999));
        big('PAPER JAM', cx, cy + chh * 0.38, es, '#000', 'center');
      }
      X.restore();

      // ---- beside the sheet: the title, the job number giant, the state and the line count ----
      const b = bandState(lt, q),
        [ben, bjp] = SM[b.mode],
        ln = Math.min(REP.length, Math.max(1, fed - P0 + 1)),
        lc = `LINE ${pad(ln)} / ${pad(REP.length)}`,
        suf = jobS.slice(4);
      if (!port) {
        const cx = g.cx,
          cw2 = g.cw2,
          jh = fitJ(pad(job, 4), cw2, 300);
        cap('TELEPRINTER', `印字出力   ${lp} // TERM ${term}`, cx, 40, 26);
        T('JOB  ジョブ', cx, 236, FC(24, 700), O);
        big(pad(job, 4), cx - 4, 256 + jh, jh, O, 'left', 0.62);
        big(suf, cx, 276 + jh + 84, 84, O, 'left', 0.7);
        const sy = h - 250;
        lbox(ben, cx, sy, 30, b.k, !!b.inv, 'left', '#000');
        T(bjp, cx, sy + 30 * 2.45, FM(26), A(b.k), 'left', 'middle');
        T(lc, cx, h - 46, FB(34 / 0.72, 900), O, 'left', 'alphabetic', 0.7);
      } else {
        const jh = Math.min(g.jh, fitJ(pad(job, 4), w - 300, 999)),
          jb = top - 60,
          jw = MW(pad(job, 4), FB(jh / 0.72, 900)) * 0.62;
        cap('TELEPRINTER', `印字出力   ${lp}`, 50, 46, 26);
        T('JOB  ジョブ', 50, jb - jh - 26, FC(24, 700), O);
        big(pad(job, 4), 46, jb, jh, O, 'left', 0.62);
        big(suf, 50 + jw + 24, jb, Math.min(96, jh * 0.4), O, 'left', 0.7);
        lbox(ben, w - 50, 46, 28, b.k, !!b.inv, 'right', '#000');
        T(bjp, w - 50, 46 + 28 * 2.4, FM(24), A(b.k), 'right', 'middle');
        T(lc, w - 50, jb - jh * 0.55, FB(30 / 0.72, 900), O, 'right', 'alphabetic', 0.7);
      }
      X.restore();
    },
  });
});
