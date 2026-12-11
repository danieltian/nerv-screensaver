import { H, W, X, retarget } from '../core/canvas.js';
import { chance, clamp, flip, hash, mkOnce, pad, pick, quant, ri, rr, shuffle, strobe } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, FT, MW, T, TS, fit } from '../core/type.js';
import { FR, L, SR, flickered, stripes } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* Self-destruct: the base's self-destruct put to the MAGI, then the countdown. Not from a reference shot; an original
   layout in the monitors' vocabulary, kept apart from the `magi` scene's triangle of panels and from `battery`'s
   segment timer:
   1. vote: three tall MAGI cabinets side by side work through their check-lists (rows resolving OK / COND / NG) and
      vote 承認 or 否決; in some showings one dissents and is stamped OVERRULED by the 2-1 majority; 可決 locks in;
   2. a hazard-striped 自爆 承認 banner (on/off 4 anime frames each, three times: the 3-a-second ceiling);
   3. countdown: giant condensed digits with the hundredths stepping on ones, a one-cell-per-second bar, the votes as
      lamps, and an abort-code box. It ends one of two ways: an abort code is keyed in and the count halts a few
      seconds short (自爆中止 / CANCELLED, all green), or it runs out: the zeros blink, one white flash, NO SIGNAL. */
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

