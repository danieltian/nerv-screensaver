import { X } from '../core/canvas.js';
import { chance, clamp, flip, hash, mkOnce, pad, pick, quant, ri, rr, shuffle } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, MW, T, TI, fit, fontKey, sz } from '../core/type.js';
import { FR, SR, flickered, lbox } from '../core/draw.js';
import { boardLayer, putBoard } from '../core/layer.js';
import { big, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24,
  qa = t => Math.round(t * 24) * AF,
  NC = 16, // key length in bytes = the message's columns
  NR = 4, // the message's lines
  TRY = 8 * AF,
  GL = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#%&*+=?', // ciphertext and garbage
  hex = v => (v & 255).toString(16).toUpperCase().padStart(2, '0'),
  NBIN = 8, // the frequency strip's bars
  // the system text of 66166 / 10477: bold Courier, its strokes thickened
  CF = s => `700 ${sz(s)}px "Courier New",Courier,monospace`;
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
// a line broken at its spaces into pieces of at most n characters
function wrap(s, n) {
  const out = [];
  let cur = '';
  for (const wd of s.trim().split(' ')) {
    if (cur && cur.length + 1 + wd.length > n) {
      out.push(cur);
      cur = wd;
    } else cur = cur ? cur + ' ' + wd : wd;
  }
  if (cur) out.push(cur);
  return out;
}

/* Decryption, NERV version: the intercept itself is the screen. The whole message, four lines of sixteen, is a board
   of giant flap cells filling the frame (eight rows of eight on a tall screen, each line in two halves); over it one
   key search, laid out as a monitor's readouts (the stacked-block bars of 70494 for the frequency analysis).
   - the lines come in one by one as received, each cell a ciphertext character; the key's sixteen bytes are a row of
     hex cells over the board's sixteen columns (two rows of eight on a tall screen), each rolling on twos while it is
     searched; when a byte is found its cell fills green and its whole column, that byte in all four lines, locks
     into the plain text with one white cel, in the original's order;
   - the trials counter, one bar of the key space searched, the frequency strip (its three peaks boxed when the key
     length is fixed), and the status on one slab: RECEIVING, FREQUENCY ANALYSIS, KEY LENGTH 16, SEARCHING;
   - a retry (?v=retry|clean as the original): the guessed columns roll while the full key is checked, then go red
     garbage in every line, KEY REJECTED swapping the slab red and black at 2.5 a second, and the search runs again
     (ATTEMPT 02);
   - the end: DECRYPTED / 解読完了 on the slab (swapping for 1.4 s, then held green); in two cels the board's frames and
     the key search fall away, then the whole message stands as green system text (the bold monospaced lines of
     66166 / 10477), typed a line every twos under a boxed PLAINTEXT 平文, the key and the source in small lines.
   Same random draws, timeline and sounds as the original (cipher.js). */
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
    jc = lt => Math.floor(sTime(lt) * 12);
  function colState(c, lt) {
    const q = col[c];
    if (q.bad && lt >= tA && lt < tC) return lt < tB ? 'try' : 'bad';
    if (lt < q.tTry) return 'wait';
    if (lt < q.tOk) return 'try';
    if (lt < q.tOk + AF) return 'flash';
    return 'ok';
  }
  const attempts = lt => {
    const j = jc(lt);
    return j * 1693 + Math.floor(hash(j * 0.37 + 5) * 1693);
  };

  // ---- what the cells show: a line's ciphertext character, one rolling on twos, garbage for a rejected byte ----
  const ctext = (r, c) => GL[Math.floor(hash(c * 7.7 + r * 3.1 + key[c] * 0.13) * GL.length)],
    roll = (r, c, a2) => GL[Math.floor(hash(a2 * 7.1 + r * 3.3 + c * 1.7) * GL.length)],
    junk = (r, c) => GL[Math.floor(hash(c * 3.7 + r * 5.3 + 11) * GL.length)];
  // the search: the key space searched (the original's three MAGI's shares, averaged), the bytes found
  const fAvg = (fin[0] + fin[1] + fin[2]) / 3,
    searched = lt => fAvg * (sTime(quant(lt, 12)) / sTot) ** 0.9,
    found = lt => (lt >= tEnd ? NC : col.reduce((a, q, c) => a + (/ok|flash/.test(colState(c, lt)) ? 1 : 0), 0));
  // the frequency strip: the ciphertext's bytes in eight bins, three of them the peaks that give the key length
  const bins = Array.from({ length: NBIN }, (_, i) => 0.2 + 0.45 * hash(i * 3.7 + key[0]) ** 2),
    peak = new Set(pk.map(b => b >> 2));
  pk.forEach((b, i) => (bins[b >> 2] = 0.84 + i * 0.06));
  // the status: its words, its colour, solid or outlined
  function status(lt) {
    if (lt >= tEnd) return ['DECRYPTED', '解読完了', 'g', lt - tEnd > 1.4 || flip(lt - tEnd, 5)];
    if (retry && lt >= tC) return ['ATTEMPT 02', '再探索', 'a', false];
    if (retry && lt >= tB) return ['KEY REJECTED', '鍵不一致', 'r', flip(lt - tB, 5)];
    if (retry && lt >= tA) return ['VERIFYING KEY', '照合中', 'b', false];
    if (lt >= tS0) return ['SEARCHING', '鍵探索中', 'a', false];
    if (lt >= tKL) return [`KEY LENGTH ${NC}`, '鍵長確定', 'g', true];
    if (lt >= tRx) return ['FREQUENCY ANALYSIS', '頻度解析', 'a', false];
    return ['RECEIVING', '受信中', 'a', false];
  }

  // ---- layout: the title and the slab, the search's readouts, the key row, the board under it; and the message
  // as it is set at the end ----
  let gk = '',
    G = null;
  function geo(w, h, port) {
    const key_ = `${w}x${h}`;
    if (key_ === gk) return G;
    gk = key_;
    const short = h < 1500,
      M = port ? 40 : 48;
    let g;
    if (!port) {
      const SW = Math.min(560, w * 0.36),
        FQW = clamp(w * 0.24, 300, 440);
      g = {
        slab: [M, 92, SW, 100],
        tr: [M + SW + 40, 92, w - M - FQW - 40, 46], // the trials and the bar: x0, y, x1, the counter's height
        fq: [w - M - FQW, 88, w - M, 170],
        kl: 278, // the key row's caption
        kr: { y: 290, h: 50 },
        bd: { y0: 356, y1: 868, rows: 4, cols: 16 },
        info: [M + SW + 40, 116], // the end's small lines, right of the slab
        mt: 244, // the PLAINTEXT box
        mb: 866,
      };
    } else if (!short)
      g = {
        slab: [M, 124, w - 2 * M, 110],
        tr: [M, 270, w / 2 - 20, 52],
        fq: [w / 2 + 20, 262, w - M, 200],
        kl: 520,
        kr: { y: 532, h: 54 },
        bd: { y0: 666, y1: h - 50, rows: 8, cols: 8 },
        info: [M, 290],
        mt: 410,
        mb: h - 60,
      };
    else
      g = {
        slab: [M, 100, w - 2 * M, 84],
        tr: [M, 206, w / 2 - 20, 38],
        fq: [w / 2 + 20, 200, w - M, 150],
        kl: 386,
        kr: { y: 396, h: 40 },
        bd: { y0: 494, y1: h - 40, rows: 8, cols: 8 },
        info: [M, 222],
        mt: 318,
        mb: h - 50,
      };
    Object.assign(g, { port, short, w, h, M, ty: port ? 44 : 28 });
    const { bd } = g;
    bd.pw = (w - 2 * M) / bd.cols;
    bd.rh = (bd.y1 - bd.y0) / bd.rows;
    bd.ch = Math.min(bd.rh * 0.62, 150);
    bd.sx = Math.min(0.66, (bd.pw * 0.8) / (MW('W', FB(bd.ch / 0.72, 900)) || 1));
    // the message: its four lines; on a tall screen broken at their spaces instead, if that sets them bigger
    const aw = w - 2 * M,
      top = g.mt + 56,
      ah = g.mb - top,
      setAs = groups => {
        const n = Math.max(...groups.flat().map(s => s.length)),
          nv = groups.flat().length,
          gap = nv > groups.length ? 0.5 : 0, // a half line between the message's lines once they are broken
          fs = Math.min(150, aw / (n * 0.6), ah / ((nv + (groups.length - 1) * gap) * 1.14));
        return { groups, fs, gap };
      };
    let m = setAs(msg.map(s => [s.trimEnd()]));
    if (port) {
      const b = setAs(msg.map(s => wrap(s, 11)));
      if (b.fs > m.fs) m = b;
    }
    // the lines spread over the room left, up to one and a half lines apart
    const nv = m.groups.flat().length,
      lp = clamp(ah / (nv + (m.groups.length - 1) * m.gap), m.fs * 1.14, m.fs * 1.5),
      lines = [];
    let y = top + m.fs * 0.8;
    for (const gr of m.groups) {
      for (const s of gr) {
        lines.push({ s, y });
        y += lp;
      }
      y += lp * m.gap;
    }
    g.msg = { fs: m.fs, lines };
    return (G = g);
  }
  // where a key byte's cell and a message character's cell are: the board's sixteen columns, or eight on a tall
  // screen with each line in two rows
  const keyAt = (g, c) => [g.M + (c % g.bd.cols) * g.bd.pw, g.kr.y + Math.floor(c / g.bd.cols) * (g.kr.h + 6)];
  const cellAt = (g, r, c) => {
    const { bd } = g,
      row = g.port ? 2 * r + (c >> 3) : r;
    return [g.M + (c % bd.cols) * bd.pw, bd.y0 + row * bd.rh];
  };

  // ---- the board's still parts, one picture: the cells' frames, the key row's, its caption ----
  const board = {};
  function frames(g) {
    return boardLayer(board, g.w, g.h, `${g.w}x${g.h}|${E.id}|${fontKey()}`, () => {
      const { bd, kr } = g;
      for (let c = 0; c < NC; c++) {
        const [x, y] = keyAt(g, c);
        SR(x + 4, y + 1.5, bd.pw - 8, kr.h - 3, A('a', 0.7), 2.5);
        for (let r = 0; r < NR; r++) {
          const [cx, cy] = cellAt(g, r, c);
          SR(cx + 4, cy + 4, bd.pw - 8, bd.rh - 8, A('a', 0.45), 2);
        }
      }
      T(
        `KEY 鍵  ${NC} BYTES, REPEATING   //   INTERCEPT 傍受電文  ${NR} LINES × ${NC}`,
        g.M,
        g.kl,
        FB(15 / 0.72, 900),
        A('a'),
        'left',
        'alphabetic',
        0.86
      );
    });
  }

  // ---- the title, and the status on its slab ----
  function title(g) {
    // the caption beside the title, or under it where it does not fit
    const fs = g.port ? 28 : 26,
      bw = lbox('DECRYPTION', g.M, g.ty, fs, 'a', false, 'left', null),
      s = `暗号解読  //  INTERCEPT ${pad(Math.round(+fq * 10) % 100)}  //  SOURCE ${src}  //  ${fq} MHz`,
      f = FC(17, 700),
      by = g.M + bw + 18 + MW(s, f) < g.w - g.M;
    T(s, by ? g.M + bw + 18 : g.M, by ? g.ty + fs * 0.98 : g.ty + fs * 1.45 + 24, f, A('a'));
  }
  function slab(g, lt) {
    const [x, y, sw, sh] = g.slab,
      [en, jp, k, on] = status(lt),
      c = A(k),
      ink = on ? '#000' : c;
    FR(x, y, sw, sh, on ? c : '#000');
    if (!on) SR(x + 2, y + 2, sw - 4, sh - 4, c, 4);
    const jf = FM(sh * 0.34, 900),
      jw = MW(jp, jf),
      eh = Math.min(sh * 0.44, ((sw - jw - 66) / (MW(en, FB(100, 900)) * 0.62)) * 72);
    big(en, x + 22, y + sh / 2 + eh / 2, eh, ink);
    TI(jp, x + sw - 22, y + sh / 2, jf, ink, 'right', 'middle');
  }

  // ---- the search: the trials, the key space searched, the frequency strip ----
  function search(g, lt) {
    const O = A('a'),
      lab = FB(15 / 0.72, 900);
    {
      const [x0, y, x1, ch] = g.tr,
        bl = y + 30 + ch;
      T('TRIALS  試行', x0, y + 15, lab, O, 'left', 'alphabetic', 0.86);
      T(pad(attempts(lt), 7), x0, bl, FB(ch / 0.72, 900), A('b'), 'left', 'alphabetic', 0.8);
      // the key space searched: one bar of 24 blocks, its share at the right
      const p = searched(lt),
        n = 24,
        by = bl + 46,
        bh = g.short ? 24 : 30,
        bw = (x1 - x0) / n,
        lit = Math.round(p * n);
      T(
        x1 - x0 < 380 ? 'KEY SPACE  鍵空間' : 'KEY SPACE SEARCHED  鍵空間',
        x0,
        bl + 34,
        lab,
        O,
        'left',
        'alphabetic',
        0.86
      );
      T((p * 100).toFixed(1) + '%', x1, bl + 34, lab, A('b'), 'right', 'alphabetic', 0.86);
      for (let j = 0; j < n; j++) FR(x0 + j * bw + 1.5, by, bw - 3, bh, j < lit ? A('b') : A('a', 0.22));
    }
    {
      const [x0, y0, x1, fh] = g.fq,
        grow = clamp((lt - tRx) / Math.max(AF, tKL - tRx), 0, 1),
        kl = lt >= tKL,
        lf = 26, // the bins' boxes
        sc = 34, // the scale's width
        bw = (x1 - x0 - sc - (NBIN - 1) * 8) / NBIN,
        nb = fh < 180 ? 5 : 6,
        top = y0 + 26,
        bh = (fh - 26 - lf - 8) / nb,
        narrow = x1 - x0 < 320;
      T(narrow ? 'FREQ  頻度' : 'FREQUENCY  頻度解析', x0, y0 + 15, lab, O, 'left', 'alphabetic', 0.86);
      if (kl) {
        const s = narrow ? `LENGTH ${NC}` : `KEY LENGTH ${NC}`,
          kw = MW(s, lab) * 0.86 + 16;
        FR(x1 - kw, y0, kw, 21, A('g'));
        T(s, x1 - 8, y0 + 16, lab, '#000', 'right', 'alphabetic', 0.86);
      }
      FR(x0 + sc - 6, top, 3, nb * bh, O);
      for (let j = 0; j <= nb; j++) FR(x0 + sc - (j % 3 ? 12 : 18), top + j * bh - 1, j % 3 ? 6 : 12, 2, O);
      for (let b = 0; b < NBIN; b++) {
        const x = x0 + sc + b * (bw + 8),
          n = Math.round(bins[b] * nb * (lt < tRx ? 0 : grow)),
          pkb = kl && peak.has(b),
          by = top + nb * bh + 6;
        for (let j = 0; j < n; j++) FR(x, top + (nb - 1 - j) * bh + 2, bw, bh - 5, A('g'));
        if (pkb) FR(x, by, bw, lf, O);
        else SR(x + 1, by + 1, bw - 2, lf - 2, O, 2);
        T(
          bw < 30 ? hex(b * 32)[0] : hex(b * 32),
          x + bw / 2,
          by + lf / 2 + 1,
          lab,
          pkb ? '#000' : O,
          'center',
          'middle',
          0.86
        );
      }
    }
  }

  // ---- the key row: a byte's cell rolls while it is searched, fills green when it is found, red when rejected ----
  function keyRow(g, lt, a2) {
    const { bd, kr } = g,
      f = FB((kr.h * 0.5) / 0.72, 900);
    for (let c = 0; c < NC; c++) {
      const [x, y] = keyAt(g, c),
        st = lt >= tEnd ? 'ok' : lt < tS0 ? 'idle' : colState(c, lt),
        mid = x + bd.pw / 2,
        cy = y + kr.h / 2 + 1;
      let s = hex(key[c]),
        k = '#000';
      if (st === 'ok' || st === 'flash') FR(x + 4, y + 1.5, bd.pw - 8, kr.h - 3, A(st === 'ok' ? 'g' : 'w'));
      else if (st === 'try') ((s = hex(Math.floor(hash(a2 * 5.3 + c * 9.1) * 256))), (k = A('b')));
      else if (st === 'bad') ((s = hex(Math.floor(hash(c * 2.9 + 4) * 256))), (k = A('r')));
      else ((s = '--'), (k = A('a', 0.55)));
      T(s, mid, cy, f, k, 'center', 'middle', 0.86);
    }
    const n = found(lt);
    T(
      `FOUND ${pad(n)}/${NC}`,
      g.w - g.M,
      g.kl,
      FB(15 / 0.72, 900),
      A(n === NC ? 'g' : 'b'),
      'right',
      'alphabetic',
      0.86
    );
  }

  // ---- the board: each line's characters giant in their cells ----
  function cells(g, lt, a2, af) {
    const { bd } = g,
      done = lt >= tEnd;
    for (let r = 0; r < NR; r++) {
      if (af < 4 + r * 4) continue; // the line not yet received
      for (let c = 0; c < NC; c++) {
        const [x, y] = cellAt(g, r, c),
          st = done ? 'ok' : colState(c, lt),
          mid = x + bd.pw / 2,
          bl = y + bd.rh / 2 + bd.ch / 2;
        let s = ctext(r, c),
          k = A('a');
        if (st === 'try') ((s = roll(r, c, a2)), (k = A('b')));
        else if (st === 'flash') {
          FR(x + 6, y + 6, bd.pw - 12, bd.rh - 12, A('w'));
          ((s = msg[r][c]), (k = '#000'));
        } else if (st === 'ok') ((s = msg[r][c]), (k = A('g')));
        else if (st === 'bad') ((s = junk(r, c)), (k = A('r')));
        if (s === ' ') FR(mid - bd.pw * 0.2, bl - 6, bd.pw * 0.4, 6, k);
        else big(s, mid, bl, bd.ch, k, 'center', bd.sx);
      }
    }
  }

  // ---- the end: the whole message as green system text, a line every twos, the key and source over it ----
  function message(g, lt) {
    const t = lt - tEnd - 10 * AF,
      { fs, lines } = g.msg,
      n = Math.min(lines.length, Math.floor(t / (2 * AF)) + 1),
      G_ = A('g'),
      inf = Math.min(20, (g.w - g.info[0] - g.M) / 30),
      li = [
        `SOURCE: ${src}   FREQ: ${fq}MHz   ${NR} LINES x ${NC}`,
        `KEY: ${key.map(hex).join(' ')}`,
        `PASS ${retry ? '02' : '01'}   TRIALS: ${pad(attempts(lt), 7)}   END OF MESSAGE`,
      ];
    li.forEach((s, j) =>
      TI(s, g.info[0], g.info[1] + j * inf * 1.5, CF(inf), A('a'), 'left', 'alphabetic', 1, inf * 0.04)
    );
    const bw = lbox('PLAINTEXT', g.M, g.mt, 22, 'g', true, 'left');
    TI('平文', g.M + bw + 12, g.mt + 22 * 0.73, FM(24, 900), G_, 'left', 'middle');
    for (let i = 0; i < n; i++) TI(lines[i].s, g.M, lines[i].y, CF(fs), G_, 'left', 'alphabetic', 1, fs * 0.05);
    // the cursor: after the last line typed
    if (n >= lines.length && flip(lt, 2)) {
      const L = lines[lines.length - 1];
      FR(g.M + L.s.length * fs * 0.6 + fs * 0.12, L.y - fs * 0.62, fs * 0.5, fs * 0.7, G_);
    }
  }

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
        g = geo(w, h, port),
        a2 = Math.floor(af / 2),
        d = lt - tEnd,
        // the end in two cels: the frames and the key search fall away, then the message is set as text
        view = d < 5 * AF ? 0 : d < 10 * AF ? 1 : 2;

      if (view === 0) putBoard(frames(g));
      title(g);
      slab(g, lt);
      if (view === 0) {
        search(g, lt);
        keyRow(g, lt, a2);
      }
      if (view < 2) cells(g, lt, a2, af);
      else message(g, lt);
      X.restore();
    },
  });
});
