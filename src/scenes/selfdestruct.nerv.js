import { X } from '../core/canvas.js';
import { chance, flip, hash, mkOnce, pad, pick, quant, ri, rr, shuffle, strobe } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, MW, T, TI, fit } from '../core/type.js';
import { FR, SR, flickered, lbox } from '../core/draw.js';
import { big, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

/* Self-destruct, NERV version: the MAGI's flat slabs (5747 / 119694 / 5072), then a giant word card (8875 DANGER,
   3385 ALERT).
   - the vote: the three MAGI as flat slabs round the MAGI hub, straight on, giant Mincho 提訴 and 決議 in the top
     corners between double rules, a code block under 提訴 and the resolution under 決議 (審議中 blinking red, then
     可決 green with the tally). Each slab works through its six conditions (six cells lighting OK / COND / NG) and
     votes: solid green 承認 or red 否決, flashing in; in some showings one dissents and is stamped OVERRULED 2-1;
   - 自爆 承認 / SELF-DESTRUCT AUTHORIZED cuts across the whole screen as a red card (on and off 4 frames, three
     times, then held);
   - the count: the whole screen a red card, boxed 自爆 at the top, the time in giant figures on a black band
     (hundredths on ones), a cell a second, the abort-code box; in the last five seconds the card inverts twice a
     second. It ends as the original does: an abort code is keyed in and the count halts a few seconds short (the
     card goes green under a CANCELLED / 自爆中止 stamp), or it runs out: the zeros blink, one white field, NO SIGNAL.
   Same vote, count, endings and sounds as the original (selfdestruct.js); its ribbon, chevrons and check-list
   table go. */
const AF = 1 / 24,
  MAGI = [
    ['MELCHIOR', '1'],
    ['BALTHASAR', '2'],
    ['CASPER', '3'],
  ],
  COND = [
    ['本部機能', 'HQ FUNCTION'],
    ['職員退避', 'EVACUATION'],
    ['情報保全', 'DATA SECURITY'],
    ['代替手段', 'ALTERNATIVES'],
    ['周辺被害', 'COLLATERAL'],
    ['最終判断', 'FINAL JUDGEMENT'],
  ];
// the slabs round the hub, in hub units: MELCHIOR right, BALTHASAR on top, CASPER left (as the MAGI shot)
const SLAB = [
  [
    [3.4, -0.4],
    [1.5, -0.4],
    [0.75, 0.35],
    [0.75, 1.9],
    [3.4, 1.9],
  ],
  [
    [-1.1, -3.0],
    [1.1, -3.0],
    [1.1, -1.0],
    [0.55, -0.45],
    [-0.55, -0.45],
    [-1.1, -1.0],
  ],
  [
    [-3.4, -0.4],
    [-1.5, -0.4],
    [-0.75, 0.35],
    [-0.75, 1.9],
    [-3.4, 1.9],
  ],
];
// where each slab's name and cells sit (hub units: the name's centre, the cells' row centre and width)
const SLOT = [
  [2.1, 0.42, 1.6, 1.9],
  [0, -2.35, -1.3, 1.7],
  [-2.1, 0.42, 1.6, 1.9],
];

EVN('selfdestruct', { tv: 1, eoe: 1.8, rb: 0.8 }, 'battle', () => {
  // the original's setup, draw for draw (the version slider replays the same random state into either make())
  const once = mkOnce(),
    q = x => Math.round(x * 24) / 24,
    dis = chance(0.45) ? ri(0, 2) : -1, // the MAGI that votes no and is overruled, if any
    yes = [0, 1, 2].map(i => i !== dis),
    rt = shuffle([rr(1.5, 1.9), rr(2.2, 2.6), rr(2.9, 3.4)]).map(q), // when each one votes
    tT = q(Math.max(...rt) + 0.4), // 可決
    tO = q(tT + 0.45), // OVERRULED stamp
    tB = q(tT + (dis >= 0 ? 1.15 : 0.6)), // banner
    tC = q(tB + 1.2), // the count starts
    cancel = chance(0.55),
    N = cancel ? pick([10, 12, 12, 15]) : pick([8, 9, 10]),
    rc = cancel ? q(rr(1.3, 4.6)) : 0, // seconds left when an abort halts it
    tS = tC + N - rc, // halt, or zero
    tW = tS + 0.75, // zero: the white field
    tK = tS - 0.95, // abort code keyed from here
    dur = cancel ? tS + 2.8 : tW + 1.9,
    req = ri(100, 999),
    code = Array.from({ length: 4 }, () => ri(0, 9)).join(''),
    // each cabinet's check-list: when each row resolves, and to what
    rows = [0, 1, 2].map(i =>
      COND.map((_, k) => {
        const t = q(0.5 + ((rt[i] - 0.75) * (k + 0.25 + hash(i * 7.1 + k * 1.3 + req) * 0.6)) / COND.length);
        let v = 'OK';
        if (i === dis && (k === COND.length - 1 || hash(k * 3.7 + req) < 0.4)) v = 'NG';
        else if (hash(k * 5.3 + i * 2.1 + req) < 0.15) v = 'COND';
        return { t, v };
      })
    );
  const blink8 = lt => lt >= 0.4 && Math.floor((lt - 0.4) * 24) % 12 < 8; // 審議中: 8 anime frames on, 4 off

  /* ---------- the vote ---------- */
  function slab(i, mx, my, u, lt) {
    if (lt < (3 + i) * AF) return;
    const voted = lt >= rt[i],
      k = yes[i] ? 'g' : 'r',
      // the vote comes in flashing: solid and outline, 4 anime frames each
      solid = voted && strobe(lt - rt[i], 24, [4, 4, 4, 4]),
      col = voted ? A(k) : A('a'),
      [nx, ny, cy, cw] = SLOT[i],
      ink = solid ? '#000' : col;
    X.beginPath();
    SLAB[i].forEach(([x, y], j) => (j ? X.lineTo(mx + x * u, my + y * u) : X.moveTo(mx + x * u, my + y * u)));
    X.closePath();
    if (solid) {
      X.fillStyle = col;
      X.fill();
    } else {
      pen(col, 3);
      X.stroke();
    }
    const [nm, no] = MAGI[i],
      nf = Math.min(
        u * 0.42,
        fit(nm + '·' + no, z => FB(z, 900), u * cw * 1.08, 999, 0.86)
      );
    TI(nm + '·' + no, mx + nx * u, my + ny * u, FB(nf, 900), ink, 'center', 'middle', 0.86);
    if (voted)
      TI(yes[i] ? '承認' : '否決', mx + nx * u, my + (ny + 0.56) * u, FM(u * 0.36, 900), ink, 'center', 'middle');
    else if (blink8(lt)) TI('審議中', mx + nx * u, my + (ny + 0.55) * u, FM(u * 0.26, 900), A('b'), 'center', 'middle');
    // the six conditions, a cell each, lighting as they resolve
    const n = COND.length,
      cs = (cw * u) / n,
      x0 = mx + nx * u - (cw * u) / 2,
      y0 = my + cy * u - cs * 0.3;
    rows[i].forEach((r, kk) => {
      const x = x0 + kk * cs + 2,
        c = r.v === 'OK' ? 'g' : r.v === 'NG' ? 'r' : 'b';
      if (lt < r.t) SR(x, y0, cs - 4, cs * 0.6, solid ? '#000' : A('a', 0.45), 1.5);
      else FR(x, y0, cs - 4, cs * 0.6, solid ? '#000' : A(c));
    });
    // the dissent, overruled by the majority
    if (i === dis && lt >= tO && strobe(lt - tO, 24, [2, 2, 2, 2])) {
      once('ov', true, () => sfx('relay'));
      const bw = u * 2.6,
        bh = u * 0.95,
        bx = mx + nx * u - bw / 2,
        by = my + (ny + 0.1) * u - bh / 2;
      FR(bx, by, bw, bh, '#000');
      SR(bx, by, bw, bh, A('w'), 3);
      TI('OVERRULED', bx + bw / 2, by + bh * 0.4, FB(bh * 0.36, 900), A('w'), 'center', 'middle', 0.9);
      TI('多数決 2-1', bx + bw / 2, by + bh * 0.76, FM(bh * 0.22, 900), A('w'), 'center', 'middle');
    }
  }
  function vote(w, h, port, lt) {
    const on = lt >= tT,
      u = port ? 118 : 116,
      mx = w / 2,
      my = port ? Math.max(820, h * 0.47) : 610,
      lx = port ? 50 : 60;
    // the giant kanji in the top corners, between double rules
    const corner = (s, x, y, al) => {
      const f = FM(port ? 96 : 104, 900),
        tw = MW(s, f) + 10,
        bx = al === 'right' ? x - tw : x;
      FR(bx, y, tw, 3, A('g'));
      FR(bx, y + 8, tw, 1.5, A('g'));
      TI(s, al === 'right' ? x - 5 : x + 5, y + 16, f, A('a'), al, 'top');
      FR(bx, y + 136, tw, 1.5, A('g'));
      FR(bx, y + 142, tw, 3, A('g'));
    };
    corner('提訴', lx, 40, 'left');
    corner('決議', w - lx, 40, 'right');
    // the code block
    [
      [`CODE : ${req}`, 38],
      ['FILE : MAGI_SYS', 22],
      [`EXTENTION : ${pad((req * 7) % 9000, 4)}`, 22],
      ['EX_MODE : OFF', 22],
      ['PRIORITY : AAA', 22],
    ].forEach(([s, z], i) => T(s, lx + 4, 236 + (i ? 22 + i * 28 : 0), FC(z, 700), A('a')));
    // the resolution: 審議中, then 可決 and the tally
    const rx = w - lx,
      ny = [0, 1, 2].filter(i => lt >= rt[i]).filter(i => yes[i]).length,
      nn = [0, 1, 2].filter(i => lt >= rt[i]).length - ny;
    if (!on) {
      if (blink8(lt)) lbox('審議中', rx, 206, 38, 'r', false, 'right', null);
      T('DELIBERATING', rx, 290, FB(20, 900), A('r'), 'right', 'middle', 0.9);
    } else {
      lbox('可決', rx, 206, 38, 'g', strobe(lt - tT, 24, [5, 5, 5, 5]), 'right', null);
      T(
        `ADOPTED // ${dis >= 0 ? 'MAJORITY 2-1' : 'UNANIMOUS 3-0'}`,
        rx,
        290,
        FB(20, 900),
        A('g'),
        'right',
        'middle',
        0.9
      );
    }
    for (let i = 0; i < 3; i++) {
      X.beginPath();
      X.arc(rx - 150 + i * 34, 330, 11, 0, Math.PI * 2);
      X.fillStyle = lt >= rt[i] ? A(yes[i] ? 'g' : 'r') : '#000';
      X.fill();
      pen(A(on ? 'g' : 'a'), 2);
      X.stroke();
    }
    T(`${ny} : ${nn}`, rx, 331, FB(26, 900), A(on ? 'g' : 'a'), 'right', 'middle');
    // the hub: MAGI, the bars to each slab, lit green once carried
    const hc = A(on ? 'g' : 'a');
    pen(hc, 10);
    X.beginPath();
    X.moveTo(mx, my - 0.45 * u);
    X.lineTo(mx, my - 0.05 * u);
    X.moveTo(mx - 0.75 * u, my + 0.55 * u);
    X.lineTo(mx - 0.3 * u, my + 0.55 * u);
    X.moveTo(mx + 0.75 * u, my + 0.55 * u);
    X.lineTo(mx + 0.3 * u, my + 0.55 * u);
    X.stroke();
    TI('MAGI', mx, my + 0.32 * u, FM(u * 0.34, 900), hc, 'center', 'middle');
    for (let i = 0; i < 3; i++) slab(i, mx, my, u, lt);
  }

  /* ---------- the cards ---------- */
  // giant digits, each in a fixed cell so they don't shuffle as they change
  function digits(s, cx, cy, maxW, maxH, col) {
    const sx = 0.82,
      ff = z => FB(z, 900),
      d0 = (MW('0', ff(100)) / 100) * sx,
      nd = [...s].filter(ch => ch !== ':').length,
      nk = s.length - nd,
      z = Math.min(maxW / ((nd + nk * 0.45) * d0), maxH / 0.74),
      dc = d0 * z,
      kc = dc * 0.45,
      tw = dc * nd + kc * nk,
      f = ff(z);
    let px = cx - tw / 2;
    for (const ch of s) {
      const cw = ch === ':' ? kc : dc;
      TI(ch, px + cw / 2, cy, f, col, 'center', 'middle', sx);
      px += cw;
    }
    return [cx - tw / 2, cy - z * 0.37, tw, z * 0.74];
  }
  // 自爆 承認: the whole width, on and off 4 anime frames each, three times, then held
  function banner(w, h, lt) {
    once('bn', true, () => sfx('klaxon'));
    if (!strobe(lt - tB, 24, [4, 4, 4, 4, 4])) return;
    const bh = Math.min(h * 0.42, 420),
      by = h / 2 - bh / 2,
      sub = dis >= 0 ? 'SELF-DESTRUCT AUTHORIZED // MAJORITY 2-1' : 'SELF-DESTRUCT AUTHORIZED // UNANIMOUS 3-0';
    FR(0, by - 12, w, bh + 24, '#000');
    FR(0, by, w, bh, A('r'));
    const jf = Math.min(
      bh * 0.5,
      fit('自爆承認', z => FM(z, 900), w * 0.8, 999)
    );
    TI('自爆承認', w / 2, by + bh * 0.44, FM(jf, 900), '#000', 'center', 'middle');
    TI(
      sub,
      w / 2,
      by + bh * 0.84,
      FB(
        Math.min(
          30,
          fit(sub, z => FB(z, 900), w * 0.84, 99, 0.9)
        ),
        900
      ),
      '#000',
      'center',
      'middle',
      0.9
    );
  }
  function count(w, h, port, lt) {
    const c = lt - tC,
      halted = lt >= tS,
      rem = halted ? rc : Math.max(0, N - quant(c, 24)),
      can = cancel && halted,
      zero = !cancel && halted,
      hot = !halted && rem <= 5,
      fc = A(can ? 'g' : 'r'),
      inv = hot && flip(c, 4),
      bg = inv ? '#000' : fc,
      ink = inv ? fc : '#000';
    // the card
    FR(0, 0, w, h, bg);
    if (inv) SR(10, 10, w - 20, h - 20, fc, 6);
    // the boxed word at the top, as 危険
    const ty = port ? 150 : 70,
      jf = port ? 130 : 110,
      jw = MW('自爆', FM(jf, 900)) + 60;
    SR(w / 2 - jw / 2, ty, jw, jf * 1.35, ink, 5);
    TI('自爆', w / 2, ty + jf * 0.7, FM(jf, 900), ink, 'center', 'middle');
    const lab = can ? '自爆中止  //  COUNT HALTED' : 'SELF-DESTRUCT  //  TIME TO SELF-DESTRUCT',
      lf = Math.min(
        28,
        fit(lab, z => FB(z, 900), w - 120, 99, 0.9)
      );
    TI(lab, w / 2, ty + jf * 1.35 + 40, FB(lf, 900), ink, 'center', 'middle', 0.9);
    // the black band and the time
    const bh = port ? 330 : 300,
      by = port ? h / 2 - bh / 2 : 330;
    FR(0, by, w, bh, ink);
    const s = `${pad(Math.floor(rem / 60))}:${pad(Math.floor(rem % 60))}:${pad(Math.floor((rem * 100) % 100))}`;
    let dcol = bg;
    if (zero) dcol = flip(lt - tS, 4) ? A('w') : '#000';
    const box = digits(s, w / 2, by + bh / 2, w - (port ? 60 : 160), bh * 0.86, dcol);
    // CANCELLED, stamped over the halted count
    if (can && strobe(lt - tS, 24, [4, 4, 4, 4, 4, 4])) {
      const sw = Math.min(w * 0.8, 900),
        sh = box[3] * 1.1,
        cf = Math.min(
          sh * 0.36,
          fit('CANCELLED', z => FB(z, 900), sw * 0.84, 999)
        );
      FR(w / 2 - sw / 2, by + bh / 2 - sh / 2, sw, sh, '#000');
      SR(w / 2 - sw / 2, by + bh / 2 - sh / 2, sw, sh, A('g'), 5);
      TI('自爆中止', w / 2, by + bh / 2 - sh * 0.17, FM(cf * 0.9, 900), A('g'), 'center', 'middle');
      big('CANCELLED', w / 2, by + bh / 2 + sh * 0.25 + cf * 0.36, cf * 0.72, A('g'), 'center', 0.86);
    }
    // a cell a second
    const cy = by + bh + 40,
      cw = (w - 120) / N,
      left = Math.ceil(rem - 1e-6);
    for (let i = 0; i < N; i++) {
      const on = i < left && !(i === left - 1 && !halted && flip(lt, 6));
      if (on) FR(60 + i * cw + 3, cy, cw - 6, 26, ink);
      else SR(60 + i * cw + 4, cy + 1, cw - 8, 24, ink, 2);
    }
    // the abort code: keyed in on a cancel; refused in the last seconds otherwise
    const keying = cancel && lt >= tK,
      kk = ink,
      ab = 120,
      aw = Math.min(w - 120, 720),
      ax = w / 2 - aw / 2,
      ay = cy + 70;
    SR(ax, ay, aw, ab, kk, 4);
    TI('解除コード', ax + 24, ay + ab * 0.34, FM(30, 900), kk, 'left', 'middle');
    const word = can ? 'ACCEPTED' : !cancel && rem < 2.5 ? 'LOCKED OUT' : 'ABORT CODE';
    if (!(word === 'LOCKED OUT' && !flip(lt, 4)))
      TI(word, ax + 24, ay + ab * 0.74, FB(22, 900), kk, 'left', 'middle', 0.9);
    const cb = 66,
      x1 = ax + aw - 24 - cb * 4 - 14 * 3;
    for (let m = 0; m < 4; m++) {
      const bx = x1 + m * (cb + 14),
        tm = tK + m * 0.17,
        typed = keying && lt >= tm;
      if (cancel) once('ty' + m, lt >= tm, () => sfx('type'));
      SR(bx, ay + (ab - cb) / 2, cb, cb, kk, 2.5);
      const chv = typed ? code[m] : flip(lt, 3) ? '_' : '';
      if (chv) TI(chv, bx + cb / 2, ay + ab / 2 + 2, FB(52, 900), kk, 'center', 'middle');
    }
    // sounds
    once('arm', true, () => sfx('lock'));
    if (!halted) once('s' + Math.ceil(rem), true, () => sfx('tick', rem <= 5));
    once('hot', hot, () => sfx('alarm3'));
    once('can', can, () => (sfx('ok'), sfx('stamp')));
    once('zero', zero, () => sfx('alarm'));
  }
  // after zero: one white field, a few anime frames of faint broken static as the feed dies, then NO SIGNAL, held
  // and then blinking once a second
  function lost(w, h, lt) {
    once('w', true, () => sfx('down'));
    const a = lt - tW;
    if (a < 2 / 60) return FR(0, 0, w, h, A('w'));
    if (a < 0.3) {
      const fd = Math.floor(lt * 60),
        n = Math.floor(40 * (1 - a / 0.3)) + 4;
      for (let i = 0; i < n; i++)
        FR(
          hash(fd * 1.7 + i * 2.9) * w * 0.8,
          hash(fd * 3.1 + i * 7.3) * h,
          w * (0.05 + hash(fd + i * 5.1) * 0.4),
          3,
          A('w', 0.08 + hash(i * 9.7 + fd) * 0.22)
        );
      return;
    }
    if (a > 1 && !flip(a - 1, 2)) return;
    const bw = 520,
      bh = 190;
    SR(w / 2 - bw / 2, h / 2 - bh / 2, bw, bh, A('w', 0.85), 4);
    TI('信号途絶', w / 2, h / 2 - 34, FM(64, 900), A('w', 0.9), 'center', 'middle');
    TI('NO SIGNAL', w / 2, h / 2 + 46, FB(42, 900), A('w', 0.9), 'center', 'middle');
  }

  return flickered({
    dur,
    draw(lt) {
      once('in', true, () => sfx('chatter'));
      once('lit', lt >= 0.4, () => sfx('relay'));
      once('tT', lt >= tT, () => sfx('stamp'));
      const { w, h, port } = stage();
      if (!cancel && lt >= tW) {
        lost(w, h, lt);
        return X.restore();
      }
      for (let i = 0; i < 3; i++) {
        once('v' + i, lt >= rt[i], () => sfx(yes[i] ? 'ok' : 'ng'));
        rows[i].forEach((r, k) => once('r' + i + k, lt >= r.t, () => chatS('blip', 1500 + k * 160)));
      }
      if (lt < tC) {
        vote(w, h, port, lt);
        if (lt >= tB) banner(w, h, lt);
      } else count(w, h, port, lt);
      X.restore();
    },
  });
});