EV('selfdestruct', { tv: 1, eoe: 1.8, rb: 0.8 }, 'battle', () => {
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
  const land = () => W / H >= 1.15,
    hz = (x, y, w, h, k, off) => {
      FR(x, y, w, h, '#000');
      stripes(x, y, w, h, A(k, 0.8), h * 0.5, off);
    };
  // every fixed string on this screen is drawn once into a small image at device resolution and blitted after
  // (cleared when the size or era changes): drawing the text itself every frame was most of the cost
  const chips = new Map();
  let ckey = '',
    ck = 1;
  function chip(key, make) {
    const m = X.getTransform(),
      k = Math.hypot(m.a, m.b) || 1,
      sk = [W, H, k.toFixed(3), E.id].join('|');
    if (sk !== ckey) {
      chips.clear();
      ckey = sk;
      ck = k;
    }
    let c = chips.get(key);
    if (!c) {
      const o = make(),
        cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.ceil(o.w * k) + 2);
      cv.height = Math.max(1, Math.ceil(o.h * k) + 2);
      const g = cv.getContext('2d'),
        back = retarget(g, W, H);
      try {
        g.setTransform(k, 0, 0, k, 1, 1);
        o.draw();
      } finally {
        back();
      }
      if (chips.size > 500) chips.clear();
      c = { ...o, cv };
      chips.set(key, c);
    }
    return c;
  }
  const put = (c, x, y) =>
    X.drawImage(c.cv, (Math.round(x * ck) - 1) / ck, (Math.round(y * ck) - 1) / ck, c.cv.width / ck, c.cv.height / ck);
  // T and TS, through the cache
  function T_(s, x, y, f, c, al = 'left', bl = 'alphabetic', sx = 1, lw = 0) {
    if (s === '') return;
    const e = chip(['x', s, f, c, sx, lw, al, bl].join('|'), () => {
      const fz = parseFloat(/([\d.]+)px/.exec(f)[1]),
        w = MW(s, f) * sx + fz * 0.3 + lw * 2,
        h = fz * 1.7,
        ox = al === 'left' ? fz * 0.15 + lw : al === 'right' ? w - fz * 0.15 - lw : w / 2,
        oy = bl === 'middle' ? h / 2 : fz * 1.25;
      return {
        w,
        h,
        ox,
        oy,
        draw: () => (lw ? TS(s, ox, oy, f, c, lw, al, bl, sx) : T(s, ox, oy, f, c, al, bl, sx)),
      };
    });
    put(e, x - e.ox, y - e.oy);
  }
  const TS_ = (s, x, y, f, c, lw, al, bl, sx) => T_(s, x, y, f, c, al, bl, sx, Math.max(0.5, lw));

  /* ---------- 1–2: the vote ---------- */
  function drawVote(lt) {
    const wide = land();
    if (lt >= 2 * AF) {
      const hb = Math.max(4, H * 0.022);
      hz(0, 0, W, hb, 'b', 0);
      const tw = '自爆装置 作動審議',
        ty = H * (wide ? 0.095 : 0.075),
        tf = Math.min(H * 0.062, fit(tw, z => FM(z), W * (wide ? 0.5 : 0.92), 999)),
        sub = 'SELF-DESTRUCT SYSTEM // ACTIVATION RESOLUTION';
      TS_(tw, W * 0.04, ty, FM(tf), A('a'), tf * 0.02, 'left', 'middle');
      T_(
        sub,
        W * 0.04,
        ty + tf * 0.9,
        FB(Math.min(tf * 0.32, fit(sub, z => FB(z, 800), W * 0.92, 99)), 800),
        A('a'),
        'left',
        'middle'
      );
      if (wide) {
        const f = Math.min(H * 0.022, W * 0.012);
        [
          `REQUEST No.${req} // PRIORITY AAA`,
          'FILE: SELF_DESTRUCT.SYS // EX_MODE ON',
          'MAGI 3-WAY RESOLUTION // MAJORITY RULE',
        ].forEach((l, i) => T_(l, W * 0.96, H * 0.06 + i * f * 1.35, FT(f), A('a', 0.85), 'right', 'middle'));
      }
    }
    const x0 = W * 0.04,
      gap = W * 0.022,
      cw = (W * 0.92 - gap * 2) / 3,
      y0 = H * (wide ? 0.2 : 0.17),
      ch = H * 0.6,
      cx = i => x0 + i * (cw + gap) + cw / 2;
    for (let i = 0; i < 3; i++) cabinet(i, x0 + i * (cw + gap), y0, cw, ch, lt, wide);
    // the bus from the three cabinets to the resolution box
    if (lt >= 6 * AF) {
      const by = y0 + ch,
        busY = H * (wide ? 0.845 : 0.82),
        on = lt >= tT,
        lw = Math.max(2, H * 0.005);
      X.strokeStyle = on ? A('g') : A('a', 0.6);
      X.lineWidth = lw;
      for (let i = 0; i < 3; i++) L(cx(i), by, cx(i), busY);
      L(cx(0), busY, cx(2), busY);
      L(W / 2, busY, W / 2, busY + H * 0.02);
      for (let i = 0; i < 3; i++) {
        const r = Math.max(3, H * 0.011),
          y = by + (busY - by) * 0.5;
        X.beginPath();
        X.arc(cx(i), y, r, 0, Math.PI * 2);
        X.fillStyle = lt >= rt[i] ? A(yes[i] ? 'g' : 'r') : '#000';
        X.fill();
        X.strokeStyle = A('a');
        X.lineWidth = Math.max(1, r * 0.3);
        X.stroke();
      }
      const rw = wide ? W * 0.34 : W * 0.84,
        rh = H * (wide ? 0.1 : 0.12),
        rx = W / 2 - rw / 2,
        ry = busY + H * 0.02,
        dv = rx + rw * 0.3;
      FR(rx, ry, rw, rh, '#000');
      SR(rx + 1, ry + 1, rw - 2, rh - 2, A('a'), Math.max(1.5, rh * 0.03));
      L(dv, ry, dv, ry + rh);
      const jf = Math.min(rh * 0.5, rw * 0.12);
      TS_('決議', rx + rw * 0.15, ry + rh / 2, FM(jf), A('a'), jf * 0.02, 'center', 'middle');
      const n = [0, 1, 2].filter(i => lt >= rt[i]),
        ny = n.filter(i => yes[i]).length,
        tally = `${ny} : ${n.length - ny}`,
        mid = dv + rw * 0.35;
      if (on) {
        const fl = strobe(lt - tT, 24, [4, 4, 4, 4]);
        if (fl) FR(dv + 3, ry + 3, rx + rw - dv - 6, rh - 6, A('g', 0.7));
        const c = fl ? '#000' : A('g');
        TS_('可決', mid - rw * 0.06, ry + rh * 0.48, FM(jf * 1.05), c, jf * 0.02, 'center', 'middle');
        T_('ADOPTED', mid + rw * 0.2, ry + rh * 0.36, FB(jf * 0.42, 900), c, 'center', 'middle');
        T_(dis >= 0 ? '2-1' : '3-0', mid + rw * 0.2, ry + rh * 0.68, FB(jf * 0.5, 900), c, 'center', 'middle');
      } else {
        if (lt >= 0.4 && Math.floor((lt - 0.4) * 24) % 12 < 8)
          TS_('審議中', mid - rw * 0.06, ry + rh * 0.48, FM(jf * 0.85), A('b'), jf * 0.02, 'center', 'middle');
        T_(tally, mid + rw * 0.2, ry + rh * 0.5, FB(jf * 0.6, 900), A('a'), 'center', 'middle');
      }
    }
    if (lt >= tB) banner(lt);
  }
  function cabinet(i, x, y, w, h, lt, wide) {
    if (lt < (3 + i) * AF) return;
    const [nm, no] = MAGI[i],
      voted = lt >= rt[i],
      hh = h * 0.12,
      lw = Math.max(1.5, h * 0.004);
    FR(x, y, w, h, 'rgba(0,0,0,.6)');
    SR(x + 0.5, y + 0.5, w - 1, h - 1, A('a'), lw);
    // name plate
    FR(x, y, w, hh, A('a'));
    // the number box goes when the cabinet is too narrow for it and a legible name
    const nb = w > hh * 4.2 ? hh * 0.8 : 0,
      nf = Math.min(hh * 0.6, fit(nm, z => FB(z, 900), w - nb - hh * 0.6, 999, 0.88));
    T_(nm, x + hh * 0.25, y + hh * 0.54, FB(nf, 900), '#000', 'left', 'middle', 0.88);
    if (nb) {
      FR(x + w - nb - hh * 0.1, y + hh * 0.1, nb, nb, '#000');
      T_(no, x + w - nb / 2 - hh * 0.1, y + hh * 0.53, FB(nb * 0.8, 900), A('a'), 'center', 'middle');
    }
    // working line
    const sf = Math.max(5, Math.min(h * 0.03, w * 0.06)),
      pct = voted ? 100 : clamp(Math.floor(((lt - 0.4) / (rt[i] - 0.4)) * 100), 0, 99);
    T_(`MAGI-0${no} // ${voted ? 'RESOLVED' : 'COMPUTING'}`, x + sf * 0.6, y + hh + sf * 1.2, FT(sf), A('a', 0.85));
    T(pct + '%', x + w - sf * 0.6, y + hh + sf * 1.2, FT(sf), A('a', 0.85), 'right');
    // the check-list
    const ry = y + h * 0.2,
      rh = h * 0.068,
      rf = Math.max(4, Math.min(rh * 0.5, w * 0.075));
    COND.forEach(([j, e], k) => {
      const r = rows[i][k],
        yy = ry + k * rh,
        my = yy + rh / 2;
      X.strokeStyle = A('a', 0.25);
      X.lineWidth = 1;
      L(x + rf * 0.4, yy + rh, x + w - rf * 0.4, yy + rh);
      T_(j, x + rf * 0.5, my, FM(rf, 700), A('a'), 'left', 'middle');
      if (wide && w > 300)
        T_(e, x + rf * 0.9 + MW(j, FM(rf, 700)), my, FC(rf * 0.66, 600), A('a', 0.65), 'left', 'middle');
      const vw = rf * 2.5,
        vx = x + w - vw - rf * 0.4;
      if (lt < r.t) {
        if (lt < 0.4) return;
        const c = Math.floor(lt * 12) % 3;
        for (let m = 0; m < 3; m++)
          FR(vx + vw * (0.15 + m * 0.27), my - rf * 0.15, rf * 0.3, rf * 0.3, m === c ? A('b') : A('a', 0.3));
      } else {
        const kk = r.v === 'OK' ? 'g' : r.v === 'NG' ? 'r' : 'b',
          fresh = lt - r.t < 2 * AF;
        if (fresh) FR(vx, yy + rh * 0.14, vw, rh * 0.72, A(kk));
        T_(r.v, vx + vw / 2, my, FB(rf * 0.78, 900), fresh ? '#000' : A(kk), 'center', 'middle');
      }
      once('r' + i + k, lt >= r.t, () => chatS('blip', 1500 + k * 160));
    });
    // progress, in 16 hard steps
    const by = y + h * 0.63,
      bh = h * 0.035,
      n = 16,
      lit = voted ? n : clamp(Math.floor(((lt - 0.4) / (rt[i] - 0.4)) * n), 0, n),
      cw = (w - rf) / n;
    for (let m = 0; m < n; m++) {
      if (m < lit) FR(x + rf / 2 + m * cw + 1, by, cw - 2, bh, A(voted ? (yes[i] ? 'g' : 'r') : 'a', 0.85));
      else SR(x + rf / 2 + m * cw + 1.5, by + 0.5, cw - 3, bh - 1, A('a', 0.3), 1);
    }
    // the vote cell
    const vx = x + w * 0.05,
      vy = y + h * 0.71,
      vw = w * 0.9,
      vh = h * 0.26,
      cxm = vx + vw / 2,
      wf = Math.min(vh * 0.48, fit('承認', z => FM(z), vw * 0.8, 999));
    if (!voted) {
      SR(vx, vy, vw, vh, A('a', 0.5), lw);
      if (lt >= 0.4 && Math.floor((lt - 0.4) * 24) % 12 < 8) {
        TS_('審議中', cxm, vy + vh * 0.42, FM(wf * 0.62), A('b'), 0.5, 'center', 'middle');
        T_('DELIBERATING', cxm, vy + vh * 0.78, FB(Math.min(wf * 0.26, vw * 0.1), 800), A('b'), 'center', 'middle');
      }
      return;
    }
    once('v' + i, true, () => sfx(yes[i] ? 'ok' : 'ng'));
    const k = yes[i] ? 'g' : 'r',
      fl = strobe(lt - rt[i], 24, [4, 4, 4, 4]), // 3 a second at most: the cell is a large patch
      c = fl ? '#000' : A(k);
    if (fl) FR(vx, vy, vw, vh, A(k, 0.68));
    else SR(vx + lw / 2, vy + lw / 2, vw - lw, vh - lw, A(k), lw * 2);
    TS_(yes[i] ? '承認' : '否決', cxm, vy + vh * 0.42, FM(wf), c, wf * 0.02, 'center', 'middle');
    T_(yes[i] ? 'APPROVED' : 'REJECTED', cxm, vy + vh * 0.82, FB(Math.min(wf * 0.3, vw * 0.11), 900), c, 'center', 'middle');
    // the dissent, overruled by the majority
    if (i === dis && lt >= tO && strobe(lt - tO, 24, [2, 2, 2, 2])) {
      once('ov', true, () => sfx('relay'));
      X.save();
      X.translate(cxm, vy + vh * 0.5);
      X.rotate(-0.17);
      const sw = vw * 0.92,
        sh = vh * 0.5,
        of = Math.min(sh * 0.42, fit('OVERRULED', z => FB(z, 900), sw * 0.86, 999));
      FR(-sw / 2, -sh / 2, sw, sh, 'rgba(0,0,0,.88)');
      SR(-sw / 2, -sh / 2, sw, sh, A('w'), Math.max(2, sh * 0.06));
      T_('OVERRULED', 0, -sh * 0.1, FB(of, 900), A('w'), 'center', 'middle');
      T_('多数決 2-1', 0, sh * 0.3, FM(of * 0.55, 900), A('w'), 'center', 'middle');
      X.restore();
    }
  }
  // 自爆 承認: on and off 4 anime frames each, three times, then held
  function banner(lt) {
    once('bn', true, () => sfx('klaxon'));
    if (!strobe(lt - tB, 24, [4, 4, 4, 4, 4])) return;
    const bh = Math.min(H * 0.36, W * 0.3),
      by = H / 2 - bh / 2,
      sb = bh * 0.13,
      word = '自爆 承認',
      wf = fit(word, z => FM(z), W * 0.72, bh * 0.5),
      sub = dis >= 0 ? 'SELF-DESTRUCT AUTHORIZED // MAJORITY 2-1' : 'SELF-DESTRUCT AUTHORIZED // UNANIMOUS 3-0';
    FR(0, by, W, bh, '#000');
    hz(0, by, W, sb, 'r', 0);
    hz(0, by + bh - sb, W, sb, 'r', 0);
    TS_(word, W / 2, by + bh * 0.45, FM(wf), A('r'), wf * 0.03, 'center', 'middle');
    T_(sub, W / 2, by + bh * 0.74, FB(Math.min(bh * 0.08, fit(sub, z => FB(z, 800), W * 0.86, 99)), 800), A('r'), 'center', 'middle');
  }

  /* ---------- 3: the countdown ---------- */
  function drawCount(lt) {
    const c = lt - tC,
      wide = land(),
      halted = lt >= tS,
      rem = halted ? rc : Math.max(0, N - quant(c, 24)),
      can = cancel && halted,
      zero = !cancel && halted,
      k = can ? 'g' : 'r',
      hot = !halted && rem <= 5,
      cc = halted ? tS - tC : c;
    if (zero && lt >= tW) return drawLost(lt);
    const R = wide
      ? {
          top: [0, 0, W, H * 0.12],
          bot: [0, H * 0.9, W, H * 0.1],
          jp: [W * 0.04, H * 0.17, W * 0.23, H * 0.69],
          lab: [W * 0.3, H * 0.17, W * 0.66, H * 0.08],
          dig: [W * 0.3, H * 0.27, W * 0.66, H * 0.39],
          bar: [W * 0.3, H * 0.69, W * 0.66, H * 0.05],
          lamps: [W * 0.3, H * 0.78, W * 0.38, H * 0.08],
          ab: [W * 0.7, H * 0.78, W * 0.26, H * 0.08],
        }
      : {
          top: [0, 0, W, H * 0.07],
          bot: [0, H * 0.93, W, H * 0.07],
          jp: [W * 0.06, H * 0.09, W * 0.88, H * 0.22],
          lab: [W * 0.06, H * 0.335, W * 0.88, H * 0.04],
          dig: [W * 0.06, H * 0.39, W * 0.88, H * 0.15],
          bar: [W * 0.06, H * 0.57, W * 0.88, H * 0.03],
          lamps: [W * 0.06, H * 0.64, W * 0.88, H * 0.07],
          ab: [W * 0.06, H * 0.75, W * 0.88, H * 0.1],
        };
    const lw = Math.max(1.5, H * 0.004);
    // hazard bands top and bottom, stepping on twos while the count runs
    const plate = ([x, y, w, h], j, e, kk, show = true) => {
      hz(x, y, w, h, kk, quant(cc, 12) * h * 0.4 * (y > 0 ? -1 : 1));
      const pw = Math.min(w * 0.7, h * 9),
        px = x + w / 2 - pw / 2,
        py = y + h * 0.16,
        ph = h * 0.68;
      FR(px, py, pw, ph, '#000');
      SR(px + 1, py + 1, pw - 2, ph - 2, A(kk), Math.max(1, ph * 0.04));
      if (!show) return;
      const jf = Math.min(ph * 0.62, fit(j, z => FM(z), pw * 0.36, 999)),
        ef = Math.min(ph * 0.36, fit(e, z => FB(z, 800), pw * 0.5, 999));
      TS_(j, px + pw * 0.04, py + ph / 2, FM(jf), A(kk), jf * 0.02, 'left', 'middle');
      T_(e, px + pw * 0.96, py + ph / 2, FB(ef, 800), A(kk), 'right', 'middle');
    };
    plate(R.top, can ? '自爆装置 停止' : '自爆装置 作動中', can ? 'SEQUENCE CANCELLED' : 'SELF-DESTRUCT ACTIVE', k);
    plate(
      R.bot,
      can ? '警報解除' : '総員退避',
      can ? 'ALERT CLEARED' : 'ALL PERSONNEL EVACUATE',
      can ? 'g' : 'b',
      can || flip(lt, 1.5)
    );
    // 自爆, giant; it inverts on and off twice a second in the last five
    {
      const [x, y, w, h] = R.jp,
        inv = hot && flip(c, 4),
        col = inv ? '#000' : A(k);
      if (inv) FR(x, y, w, h, A(k, 0.8));
      SR(x + lw / 2, y + lw / 2, w - lw, h - lw, A(k), lw * 2);
      const en = 'SELF-DESTRUCT';
      if (wide) {
        const f = Math.min(w * 0.78, h * 0.38);
        TS_('自', x + w / 2, y + h * 0.25, FM(f), col, f * 0.02, 'center', 'middle');
        TS_('爆', x + w / 2, y + h * 0.65, FM(f), col, f * 0.02, 'center', 'middle');
        T_(en, x + w / 2, y + h * 0.92, FB(Math.min(h * 0.05, fit(en, z => FB(z, 900), w * 0.86, 99)), 900), col, 'center', 'middle');
      } else {
        const f = Math.min(h * 0.62, w * 0.4);
        TS_('自爆', x + w / 2, y + h * 0.42, FM(f), col, f * 0.02, 'center', 'middle');
        T_(en, x + w / 2, y + h * 0.86, FB(Math.min(h * 0.12, fit(en, z => FB(z, 900), w * 0.6, 99)), 900), col, 'center', 'middle');
      }
    }
    // label row
    {
      const [x, y, w, h] = R.lab,
        f = Math.min(h * 0.62, fit('自爆まで 残り時間', z => FM(z), w * 0.45, 999)),
        j = can ? '自爆中止' : '自爆まで 残り時間',
        e = can ? 'COUNT HALTED' : 'TIME TO SELF-DESTRUCT';
      TS_(j, x, y + h / 2, FM(f), A(k), f * 0.02, 'left', 'middle');
      T_(e, x + MW(j, FM(f)) + f * 0.5, y + h * 0.56, FB(f * 0.55, 800), A(k), 'left', 'middle');
      if (wide)
        T_(`REQ ${req} // MAGI ${dis >= 0 ? '2-1' : '3-0'}`, x + w, y + h * 0.56, FT(f * 0.5), A(k, 0.8), 'right', 'middle');
    }
    // the digits, each in a fixed cell so they don't shuffle as they change
    {
      const [x, y, w, h] = R.dig,
        s = `${pad(Math.floor(rem / 60))}:${pad(Math.floor(rem % 60))}:${pad(Math.floor((rem * 100) % 100))}`,
        sx = 0.82,
        ff = z => FB(z, 900),
        d0 = (MW('0', ff(100)) / 100) * sx,
        z = Math.min((w * 0.92) / (6.9 * d0), (h * 0.9) / 0.74),
        dc = d0 * z,
        kc = dc * 0.45,
        f = ff(z);
      let col = A(k);
      if (hot) col = flip(c, 4) ? A('r') : A('w');
      if (zero) col = flip(lt - tS, 4) ? A('w') : A('r');
      SR(x + lw / 2, y + lw / 2, w - lw, h - lw, A(k), lw);
      let px = x + w / 2 - (dc * 6 + kc * 2) / 2;
      const my = y + h * 0.53;
      for (const ch of s) {
        const cw = ch === ':' ? kc : dc;
        if (ch !== ':') T_('8', px + cw / 2, my, f, A(k, 0.08), 'center', 'middle', sx);
        T_(ch, px + cw / 2, my, f, col, 'center', 'middle', sx);
        px += cw;
      }
      // CANCELLED, stamped over the halted count
      if (can && strobe(lt - tS, 24, [4, 4, 4, 4, 4, 4])) {
        X.save();
        X.translate(x + w / 2, y + h / 2);
        X.rotate(-0.07);
        const sw = w * 0.62,
          sh = h * 0.56,
          cf = Math.min(sh * 0.36, fit('CANCELLED', z2 => FB(z2, 900), sw * 0.84, 999));
        FR(-sw / 2, -sh / 2, sw, sh, 'rgba(0,0,0,.9)');
        SR(-sw / 2, -sh / 2, sw, sh, A('g'), Math.max(2, sh * 0.05));
        TS_('自爆中止', 0, -sh * 0.17, FM(cf * 0.9), A('g'), cf * 0.02, 'center', 'middle');
        T_('CANCELLED', 0, sh * 0.25, FB(cf, 900), A('g'), 'center', 'middle');
        X.restore();
      }
    }
    // one cell per second
    {
      const [x, y, w, h] = R.bar,
        cw = w / N,
        left = Math.ceil(rem - 1e-6);
      for (let i = 0; i < N; i++) {
        const on = i < left && !(i === left - 1 && !halted && flip(lt, 6));
        if (on) FR(x + i * cw + 1, y, cw - 2, h, A(k, 0.8));
        else SR(x + i * cw + 1.5, y + 0.5, cw - 3, h - 1, A(k, 0.3), 1);
      }
    }
    // the votes, as lamps
    {
      const [x, y, w, h] = R.lamps,
        lw3 = w / 3;
      for (let i = 0; i < 3; i++) {
        const bx = x + i * lw3,
          kk = yes[i] ? 'g' : 'r',
          lab = MAGI[i][0].slice(0, 3) + '·' + MAGI[i][1],
          f = Math.min(h * 0.42, fit(lab + ' 承認', z => FB(z, 900), lw3 * 0.8, 999));
        FR(bx + 2, y, lw3 - 4, h, A(kk, 0.62));
        T_(lab, bx + lw3 * 0.08, y + h / 2, FB(f, 900), '#000', 'left', 'middle');
        T_(yes[i] ? '承認' : '否決', bx + lw3 - lw3 * 0.08, y + h / 2, FM(f, 900), '#000', 'right', 'middle');
      }
    }
    // the abort code: keyed in on a cancel; refused in the last seconds otherwise
    {
      const [x, y, w, h] = R.ab,
        keying = cancel && lt >= tK,
        kk = keying ? 'g' : !cancel && rem < 2.5 ? 'r' : 'a',
        f = Math.min(h * 0.34, w * 0.07);
      if (can) FR(x, y, w, h, A('g', 0.62));
      else SR(x + 1, y + 1, w - 2, h - 2, A(kk), lw);
      const tc = can ? '#000' : A(kk);
      T_('解除コード', x + f * 0.5, y + h * 0.3, FM(f * 0.9, 900), tc, 'left', 'middle');
      T_(
        can ? 'ACCEPTED' : kk === 'r' ? 'LOCKED OUT' : 'ABORT CODE',
        x + f * 0.5,
        y + h * 0.72,
        FB(f * 0.8, 800),
        tc,
        'left',
        'middle'
      );
      const bw = Math.min(h * 0.62, w * 0.11),
        x1 = x + w - f * 0.5 - bw * 4 - bw * 0.3 * 3;
      for (let m = 0; m < 4; m++) {
        const bx = x1 + m * bw * 1.3,
          by = y + h / 2 - bw / 2,
          tm = tK + m * 0.17,
          typed = keying && lt >= tm;
        if (cancel) once('ty' + m, lt >= tm, () => sfx('type'));
        if (!can) SR(bx, by, bw, bw, A(kk, 0.7), 1);
        const chv = typed ? code[m] : flip(lt, 3) ? '_' : '';
        T_(chv, bx + bw / 2, by + bw * 0.55, FB(bw * 0.78, 900), tc, 'center', 'middle');
      }
    }
    // sounds
    once('arm', true, () => sfx('lock'));
    if (!halted) once('s' + Math.ceil(rem), true, () => sfx('tick', rem <= 5));
    once('hot', hot, () => sfx('alarm3'));
    once('can', can, () => (sfx('ok'), sfx('stamp')));
    once('zero', zero, () => sfx('alarm'));
  }
  // after zero: one white field (two at 60 Hz, so a display frame always catches it), a few anime frames of faint
  // broken static as the feed dies, then NO SIGNAL, held and then blinking once a second
  function drawLost(lt) {
    once('w', true, () => sfx('down'));
    const a = lt - tW;
    if (a < 2 / 60) return FR(0, 0, W, H, '#fff');
    if (a < 0.3) {
      const fd = Math.floor(lt * 60),
        n = Math.floor(40 * (1 - a / 0.3)) + 4;
      for (let i = 0; i < n; i++) {
        const y = hash(fd * 3.1 + i * 7.3) * H,
          x = hash(fd * 1.7 + i * 2.9) * W * 0.8,
          w = W * (0.05 + hash(fd + i * 5.1) * 0.4);
        FR(x, y, w, Math.max(1, H * 0.003), A('w', 0.08 + hash(i * 9.7 + fd) * 0.22));
      }
      return;
    }
    if (a > 1 && !flip(a - 1, 2)) return;
    const f = Math.min(H * 0.06, fit('NO SIGNAL', z => FB(z, 900), W * 0.5, 999)),
      w = Math.max(MW('信号途絶', FM(f)), MW('NO SIGNAL', FB(f * 0.7, 900))) + f * 1.4,
      h = f * 2.6;
    FR(W / 2 - w / 2, H / 2 - h / 2, w, h, '#000');
    SR(W / 2 - w / 2, H / 2 - h / 2, w, h, A('w', 0.85), Math.max(1.5, f * 0.08));
    T_('信号途絶', W / 2, H / 2 - f * 0.45, FM(f), A('w', 0.9), 'center', 'middle');
    T_('NO SIGNAL', W / 2, H / 2 + f * 0.62, FB(f * 0.7, 900), A('w', 0.9), 'center', 'middle');
  }

  return flickered({
    dur,
    draw(lt) {
      FR(0, 0, W, H, '#000');
      once('in', true, () => sfx('chatter'));
      once('lit', lt >= 0.4, () => sfx('relay'));
      once('tT', lt >= tT, () => sfx('stamp'));
      if (lt < tC) drawVote(lt);
      else drawCount(lt);
    },
  });
});
