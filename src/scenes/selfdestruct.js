import { H, W, X } from '../core/canvas.js';
import { chance, clamp, flip, hash, mkOnce, pad, pick, quant, ri, rr, shuffle, strobe } from '../core/util.js';
import { A, CEL } from '../core/era.js';
import { FB, FC, FM, FT, MW, T, TI, TS, fit } from '../core/type.js';
import { FR, L, SR, flickered, stripes } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* Self-destruct: the base's self-destruct put to the MAGI, then the countdown. Not from a reference shot; an original
   screen in the monitors' vocabulary, laid out as a triptych (magi's three blocks, side by side) between hazard
   chevrons at the top and bottom edges, with the status as a ribbon of cells across the top:
   - left wing: the three MAGI cabinets, each working to its vote (progress in 16 hard steps) and stamping 承認 or
     否決; in some showings one dissents and is stamped OVERRULED by the 2-1 majority;
   - right wing: the check-list, six conditions by three MAGI resolving OK / COND / NG, and the 決議 tally under it;
   - centre: the main display. While the MAGI deliberate it is the resolution (審議中, the tally, then 可決 on a
     green flash); a hazard-striped 自爆 承認 banner cuts across the whole screen (on/off 4 anime frames, three
     times); then the centre turns into a red field with the count in giant black condensed digits (hundredths on
     ones), a one-cell-per-second bar and the abort-code box. In the last five seconds the red window inverts twice
     a second. It ends one of two ways: an abort code is keyed in and the count halts a few seconds short (the
     window goes green under a CANCELLED stamp), or it runs out: the zeros blink, one white flash, NO SIGNAL.
   The ribbon carries the title, the state (審議中 → 可決 → 承認 → 作動中, or 停止), the evacuation order and the
   request; the chevrons and the ribbon go amber, red, green with the state. */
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
  // field colours: the EMERGENCY card's red (alert) for the count, amber hazard while the MAGI deliberate
  const red = () => (CEL() ? '#c8100a' : A('r')),
    amber = () => A(CEL() ? 'b' : 'a'),
    blink8 = lt => lt >= 0.4 && Math.floor((lt - 0.4) * 24) % 12 < 8, // 審議中: 8 anime frames on, 4 off
    phase = lt => {
      if (lt < tC) return { fc: lt >= tB ? red() : amber(), k: 'a' };
      const halted = lt >= tS;
      return { fc: cancel && halted ? A('g') : red(), k: cancel && halted ? 'g' : 'r' };
    };

  /* ---------- layout ---------- */
  function geo() {
    const wide = W / H >= 1.15,
      m = Math.min(W, H) * 0.028,
      gp = m * 0.6,
      hs = wide ? H * 0.034 : H * 0.022,
      ry = hs + gp;
    if (wide) {
      const rh = H * 0.09,
        top = ry + rh + gp * 1.6,
        bot = H - hs - gp * 1.6,
        ww = W * 0.235,
        cw = W - m * 2 - ww * 2 - gp * 4;
      return {
        wide,
        m,
        gp,
        hs,
        rib: [m, ry, W - m * 2, rh],
        cab: [m, top, ww, bot - top],
        chk: [W - m - ww, top, ww, bot - top],
        ctr: [m + ww + gp * 2, top, cw, bot - top],
      };
    }
    // a tall screen: the wings go above and below the centre
    const rh = H * 0.105,
      y1 = ry + rh + gp * 1.4,
      ch = H * 0.17,
      y2 = y1 + ch + gp * 1.4,
      bot = H - hs - gp * 1.4,
      kh = H * 0.235,
      y3 = bot - kh;
    return {
      wide,
      m,
      gp,
      hs,
      rib: [m, ry, W - m * 2, rh],
      cab: [m, y1, W - m * 2, ch],
      ctr: [m, y2, W - m * 2, y3 - gp * 1.4 - y2],
      chk: [m, y3, W - m * 2, kh],
    };
  }

  /* a hazard band edge to edge: stripes of ink on c, mirrored about the centre so they meet in a V (dir 1, the top
     band) or a Λ (dir -1, the bottom one), as on the EMERGENCY card; off marches them outward */
  function band(y, h, c, ink, dir, off = 0) {
    FR(0, y, W, h, c);
    const P = h * 2.2,
      sw = h * 0.9,
      o = ((off % P) + P) % P,
      y0 = dir > 0 ? y : y + h,
      y1 = dir > 0 ? y + h : y;
    X.fillStyle = ink;
    for (const sd of [1, -1]) {
      X.save();
      X.beginPath();
      X.rect(sd > 0 ? 0 : W / 2, y, W / 2, h);
      X.clip();
      if (sd < 0) {
        X.translate(W, 0);
        X.scale(-1, 1);
      }
      X.beginPath();
      for (let c0 = W / 2 - h - sw / 2 - o + P; c0 > -h - sw - P; c0 -= P) {
        X.moveTo(c0, y0);
        X.lineTo(c0 + sw, y0);
        X.lineTo(c0 + sw + h, y1);
        X.lineTo(c0 + h, y1);
        X.closePath();
      }
      X.fill();
      X.restore();
    }
  }

  /* ---------- the status ribbon ---------- */
  function status(lt) {
    const dsn = dis >= 0 ? '2-1' : '3-0';
    if (lt < tT) return { j: '審議中', e: 'DELIBERATING', k: 'b', on: blink8(lt), fl: false };
    if (lt < tB)
      return { j: '可決', e: 'ADOPTED ' + dsn, k: 'g', on: true, fl: !strobe(lt - tT, 24, [4, 4, 4, 4], false) };
    if (lt < tC)
      return { j: '自爆承認', e: 'AUTHORIZED', k: 'r', on: true, fl: !strobe(lt - tB, 24, [4, 4, 4, 4, 4], false) };
    const c = lt - tC,
      halted = lt >= tS;
    if (cancel && halted)
      return { j: '停止', e: 'SEQUENCE CANCELLED', k: 'g', on: true, fl: !strobe(lt - tS, 24, [4, 4, 4, 4], false) };
    const hot = halted || N - c <= 5;
    return { j: '作動中', e: 'SELF-DESTRUCT ACTIVE', k: 'r', on: true, fl: hot && flip(c, 4) };
  }
  function ribbon([x, y, w, h], g, lt) {
    const { gp, wide } = g,
      { fc } = phase(lt),
      st = status(lt),
      count = lt >= tC,
      can = cancel && lt >= tS,
      lw = Math.max(1.5, h * 0.03),
      // cells: title, state, evacuation order, request; two rows on a tall screen
      fr = wide ? [0.25, 0.28, 0.27, 0.2] : [0.5, 0.5, 0.58, 0.42],
      rows2 = !wide,
      ch = rows2 ? (h - gp) / 2 : h,
      cells = [];
    let cx = x;
    fr.forEach((f, i) => {
      const r = rows2 ? Math.floor(i / 2) : 0;
      if (rows2 && i === 2) cx = x;
      const cw = (w - gp * (rows2 ? 1 : 3)) * f;
      cells.push([cx, y + r * (ch + gp), cw, ch]);
      cx += cw + gp;
    });
    // title: 自爆装置 on the field colour
    {
      const [cx0, cy, cw] = cells[0],
        f = Math.min(ch * 0.5, cw * 0.13);
      FR(cx0, cy, cw, ch, fc);
      TI('自爆装置', cx0 + f * 0.35, cy + ch * 0.53, FM(f), '#000', 'left', 'middle', 1, f * 0.03);
      const ex = cx0 + f * 0.35 + MW('自爆装置', FM(f)) + f * 0.4,
        ew = cx0 + cw - ex - f * 0.3,
        e1 = 'SELF-DESTRUCT SYSTEM',
        e2 = count ? 'MAIN SEQUENCE // 主制御' : 'ACTIVATION RESOLUTION',
        ef = Math.min(
          ch * 0.26,
          fit(e1, z => FB(z, 900), ew, 99)
        );
      if (ew > 20) {
        TI(e1, ex, cy + ch * 0.36, FB(ef, 900), '#000', 'left', 'middle');
        TI(e2, ex, cy + ch * 0.68, FB(ef * 0.8, 800), '#000', 'left', 'middle');
      }
    }
    // the state: a tab, then the state in its colour; it flashes solid as it changes
    {
      const [sx, sy, sw] = cells[1],
        tw = Math.min(sw * 0.24, ch * 1.3),
        k = st.k;
      FR(sx, sy, tw, ch, A('a'));
      const tf = Math.min(ch * 0.3, tw * 0.3);
      TI('状態', sx + tw / 2, sy + ch * 0.36, FM(tf), '#000', 'center', 'middle', 1, 0.5);
      TI('STATUS', sx + tw / 2, sy + ch * 0.7, FB(tf * 0.62, 900), '#000', 'center', 'middle');
      const bx = sx + tw + lw,
        bw = sw - tw - lw;
      if (st.fl) FR(bx, sy, bw, ch, A(k));
      else SR(bx + lw / 2, sy + lw / 2, bw - lw, ch - lw, A(k), lw);
      if (st.on) {
        const c = st.fl ? '#000' : A(k),
          jf = Math.min(
            ch * 0.46,
            fit(st.j, z => FM(z), bw * 0.8, 999)
          ),
          ef = Math.min(
            ch * 0.24,
            fit(st.e, z => FB(z, 900), bw * 0.84, 99)
          );
        TI(st.j, bx + ch * 0.18, sy + ch * 0.38, FM(jf), c, 'left', 'middle', 1, jf * 0.03);
        TI(st.e, bx + ch * 0.18, sy + ch * 0.78, FB(ef, 900), c, 'left', 'middle');
      }
    }
    // the order: MAJORITY RULE while they vote, 総員退避 flashing through the count, 警報解除 after a cancel
    {
      const [ox, oy, ow] = cells[2],
        k = can ? 'g' : count ? 'b' : 'a',
        j = can ? '警報解除' : count ? '総員退避' : '多数決',
        e = can ? 'ALERT CLEARED' : count ? 'ALL PERSONNEL EVACUATE' : 'MAGI 3-WAY // MAJORITY RULE',
        show = !count || can || flip(lt, 1.5);
      FR(ox, oy, ow, ch, '#000');
      stripes(ox, oy, ow, ch * 0.16, A(k, 0.8), ch * 0.08, count && !can ? quant(lt, 12) * ch * 0.6 : 0);
      SR(ox + lw / 2, oy + lw / 2, ow - lw, ch - lw, A(k), lw);
      if (show) {
        const jf = Math.min(
            ch * 0.46,
            fit(j, z => FM(z), ow * 0.3, 999)
          ),
          ef = Math.min(
            ch * 0.3,
            fit(e, z => FB(z, 800), ow * 0.6, 99)
          );
        TI(j, ox + jf * 0.4, oy + ch * 0.6, FM(jf), A(k), 'left', 'middle', 1, jf * 0.03);
        TI(e, ox + ow - jf * 0.4, oy + ch * 0.6, FB(ef, 800), A(k), 'right', 'middle');
      }
    }
    // the request
    {
      const [qx, qy, qw] = cells[3],
        l1 = `REQUEST No.${req} // PRIORITY AAA`,
        l2 = 'FILE: SELF_DESTRUCT.SYS // EX_MODE ON',
        f = Math.min(ch * 0.22, fit(l2, FT, qw * 0.92, 99));
      SR(qx + 0.5, qy + 0.5, qw - 1, ch - 1, A('a', 0.6), 1);
      TI(l1, qx + qw - f * 0.6, qy + ch * 0.34, FT(f), A('a', 0.9), 'right', 'middle');
      TI(l2, qx + qw - f * 0.6, qy + ch * 0.7, FT(f), A('a', 0.9), 'right', 'middle');
    }
  }

  /* ---------- left wing: the three cabinets ---------- */
  function cabinets([x, y, w, h], g, lt) {
    const { gp, wide } = g,
      R = [];
    if (wide) {
      const ch = (h - gp * 2) / 3;
      for (let i = 0; i < 3; i++) R.push([x, y + i * (ch + gp), w, ch]);
    } else {
      const cw = (w - gp * 2) / 3;
      for (let i = 0; i < 3; i++) R.push([x + i * (cw + gp), y, cw, h]);
    }
    R.forEach((r, i) => cabinet(i, ...r, lt, wide));
    return R;
  }
  function cabinet(i, x, y, w, h, lt, wide) {
    if (lt < (3 + i) * AF) return;
    const [nm, no] = MAGI[i],
      voted = lt >= rt[i],
      lw = Math.max(1.5, Math.min(w, h) * 0.012),
      hh = h * (wide ? 0.2 : 0.16);
    FR(x, y, w, h, '#000');
    SR(x + lw / 2, y + lw / 2, w - lw, h - lw, A('a'), lw);
    // name plate with the number box
    FR(x, y, w, hh, A('a'));
    const nb = w > hh * 4.2 ? hh * 0.8 : 0,
      nf = Math.min(
        hh * 0.62,
        fit(nm, z => FB(z, 900), w - nb - hh * 0.6, 999, 0.88)
      );
    TI(nm, x + hh * 0.25, y + hh * 0.54, FB(nf, 900), '#000', 'left', 'middle', 0.88);
    if (nb) {
      FR(x + w - nb - hh * 0.1, y + hh * 0.1, nb, nb, '#000');
      TI(no, x + w - nb / 2 - hh * 0.1, y + hh * 0.53, FB(nb * 0.8, 900), A('a'), 'center', 'middle');
    }
    // working line and progress in 16 hard steps
    const sf = Math.max(5, Math.min(h * 0.075, w * 0.05)),
      pct = voted ? 100 : clamp(Math.floor(((lt - 0.4) / (rt[i] - 0.4)) * 100), 0, 99),
      wy = y + hh + sf * 1.1;
    TI(`MAGI-0${no} // ${voted ? 'RESOLVED' : 'COMPUTING'}`, x + sf * 0.6, wy, FT(sf), A('a', 0.85), 'left', 'middle');
    T(pct + '%', x + w - sf * 0.6, wy, FT(sf), A('a', 0.85), 'right', 'middle');
    const by = wy + sf * 0.9,
      bh = Math.max(3, h * 0.06),
      n = 16,
      lit = voted ? n : clamp(Math.floor(((lt - 0.4) / (rt[i] - 0.4)) * n), 0, n),
      cw = (w - sf * 1.2) / n;
    for (let m = 0; m < n; m++) {
      if (m < lit) FR(x + sf * 0.6 + m * cw + 1, by, cw - 2, bh, A(voted ? (yes[i] ? 'g' : 'r') : 'a', 0.85));
      else SR(x + sf * 0.6 + m * cw + 1.5, by + 0.5, cw - 3, bh - 1, A('a', 0.3), 1);
    }
    // the vote cell
    const vx = x + sf * 0.6,
      vy = by + bh + sf * 0.8,
      vw = w - sf * 1.2,
      vh = y + h - sf * 0.6 - vy,
      side = vw > vh * 2.6; // the English beside the word rather than under it
    if (!voted) {
      SR(vx, vy, vw, vh, A('a', 0.5), lw);
      if (blink8(lt)) {
        const jf = Math.min(
          vh * (side ? 0.5 : 0.42),
          fit('審議中', z => FM(z), vw * (side ? 0.4 : 0.86), 999)
        );
        if (side) {
          TI('審議中', vx + vh * 0.2, vy + vh / 2, FM(jf), A('b'), 'left', 'middle', 1, 0.5);
          const ef = Math.min(
            jf * 0.42,
            fit('DELIBERATING', z => FB(z, 800), vw * 0.42, 99)
          );
          TI('DELIBERATING', vx + vw - vh * 0.2, vy + vh / 2, FB(ef, 800), A('b'), 'right', 'middle');
        } else {
          TI('審議中', vx + vw / 2, vy + vh * 0.4, FM(jf), A('b'), 'center', 'middle', 1, 0.5);
          TI(
            'DELIBERATING',
            vx + vw / 2,
            vy + vh * 0.8,
            FB(Math.min(jf * 0.36, vw * 0.11), 800),
            A('b'),
            'center',
            'middle'
          );
        }
      }
      return;
    }
    once('v' + i, true, () => sfx(yes[i] ? 'ok' : 'ng'));
    const k = yes[i] ? 'g' : 'r',
      fl = strobe(lt - rt[i], 24, [4, 4, 4, 4]), // 3 a second at most: the cell is a large patch
      c = fl ? '#000' : A(k),
      wd = yes[i] ? '承認' : '否決',
      en = yes[i] ? 'APPROVED' : 'REJECTED';
    if (fl) FR(vx, vy, vw, vh, A(k, 0.8));
    else SR(vx + lw / 2, vy + lw / 2, vw - lw, vh - lw, A(k), lw * 2);
    if (side) {
      const jf = Math.min(
          vh * 0.62,
          fit(wd, z => FM(z), vw * 0.36, 999)
        ),
        ef = Math.min(
          jf * 0.42,
          fit(en, z => FB(z, 900), vw * 0.42, 99)
        );
      TI(wd, vx + vh * 0.2, vy + vh / 2, FM(jf), c, 'left', 'middle', 1, jf * 0.02);
      TI(en, vx + vw - vh * 0.2, vy + vh / 2, FB(ef, 900), c, 'right', 'middle');
    } else {
      const jf = Math.min(
        vh * 0.5,
        fit(wd, z => FM(z), vw * 0.8, 999)
      );
      TI(wd, vx + vw / 2, vy + vh * 0.42, FM(jf), c, 'center', 'middle', 1, jf * 0.02);
      TI(en, vx + vw / 2, vy + vh * 0.82, FB(Math.min(jf * 0.32, vw * 0.12), 900), c, 'center', 'middle');
    }
    // the dissent, overruled by the majority
    if (i === dis && lt >= tO && strobe(lt - tO, 24, [2, 2, 2, 2])) {
      once('ov', true, () => sfx('relay'));
      X.save();
      X.translate(vx + vw / 2, vy + vh / 2);
      X.rotate(-0.12);
      const sw = vw * (side ? 0.86 : 0.96),
        sh = vh * (side ? 0.8 : 0.6),
        of = Math.min(
          sh * (side ? 0.4 : 0.36),
          fit('OVERRULED', z => FB(z, 900), sw * (side ? 0.5 : 0.84), 999)
        );
      FR(-sw / 2, -sh / 2, sw, sh, 'rgba(0,0,0,.9)');
      SR(-sw / 2, -sh / 2, sw, sh, A('w'), Math.max(2, sh * 0.06));
      if (side) {
        T('OVERRULED', -sw * 0.04, 0, FB(of, 900), A('w'), 'right', 'middle');
        T('多数決 2-1', sw * 0.04, 0, FM(of * 0.75, 900), A('w'), 'left', 'middle');
      } else {
        T('OVERRULED', 0, -sh * 0.12, FB(of, 900), A('w'), 'center', 'middle');
        T('多数決 2-1', 0, sh * 0.26, FM(of * 0.6, 900), A('w'), 'center', 'middle');
      }
      X.restore();
    }
  }

  /* ---------- right wing: the check-list and the tally ---------- */
  function checklist([x, y, w, h], g, lt) {
    const { wide } = g,
      lw = Math.max(1.5, Math.min(w, h) * 0.008),
      on = lt >= tT,
      hh = Math.min(h * 0.09, w * 0.11),
      rh2 = h * (wide ? 0.2 : 0.24), // the tally box under the list
      ly = y + hh,
      lh = h - hh - rh2 - hh * 0.4,
      rh = lh / (COND.length + 0.9),
      colw = Math.min(w * 0.17, rh * 3),
      cx0 = x + w - colw * 3 - lw * 2,
      two = rh > Math.min(w * 0.06, 40) * 1.6, // room for the English under the Japanese
      rf = Math.max(4, Math.min(rh * (two ? 0.34 : 0.46), (cx0 - x) * 0.1));
    if (lt < 2 * AF) return;
    // header: the list's title, the three MAGI over their columns
    FR(x, y, w, hh, A('a'));
    TI('審議項目', x + hh * 0.3, y + hh * 0.54, FM(hh * 0.58), '#000', 'left', 'middle', 1, 0.5);
    const tw = MW('審議項目', FM(hh * 0.58)) + hh * 0.55;
    if (cx0 - x - tw > hh * 2)
      TI(
        'CHECK LIST',
        x + tw,
        y + hh * 0.56,
        FB(Math.min(hh * 0.4, (cx0 - x - tw) * 0.16), 900),
        '#000',
        'left',
        'middle'
      );
    for (let i = 0; i < 3; i++) {
      const cx = cx0 + i * colw + colw / 2;
      FR(cx - colw / 2 + 2, y + hh * 0.12, colw - 4, hh * 0.76, '#000');
      const lb = MAGI[i][0].slice(0, 3) + '·' + MAGI[i][1];
      TI(
        lb,
        cx,
        y + hh * 0.52,
        FB(
          Math.min(
            hh * 0.46,
            fit(lb, z => FB(z, 900), colw * 0.8, 99)
          ),
          900
        ),
        A('a'),
        'center',
        'middle'
      );
    }
    SR(x + lw / 2, y + lw / 2, w - lw, h - rh2 - hh * 0.4 - lw, A('a', 0.7), lw);
    // the rows
    COND.forEach(([j, e], k) => {
      const yy = ly + rh * (k + 0.45),
        my = yy + rh / 2;
      X.strokeStyle = A('a', 0.25);
      X.lineWidth = 1;
      L(x + rf * 0.5, yy + rh, x + w - rf * 0.5, yy + rh);
      if (two) {
        TI(j, x + rf * 0.6, my - rh * 0.15, FM(rf, 700), A('a'), 'left', 'middle');
        TI(
          e,
          x + rf * 0.6,
          my + rh * 0.24,
          FC(
            Math.min(
              rf * 0.72,
              fit(e, z => FC(z, 600), cx0 - x - rf, 99)
            ),
            600
          ),
          A('a', 0.7),
          'left',
          'middle'
        );
      } else {
        TI(j, x + rf * 0.6, my, FM(rf, 700), A('a'), 'left', 'middle');
        const ex = x + rf * 1.1 + MW(j, FM(rf, 700));
        if (cx0 - ex > rf * 4)
          TI(e, ex, my, FC(Math.min(rf * 0.66, (cx0 - ex) * 0.12), 600), A('a', 0.65), 'left', 'middle');
      }
      for (let i = 0; i < 3; i++) {
        const r = rows[i][k],
          vx = cx0 + i * colw + colw * 0.1,
          vw = colw * 0.8;
        once('r' + i + k, lt >= r.t, () => chatS('blip', 1500 + k * 160));
        if (lt < (3 + i) * AF) continue;
        if (lt < r.t) {
          if (lt < 0.4) continue;
          const c = Math.floor(lt * 12) % 3;
          for (let m = 0; m < 3; m++)
            FR(vx + vw * (0.15 + m * 0.27), my - rf * 0.15, rf * 0.3, rf * 0.3, m === c ? A('b') : A('a', 0.3));
        } else {
          const kk = r.v === 'OK' ? 'g' : r.v === 'NG' ? 'r' : 'b',
            fresh = lt - r.t < 2 * AF;
          if (fresh) FR(vx, yy + rh * 0.14, vw, rh * 0.72, A(kk));
          TI(r.v, vx + vw / 2, my, FB(Math.min(rh * 0.3, vw * 0.24), 900), fresh ? '#000' : A(kk), 'center', 'middle');
        }
      }
    });
    // the tally: 決議, the count of votes, then 可決 flashing in
    const rx = x,
      ry = y + h - rh2,
      rw = w,
      dv = rx + rw * 0.3,
      jf = Math.min(rh2 * 0.5, rw * 0.11),
      n = [0, 1, 2].filter(i => lt >= rt[i]),
      ny = n.filter(i => yes[i]).length,
      mid = dv + (rx + rw - dv) / 2;
    FR(rx, ry, rw, rh2, '#000');
    SR(rx + lw / 2, ry + lw / 2, rw - lw, rh2 - lw, on ? A('g') : A('a'), lw * 1.5);
    L(dv, ry, dv, ry + rh2);
    TI('決議', rx + rw * 0.15, ry + rh2 / 2, FM(jf), on ? A('g') : A('a'), 'center', 'middle', 1, jf * 0.02);
    if (on) {
      const fl = strobe(lt - tT, 24, [4, 4, 4, 4]);
      if (fl) FR(dv + 3, ry + 3, rx + rw - dv - 6, rh2 - 6, A('g', 0.7));
      const c = fl ? '#000' : A('g');
      TI('可決', mid - rw * 0.08, ry + rh2 * 0.5, FM(jf * 1.05), c, 'center', 'middle', 1, jf * 0.02);
      TI('ADOPTED', mid + rw * 0.17, ry + rh2 * 0.36, FB(jf * 0.4, 900), c, 'center', 'middle');
      TI(dis >= 0 ? '2-1' : '3-0', mid + rw * 0.17, ry + rh2 * 0.68, FB(jf * 0.5, 900), c, 'center', 'middle');
    } else {
      if (blink8(lt))
        TI('審議中', mid - rw * 0.08, ry + rh2 * 0.5, FM(jf * 0.8), A('b'), 'center', 'middle', 1, jf * 0.02);
      T(`${ny} : ${n.length - ny}`, mid + rw * 0.17, ry + rh2 * 0.5, FB(jf * 0.58, 900), A('a'), 'center', 'middle');
    }
  }

  /* ---------- centre: the resolution, then the count ---------- */
  // giant digits, each in a fixed cell so they don't shuffle as they change; returns the box they fill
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
  function centreVote([x, y, w, h], lt) {
    if (lt < 2 * AF) return;
    const on = lt >= tT,
      lw = Math.max(2, Math.min(w, h) * 0.008),
      fl = on && strobe(lt - tT, 24, [5, 5, 5, 5]), // 2.4 a second: the window is a large patch
      k = on ? 'g' : 'a';
    if (fl) FR(x, y, w, h, A('g'));
    else {
      SR(x + lw / 2, y + lw / 2, w - lw, h - lw, A(k), lw);
      SR(x + lw * 3, y + lw * 3, w - lw * 6, h - lw * 6, A(k, 0.4), 1);
    }
    const c = fl ? '#000' : A(k),
      hf = Math.min(h * 0.075, w * 0.06);
    TI('決議', x + hf, y + hf * 1.3, FM(hf), c, 'left', 'middle', 1, hf * 0.02);
    TI(
      'MAGI RESOLUTION // SELF-DESTRUCT',
      x + hf * 1.6 + MW('決議', FM(hf)),
      y + hf * 1.32,
      FB(hf * 0.55, 900),
      c,
      'left',
      'middle'
    );
    const n = [0, 1, 2].filter(i => lt >= rt[i]),
      ny = n.filter(i => yes[i]).length;
    if (!on) {
      if (blink8(lt)) {
        const jf = fit('審議中', z => FM(z), w * 0.66, h * 0.34);
        TI('審議中', x + w / 2, y + h * 0.43, FM(jf), A('b'), 'center', 'middle', 1, jf * 0.02);
        TI('DELIBERATING', x + w / 2, y + h * 0.66, FB(Math.min(h * 0.07, w * 0.07), 900), A('b'), 'center', 'middle');
      }
    } else {
      const jf = fit('可決', z => FM(z), w * 0.5, h * 0.4);
      TI('可決', x + w / 2, y + h * 0.43, FM(jf), c, 'center', 'middle', 1, jf * 0.03);
      TI(
        `ADOPTED // ${dis >= 0 ? 'MAJORITY 2-1' : 'UNANIMOUS 3-0'}`,
        x + w / 2,
        y + h * 0.68,
        FB(Math.min(h * 0.06, w * 0.05), 900),
        c,
        'center',
        'middle'
      );
    }
    // the tally: three lamps and the count
    const lr = Math.min(h * 0.04, w * 0.03),
      ly = y + h - lr * 3;
    for (let i = 0; i < 3; i++) {
      const lx = x + w / 2 + (i - 1) * lr * 4.2 - lr * 3;
      X.beginPath();
      X.arc(lx, ly, lr, 0, Math.PI * 2);
      X.fillStyle = fl ? '#000' : lt >= rt[i] ? A(yes[i] ? 'g' : 'r') : '#000';
      X.fill();
      X.strokeStyle = c;
      X.lineWidth = Math.max(1, lr * 0.25);
      X.stroke();
    }
    T(`${ny} : ${n.length - ny}`, x + w / 2 + lr * 8, ly, FB(lr * 2, 900), c, 'left', 'middle');
  }
  function centreCount([x, y, w, h], lt, wide) {
    const c = lt - tC,
      halted = lt >= tS,
      rem = halted ? rc : Math.max(0, N - quant(c, 24)),
      can = cancel && halted,
      zero = !cancel && halted,
      hot = !halted && rem <= 5;
    // the window: a red field with black type; in the last five seconds it inverts twice a second
    const fc = can ? A('g') : red(),
      inv = hot && flip(c, 4),
      bg = inv ? '#000' : fc,
      ink = inv ? fc : '#000',
      lw = Math.max(2, Math.min(w, h) * 0.008);
    FR(x, y, w, h, bg);
    if (inv) SR(x + lw / 2, y + lw / 2, w - lw, h - lw, fc, lw);
    const p = Math.min(w, h) * 0.05;
    // 自爆 / SELF-DESTRUCT, and the label line
    const jf = Math.min(h * 0.17, w * 0.12),
      en = 'SELF-DESTRUCT';
    TI('自爆', x + p, y + p * 0.6 + jf * 0.55, FM(jf), ink, 'left', 'middle', 1, jf * 0.03);
    const ex = x + p + MW('自爆', FM(jf)) + p * 0.6;
    const enf = FB(
        Math.min(
          jf * 0.42,
          fit(en, z => FB(z, 900), x + w - p - ex, 99)
        ),
        900
      ),
      rq = `REQ ${req} // MAGI ${dis >= 0 ? '2-1' : '3-0'}`;
    TI(en, ex, y + p * 0.6 + jf * 0.36, enf, ink, 'left', 'middle');
    const lf = Math.min(jf * 0.3, w * 0.035),
      j = can ? '自爆中止' : '自爆まで 残り時間',
      e = can ? 'COUNT HALTED' : 'TIME TO SELF-DESTRUCT';
    TI(j, ex, y + p * 0.6 + jf * 0.82, FM(lf), ink, 'left', 'middle', 1, lf * 0.02);
    TI(e, ex + MW(j, FM(lf)) + lf * 0.6, y + p * 0.6 + jf * 0.84, FB(lf * 0.7, 900), ink, 'left', 'middle');
    if (ex + MW(en, enf) + MW(rq, FT(lf * 0.8)) + p < x + w - p)
      TI(rq, x + w - p, y + p * 0.6 + jf * 0.36, FT(lf * 0.8), ink, 'right', 'middle');
    // the digits
    const s = `${pad(Math.floor(rem / 60))}:${pad(Math.floor(rem % 60))}:${pad(Math.floor((rem * 100) % 100))}`,
      top = y + p * 0.6 + jf * 1.15,
      ah = h * 0.2, // the bar and the abort box under the digits
      bot = y + h - ah - p * 0.4;
    let dcol = ink;
    if (zero) dcol = flip(lt - tS, 4) ? A('w') : '#000';
    const box = digits(s, x + w / 2, (top + bot) / 2, w - p * 2, (bot - top) * 0.92, dcol);
    // CANCELLED, stamped over the halted count
    if (can && strobe(lt - tS, 24, [4, 4, 4, 4, 4, 4])) {
      X.save();
      X.translate(x + w / 2, box[1] + box[3] / 2);
      X.rotate(-0.07);
      const sw = w * 0.78,
        sh = box[3] * 1.15,
        cf = Math.min(
          sh * 0.36,
          fit('CANCELLED', z2 => FB(z2, 900), sw * 0.84, 999)
        );
      FR(-sw / 2, -sh / 2, sw, sh, '#000');
      SR(-sw / 2, -sh / 2, sw, sh, A('g'), Math.max(2, sh * 0.05));
      TS('自爆中止', 0, -sh * 0.17, FM(cf * 0.9), A('g'), cf * 0.02, 'center', 'middle');
      T('CANCELLED', 0, sh * 0.25, FB(cf, 900), A('g'), 'center', 'middle');
      X.restore();
    }
    // one cell per second
    const sy = bot + p * 0.1,
      sh = Math.max(4, ah * 0.2),
      cw = (w - p * 2) / N,
      left = Math.ceil(rem - 1e-6);
    for (let i = 0; i < N; i++) {
      const on = i < left && !(i === left - 1 && !halted && flip(lt, 6));
      if (on) FR(x + p + i * cw + 1, sy, cw - 2, sh, ink);
      else SR(x + p + i * cw + 1.5, sy + 0.5, cw - 3, sh - 1, ink, 1);
    }
    // the abort code: keyed in on a cancel; refused in the last seconds otherwise
    {
      const keying = cancel && lt >= tK,
        kk = keying ? 'g' : !cancel && rem < 2.5 ? 'r' : 'a',
        bh = ah * 0.62,
        bw = Math.min(w - p * 2, bh * (wide ? 7.5 : 6.4)),
        bx = x + w / 2 - bw / 2,
        by = sy + sh + ah * 0.1,
        f = Math.min(bh * 0.34, bw * 0.07);
      FR(bx, by, bw, bh, can ? A('g') : '#000');
      if (!can) SR(bx + 1, by + 1, bw - 2, bh - 2, A(kk), Math.max(1.5, bh * 0.05));
      else SR(bx + 1, by + 1, bw - 2, bh - 2, '#000', Math.max(1.5, bh * 0.05));
      const tc = can ? '#000' : A(kk);
      TI('解除コード', bx + f * 0.5, by + bh * 0.3, FM(f * 0.9, 900), tc, 'left', 'middle');
      TI(
        can ? 'ACCEPTED' : kk === 'r' ? 'LOCKED OUT' : 'ABORT CODE',
        bx + f * 0.5,
        by + bh * 0.72,
        FB(f * 0.8, 800),
        tc,
        'left',
        'middle'
      );
      const cb = Math.min(bh * 0.62, bw * 0.11),
        x1 = bx + bw - f * 0.5 - cb * 4 - cb * 0.3 * 3;
      for (let m = 0; m < 4; m++) {
        const cx = x1 + m * cb * 1.3,
          cy = by + bh / 2 - cb / 2,
          tm = tK + m * 0.17,
          typed = keying && lt >= tm;
        if (cancel) once('ty' + m, lt >= tm, () => sfx('type'));
        if (!can) SR(cx, cy, cb, cb, A(kk, 0.7), 1);
        const chv = typed ? code[m] : flip(lt, 3) ? '_' : '';
        if (chv) TI(chv, cx + cb / 2, cy + cb * 0.55, FB(cb * 0.78, 900), tc, 'center', 'middle');
      }
    }
    // sounds
    once('arm', true, () => sfx('lock'));
    if (!halted) once('s' + Math.ceil(rem), true, () => sfx('tick', rem <= 5));
    once('hot', hot, () => sfx('alarm3'));
    once('can', can, () => (sfx('ok'), sfx('stamp')));
    once('zero', zero, () => sfx('alarm'));
  }

  // the bus from the wings into the centre, lit green once the vote is carried
  function bus(g, cabs, lt) {
    if (lt < 6 * AF) return;
    const { ctr, chk, wide, gp } = g,
      on = lt >= tT,
      lw = Math.max(1.5, H * 0.004);
    X.strokeStyle = on ? A('g') : A('a', 0.6);
    X.lineWidth = lw;
    const dot = (x, y, i) => {
      const r = Math.max(3, Math.min(W, H) * 0.008);
      X.beginPath();
      X.arc(x, y, r, 0, Math.PI * 2);
      X.fillStyle = lt >= rt[i] ? A(yes[i] ? 'g' : 'r') : '#000';
      X.fill();
      X.stroke();
    };
    if (wide) {
      const sx = ctr[0] - gp,
        my = ctr[1] + ctr[3] / 2;
      cabs.forEach(([x, y, w, h], i) => L(x + w, y + h * 0.7, sx, y + h * 0.7));
      L(sx, cabs[0][1] + cabs[0][3] * 0.7, sx, cabs[2][1] + cabs[2][3] * 0.7);
      L(sx, my, ctr[0], my);
      cabs.forEach(([x, y, w, h], i) => dot(x + w + (sx - x - w) / 2, y + h * 0.7, i));
      const rx = chk[0],
        ry = chk[1] + chk[3] * 0.9;
      L(ctr[0] + ctr[2], ry, rx, ry);
    } else {
      const by = ctr[1] - gp * 0.7;
      cabs.forEach(([x, y, w, h], i) => {
        L(x + w / 2, y + h, x + w / 2, by);
        dot(x + w / 2, y + h + (by - y - h) / 2, i);
      });
      L(cabs[0][0] + cabs[0][2] / 2, by, cabs[2][0] + cabs[2][2] / 2, by);
      L(W / 2, by, W / 2, ctr[1]);
      L(W / 2, ctr[1] + ctr[3], W / 2, chk[1]);
    }
  }

  // 自爆 承認: on and off 4 anime frames each, three times, then held
  function banner(lt) {
    once('bn', true, () => sfx('klaxon'));
    if (!strobe(lt - tB, 24, [4, 4, 4, 4, 4])) return;
    const bh = Math.min(H * 0.38, W * 0.34),
      by = H / 2 - bh / 2,
      sb = bh * 0.13,
      word = '自爆 承認',
      wf = fit(word, z => FM(z), W * 0.76, bh * 0.52),
      sub = dis >= 0 ? 'SELF-DESTRUCT AUTHORIZED // MAJORITY 2-1' : 'SELF-DESTRUCT AUTHORIZED // UNANIMOUS 3-0';
    FR(0, by, W, bh, '#000');
    band(by, sb, red(), '#000', 1);
    band(by + bh - sb, sb, red(), '#000', -1);
    TI(word, W / 2, by + bh * 0.47, FM(wf), A('r'), 'center', 'middle', 1, wf * 0.03);
    TI(
      sub,
      W / 2,
      by + bh * 0.75,
      FB(
        Math.min(
          bh * 0.07,
          fit(sub, z => FB(z, 800), W * 0.86, 99)
        ),
        800
      ),
      A('r'),
      'center',
      'middle'
    );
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
    const f = Math.min(
        H * 0.06,
        fit('NO SIGNAL', z => FB(z, 900), W * 0.5, 999)
      ),
      w = Math.max(MW('信号途絶', FM(f)), MW('NO SIGNAL', FB(f * 0.7, 900))) + f * 1.4,
      h = f * 2.6;
    FR(W / 2 - w / 2, H / 2 - h / 2, w, h, '#000');
    SR(W / 2 - w / 2, H / 2 - h / 2, w, h, A('w', 0.85), Math.max(1.5, f * 0.08));
    TI('信号途絶', W / 2, H / 2 - f * 0.45, FM(f), A('w', 0.9), 'center', 'middle');
    TI('NO SIGNAL', W / 2, H / 2 + f * 0.62, FB(f * 0.7, 900), A('w', 0.9), 'center', 'middle');
  }

  return flickered({
    dur,
    draw(lt) {
      FR(0, 0, W, H, '#000');
      once('in', true, () => sfx('chatter'));
      once('lit', lt >= 0.4, () => sfx('relay'));
      once('tT', lt >= tT, () => sfx('stamp'));
      if (!cancel && lt >= tW) return drawLost(lt);
      const g = geo(),
        { fc } = phase(lt),
        running = lt >= tC && lt < tS;
      // hazard chevrons along the top and bottom edges, marching outward on twos while the count runs
      if (lt >= 2 * AF) {
        const off = lt >= tC ? quant(Math.min(lt, tS) - tC, 12) * g.hs * 3 : 0;
        band(0, g.hs, fc, '#000', 1, running ? off : 0);
        band(H - g.hs, g.hs, fc, '#000', -1, running ? off : 0);
        ribbon(g.rib, g, lt);
      }
      const cabs = cabinets(g.cab, g, lt);
      checklist(g.chk, g, lt);
      bus(g, cabs, lt);
      if (lt < tC) {
        centreVote(g.ctr, lt);
        if (lt >= tB) banner(lt);
      } else centreCount(g.ctr, lt, g.wide);
    },
  });
});
