import { X } from '../core/canvas.js';
import { chance, clamp, flip, hash, mkOnce, pad, pick, quant, ri, rr, shuffle } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FM, MW, T } from '../core/type.js';
import { FR, SR, flickered, lbox } from '../core/draw.js';
import { big, cap, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24,
  qa = t => Math.round(t * 24) * AF,
  NC = 16, // key length = columns
  NR = 4,
  TRY = 8 * AF,
  hex = v => (v & 255).toString(16).toUpperCase().padStart(2, '0'),
  GL = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#%&*+=?',
  MASK = 'ENCODED ENCODED '; // the wall's word, sixteen to a line
const MSG = [
  ['RELIEF CONVOY 12', 'ARRIVES GATE C', 'AT 0430 HOURS', 'CONFIRM RECEIPT'],
  ['POWER RESTORED', 'TO SECTOR 7', 'GRID STABLE', 'END MESSAGE'],
  ['SUPPLY TRAIN 04', 'DELAYED 40 MIN', 'REROUTE VIA', 'LINE 3 // OVER'],
  ['HEAVY RAIN OVER', 'LAKE ASHI AFTER', '1800 // SECURE', 'LOOSE EQUIPMENT'],
  ['INSPECTION TEAM', 'DEPARTS 0615', 'ETA HQ 0900', 'NO REPLY NEEDED'],
  ['SHELTER 22', 'RESUPPLY DONE', 'ALL STAFF', 'ACCOUNTED FOR'],
  ['CABLE REPAIR', 'ON ROUTE 1 DONE', 'TRAFFIC OPEN', 'AT 2200 HOURS'],
  ['CHANGE OF SHIFT', 'MOVED TO 0700', 'CAFETERIA OPEN', 'UNTIL 2300'],
];
const MAGI = ['MELCHIOR·1', 'BALTHASAR·2', 'CASPER·3'];

/* Decryption, NERV version: the wall of one repeated word (VANISHED 135877, DELETED 4304).
   - the intercepted message's four lines of sixteen as a wall of giant red ENCODED ENCODED (two rows of eight on
     a tall screen), filling in four bytes a frame as it is received;
   - the key is a repeating one, so each key byte found resolves a whole column: its cells cycle through glyphs on
     twos, lock with one white cel and read the plain text in green; the wall dissolves into the message column by
     column, in the order the bytes are found;
   - a retry (?v=retry|clean as the original): MAGI guesses the rest of the key, the remaining columns run, then
     turn into red slabs of garbage, KEY REJECTED flashes, and they clear back to ENCODED and are searched again;
   - the key's sixteen bytes in a row of boxes under the wall, the three MAGI as boxed labels, the attempt and the
     candidates tried, the status boxed in the top right corner (KEY SEARCH IN PROGRESS … DECRYPTED / 解読完了).
   Same message, timing and sounds as the original (cipher.js). */
EVN('cipher', { tv: 1.1, eoe: 1.4, rb: 1.1 }, 'tension', () => {
  // ---- the original's setup, copied draw for draw (the slider replays the same random state) ----
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    retry = pin === 'retry' || (pin !== 'clean' && chance(0.4)),
    msg = pick(MSG).map(s => s.padEnd(NC, ' ')),
    key = Array.from({ length: NC }, () => ri(0, 255)),
    src = pick(['UNKNOWN', 'UNIDENTIFIED', 'NOT REGISTERED']),
    fq = rr(3.1, 9.9).toFixed(2),
    clk0 = ri(2, 50) * 60 + ri(0, 59),
    tRx = qa(0.9), // received; frequency analysis
    tKL = qa(rr(1.3, 1.45)), // the key length is fixed
    tS0 = qa(rr(1.7, 1.9)), // the search begins
    ord = shuffle([...Array(NC).keys()]),
    col = Array.from({ length: NC }, () => ({})),
    pk = shuffle([...Array(32).keys()]).slice(0, 3), // the original's histogram peaks
    fin = [rr(0.55, 0.9), rr(0.55, 0.9), rr(0.55, 0.9)];
  void pk;
  void clk0;
  let tA = 0,
    tB = 0,
    tC = 0,
    tEnd,
    m = NC;
  if (!retry) {
    const gap = rr(0.4, 0.44);
    ord.forEach((c, k) => {
      col[c].tTry = qa(tS0 + k * gap);
      col[c].tOk = col[c].tTry + TRY;
      col[c].k = k;
    });
    tEnd = qa(Math.max(...col.map(q => q.tOk)) + 0.25);
  } else {
    m = ri(8, 10);
    const gap = rr(0.3, 0.34);
    ord.slice(0, m).forEach((c, k) => {
      col[c].tTry = qa(tS0 + k * gap);
      col[c].tOk = col[c].tTry + TRY;
      col[c].k = k;
    });
    tA = qa(Math.max(...ord.slice(0, m).map(c => col[c].tOk)) + 0.2); // verifying the guessed key
    tB = qa(tA + 0.5); // rejected: garbage in red
    tC = qa(tB + 1.4); // cleared; searching again
    ord.slice(m).forEach((c, k) => {
      col[c].bad = true;
      col[c].tTry = qa(tC + 0.25 + k * 0.36);
      col[c].tOk = col[c].tTry + TRY;
      col[c].k = m + k;
    });
    tEnd = qa(Math.max(...col.map(q => q.tOk)) + 0.25);
  }
  const sTime = lt =>
      retry ? clamp(lt, tS0, tA) - tS0 + Math.max(0, clamp(lt, tC, tEnd) - tC) : clamp(lt, tS0, tEnd) - tS0,
    sTot = sTime(1e9),
    jc = lt => Math.floor(sTime(lt) * 12),
    finder = ord[NC - 1] % 3;
  function colState(c, lt) {
    const q = col[c];
    if (q.bad && lt >= tA && lt < tC) return lt < tB ? 'try' : 'bad';
    if (lt < q.tTry) return 'wait';
    if (lt < q.tOk) return 'try';
    if (lt < q.tOk + AF) return 'flash';
    return 'ok';
  }
  const glyph = (r, c, a2) => GL[Math.floor(hash(a2 * 7.1 + r * 3.3 + c * 1.7) * GL.length)];
  function magiState(i, lt) {
    const q = quant(lt, 12),
      p = fin[i] * (sTime(q) / sTot) ** 0.9;
    if (lt >= tEnd) return { p, w: i === finder ? 'FOUND' : 'AGREE', k: 'g', solid: i === finder };
    if (retry && lt >= tB && lt < tC) return { p, w: 'REJECT', k: 'r', solid: true };
    if (retry && lt >= tA && lt < tB) return { p, w: 'VERIFY', k: 'a', solid: flip(lt, 6) };
    if (lt < tS0) return { p, w: 'STANDBY', k: 'a', solid: false };
    for (const c of ord) {
      const t = col[c].tOk;
      if (lt >= t && lt < t + 8 * AF && col[c].k % 3 === i) return { p, w: 'MATCH', k: 'w', solid: true };
    }
    return { p, w: 'SEARCH', k: 'a', solid: false };
  }
  function bandState(lt) {
    if (lt >= tEnd) return { mode: 'fin', inv: lt - tEnd > 1.4 || flip(lt - tEnd, 5), k: 'g' };
    if (retry && lt >= tC) return { mode: 'retry', k: 'b' };
    if (retry && lt >= tB) return { mode: 'reject', k: 'r', inv: flip(lt - tB, 5) };
    if (retry && lt >= tA) return { mode: 'verify', k: 'a' };
    if (lt >= tS0) return { mode: 'search', k: 'a' };
    if (lt >= tRx) return { mode: 'freq', k: 'a' };
    return { mode: 'rx', k: 'a' };
  }
  const BW = {
    rx: ['RECEIVING TRANSMISSION', '受信中'],
    freq: ['FREQUENCY ANALYSIS', '頻度解析'],
    search: ['KEY SEARCH IN PROGRESS', '鍵探索中'],
    verify: ['VERIFYING FULL KEY', '照合中'],
    reject: ['KEY REJECTED', '鍵不一致'],
    retry: ['RETRY // ATTEMPT 02', '再探索'],
    fin: ['DECRYPTED', '解読完了'],
  };

  return flickered({
    dur: tEnd + 2.5,
    draw(lt) {
      const af = Math.floor(lt * 24);
      once('in', true, () => sfx('stat'));
      for (let r = 0; r < NR; r++) once('h' + r, af >= 4 + r * 4, () => chatS('type'));
      once('freq', lt >= tRx, () => sfx('chatter'));
      once('kl', lt >= tKL, () => chatS('blip', 2400));
      for (const c of ord) {
        once('t' + c, lt >= col[c].tTry, () => chatS('tick'));
        once('o' + c, lt >= col[c].tOk, () => chatS('blip', 1500 + col[c].k * 60));
      }
      if (retry) {
        once('A', lt >= tA, () => sfx('relay'));
        once('B', lt >= tB, () => (sfx('ng'), sfx('alarm')));
        once('C', lt >= tC, () => chatS('chatter'));
      }
      once('end', lt >= tEnd, () => (sfx('stamp'), sfx('ok')));

      const { w, h, port } = stage(),
        M = port ? 40 : 64,
        a2 = Math.floor(af / 2),
        done = lt >= tEnd,
        O = A('a');

      // ---- the corners: the title, the status ----
      cap('DECRYPTION', `暗号解読   INTERCEPT // SOURCE ${src} // ${fq} MHz`, M, port ? 56 : 30, port ? 28 : 24);
      const b = bandState(lt),
        [ben, bjp] = BW[b.mode],
        bfs = port ? 30 : 26,
        bx = port ? M : w - M,
        by = port ? 190 : 30,
        bal = port ? 'left' : 'right';
      lbox(ben, bx, by, bfs, b.k, !!b.inv, bal, '#000');
      T(bjp, bx, by + bfs * 2.3, FM(bfs * 0.8), A(b.k), bal);

      // ---- the wall: sixteen columns of four lines, or eight of eight on a tall screen ----
      const per = port ? 8 : 16,
        rows = NR * (NC / per),
        wx0 = M,
        wx1 = w - M,
        wy0 = port ? 330 : 140,
        wy1 = port ? Math.min(h - 420, 1560) : 720,
        cw = (wx1 - wx0) / per,
        rp = (wy1 - wy0) / rows,
        chh = Math.min(rp * 0.78, cw * 1.4),
        sxw = clamp((cw * 0.98) / chh, 0.55, 1),
        rej = retry && lt >= tB && lt < tC;
      for (let rr2 = 0; rr2 < rows; rr2++) {
        const r = Math.floor(rr2 / (NC / per)),
          c0 = (rr2 % (NC / per)) * per,
          y = wy0 + rr2 * rp + rp / 2 + chh / 2;
        for (let j = 0; j < per; j++) {
          const c = c0 + j,
            x = wx0 + (j + 0.5) * cw,
            shown = af >= 4 + Math.floor((r * NC + c) / 4);
          if (!shown) continue;
          const st = done ? 'ok' : colState(c, lt);
          if (st === 'wait') {
            if (MASK[c] !== ' ') big(MASK[c], x, y, chh, A('r'), 'center', sxw);
          } else if (st === 'try') T(glyph(r, c, a2), x, y, FB(chh / 0.72, 900), A('b'), 'center', 'alphabetic', sxw);
          else if (st === 'flash') {
            FR(x - cw / 2 + 3, y - chh - rp * 0.1, cw - 6, chh + rp * 0.2, A('w'));
            if (msg[r][c] !== ' ') big(msg[r][c], x, y, chh, '#000', 'center', sxw);
          } else if (st === 'bad') {
            FR(x - cw / 2 + 3, y - chh - rp * 0.1, cw - 6, chh + rp * 0.2, rej && !flip(lt - tB, 5) ? '#000' : A('r'));
            big(glyph(r, c, 99), x, y, chh, rej && !flip(lt - tB, 5) ? A('r') : '#000', 'center', sxw);
          } else if (msg[r][c] !== ' ') big(msg[r][c], x, y, chh, A('g'), 'center', sxw);
        }
      }

      // ---- the key: sixteen bytes in boxes under the wall (two rows of eight on a tall screen) ----
      const ky = wy1 + (port ? 40 : 22),
        kh = port ? 48 : 40,
        kfs = port ? 24 : 21;
      T('KEY', wx0, ky - 10, FB(port ? 18 : 15, 900), O);
      T('鍵  ' + NC + ' BYTES // REPEATING', wx1, ky - 10, FB(port ? 18 : 15, 900), O, 'right');
      for (let c = 0; c < NC; c++) {
        const j = c % per,
          x = wx0 + j * cw + 4,
          y = ky + Math.floor(c / per) * (kh + 10),
          st = done ? 'ok' : colState(c, lt),
          kk = st === 'ok' ? 'g' : st === 'flash' ? 'w' : st === 'bad' ? 'r' : st === 'try' ? 'b' : 'a',
          fill = st === 'ok' || st === 'flash' || st === 'bad',
          s =
            st === 'wait'
              ? '--'
              : st === 'try'
                ? hex(hash(a2 * 3.1 + c) * 255)
                : st === 'bad'
                  ? hex(c * 37 + 11)
                  : hex(key[c]);
        if (fill) FR(x, y, cw - 8, kh, A(kk));
        else SR(x + 1, y + 1, cw - 10, kh - 2, A(kk, st === 'wait' ? 0.5 : 1), 2);
        T(s, x + (cw - 8) / 2, y + kh / 2 + 1, FB(kfs, 900), fill ? '#000' : A(kk), 'center', 'middle');
      }

      // ---- the foot: the attempt and the candidates tried; the three MAGI ----
      const fy = port ? h - 70 : 868,
        att = retry && lt >= tC ? '02' : '01';
      const lf = FB(port ? 20 : 17, 900),
        ls = 'ATTEMPT ' + att + '   CANDIDATES';
      T(ls, wx0, fy - (port ? 64 : 0), lf, O);
      T(
        String(jc(lt)).padStart(7, '0'),
        port ? wx0 : wx0 + MW(ls, lf) + 14,
        fy,
        FB((port ? 52 : 30) / 0.72, 900),
        A('b'),
        'left',
        'alphabetic',
        0.7
      );
      const mfs = port ? 20 : 18;
      let mx = wx1;
      for (let i = 2; i >= 0; i--) {
        const s = magiState(i, lt),
          lab = MAGI[i] + '  ' + s.w + '  ' + pad(Math.floor(s.p * 100), 2) + '%';
        if (port) lbox(lab, wx1, fy - (3 - i) * (mfs * 1.45 + 10) + 6, mfs, s.k, s.solid, 'right', '#000');
        else mx -= lbox(lab, mx, fy - mfs * 1.45 + 4, mfs, s.k, s.solid, 'right', '#000') + 12;
      }
      X.restore();
    },
  });
});
