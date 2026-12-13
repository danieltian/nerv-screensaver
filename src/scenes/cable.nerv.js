import { X } from '../core/canvas.js';
import { TAU, clamp, flip, hash, mkOnce, pad, pick, quant, ri, rr } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FM, T, fit } from '../core/type.js';
import { FR, SR, flickered, lbox, seven } from '../core/draw.js';
import { big, cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24,
  fr = t => Math.round(t * 24) * AF;

/* Umbilical cable, NERV version: the giant word card (DANGER 8875: a coloured field, a black band across it with
   the word giant in the field's colour, the same kanji boxed above and below).
   - the card reads EXTERNAL on green while the cable feeds the unit; its field turns red at the snag and swaps
     red ↔ black at 2.5 a second once the tension is over the limit; the cable parts (or is purged) with one white
     cel and the card flips to INTERNAL on yellow; a reconnection flips it back to EXTERNAL;
   - the cable as one thick line from the power station to the unit, paying out (a tick every 200 m, the four
     junction boxes), red past the snag under tension, parted at the snag (dark to the station, red past the
     break), or dropped at the unit by the purge; on a reconnection the unit walks to the spare socket and a short
     new line lights pin by pin;
   - the internal battery's time as a giant seven-segment countdown from 5:00, dim while the cable feeds;
   - the title and the status boxed in the top corners, the tension readout over the cable.
   Same timeline, endings (?v=cut|purge|reconnect) and sounds as the original (cable.js). */
EVN('cable', { tv: 1.4, eoe: 1.1, rb: 1.2 }, 'battle', () => {
  // ---- the original's setup, copied draw for draw (the slider replays the same random state) ----
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    rv = rr(0, 1),
    end = ['cut', 'purge', 'reconnect'].includes(pin) ? pin : rv < 0.45 ? 'cut' : rv < 0.7 ? 'purge' : 'reconnect',
    unit = pick(['00', '01', '02', '01']),
    reel = pad(ri(1, 12)),
    sock = 'B-' + pad(ri(1, 24)),
    cap0 = pick([2000, 2200, 2500]), // m on the reel
    sd = rr(0, 99),
    clk0 = ri(2, 40) * 60 + ri(0, 59);
  const NP = 7,
    pts = [[0.07, rr(0.66, 0.84)]];
  for (let k = 1; k < NP; k++) {
    const py = pts[k - 1][1];
    pts.push([0.07 + (0.8 * k) / (NP - 1) + rr(-0.03, 0.03), clamp(py + rr(-0.24, 0.2), 0.14, 0.86)]);
  }
  const Lr = cap0 * rr(0.82, 0.9);
  const recon = end === 'reconnect',
    purge = end === 'purge',
    tW0 = fr(recon ? rr(3.9, 4.3) : rr(5.0, 5.5)), // the cable snags
    tPg = purge ? fr(tW0 + rr(1.0, 1.2)) : 0, // purge command
    tCut = purge ? tPg + 18 * AF : fr(tW0 + (recon ? rr(1.25, 1.4) : rr(1.4, 1.65))), // the cable parts (or is free)
    tSw = tCut + 3 * AF, // the source switches to internal
    tRc0 = recon ? fr(tCut + rr(2.2, 2.5)) : 1e9, // plugging into the spare socket
    tRc1 = recon ? tRc0 + 18 * AF : 1e9,
    tEnd = recon ? tRc1 : purge ? tCut + 0.5 : tCut + 1.0,
    dur = tEnd + (recon ? 2.4 : 2.7);
  const P0 = Lr * rr(0.3, 0.38),
    v = rr(68, 84),
    w0 = 1.4,
    pa = rr(0, TAU),
    Am = (0.12 * v) / w0,
    run = q => P0 + v * q + Am * (Math.sin(w0 * q + pa) - Math.sin(pa)),
    PW = run(tW0),
    payout = q => (q < tW0 ? run(q) : PW + v * Math.min(q - tW0, 0.8) - (v / 1.6) * Math.min(q - tW0, 0.8) ** 2),
    PE = payout(99), // where the unit stops
    mS = PW - Lr * rr(0.07, 0.12); // the snag (and the break), behind the unit
  // the spare socket: to one side of where the unit stops (the original's map draws)
  const skDir = (rr(0.07, 0.12), pick([-1, 1]));
  pick([-1, 1]);
  rr(0.15, 0.22);
  const tWk0 = tCut + 0.5,
    tWk1 = tRc0 - 0.2;
  const JB = [0.2, 0.42, 0.64, 0.86].map((f, i) => ({ i, m: (f + rr(-0.03, 0.03)) * Lr }));
  const Tn = rr(140, 180),
    Tpk = rr(455, 480),
    TW = 300,
    TL = 400;
  function tension(q) {
    const n = (hash(Math.floor(q * 12) * 1.37 + sd) - 0.5) * 34 + 22 * Math.sin(q * 2.3 + sd);
    if (q < tW0) return Tn + n;
    if (recon && q >= tRc1) return 40 + n * 0.3;
    if (q >= tCut) return 0;
    const u = clamp((q - tW0) / 1.5, 0, 1),
      tt = Tn + (Tpk - Tn) * u ** 1.5 + n * 0.5;
    if (purge && q >= tPg) return (tPg < q ? tension(tPg - 1e-6) : tt) * (1 - (q - tPg) / (tCut - tPg));
    return tt;
  }
  let tOver = 1e9;
  for (let f = Math.round(tW0 * 24); f < Math.round(tCut * 24); f++)
    if (tension(f * AF) >= TL) {
      tOver = f * AF;
      break;
    }
  const internal = lt => lt >= tSw && lt < tRc1;
  function pinSt(k, lt) {
    if (purge && lt >= tPg) return lt >= tPg + k * 2 * AF ? 'off' : 'on';
    if (lt >= tRc0) return lt >= tRc0 + k * 2 * AF ? 'on' : 'dead';
    if (lt >= tCut) return 'dead';
    return 'on';
  }
  const fin = recon
      ? ['RECONNECTED', '再接続', 'EXTERNAL POWER RESTORED', '外部電源復旧', 'g']
      : purge
        ? ['CABLE PURGED', 'ケーブル排除 内部電源に切替', 'CABLE PURGED', 'SWITCHING TO INTERNAL POWER', 'r']
        : ['CABLE SEVERED', 'ケーブル切断 内部電源に切替', 'CABLE SEVERED', 'SWITCHING TO INTERNAL POWER', 'r'],
    PH = [
      [0, 'POWER FEED NORMAL', '給電中', 'a'],
      [tW0, 'TENSION WARNING', '張力異常', 'r'],
    ];
  if (purge) PH.push([tPg, 'UMBILICAL PURGE', 'ケーブル排除', 'b']);
  else PH.push([tCut, 'CABLE SEVERED', 'ケーブル切断', 'r']);
  if (recon) PH.push([tCut + 1.0, 'INTERNAL POWER', '内部電源', 'b'], [tRc0, 'CONNECTING', '接続中', 'b']);
  PH.push([tEnd, 'FIN', '', fin[4]]);
  const phase = lt => {
    let i = 0;
    while (i + 1 < PH.length && lt >= PH[i + 1][0]) i++;
    return i;
  };
  // the original's map terrain (hills, river): drawn only there, its draws kept for the random state
  for (let k = 0; k < 3; k++) void [rr(0.15, 0.85), rr(0.2, 0.8), rr(0.05, 0.08), ri(4, 6), rr(0, TAU), rr(0, TAU)];
  void [rr(0.2, 0.8), rr(0.05, 0.12), rr(3, 6), rr(0, TAU)];
  void clk0;

  const fits = new Map(),
    fitW = (s, mw, mh, sx) => {
      const k = s + '|' + mw + '|' + mh;
      if (!fits.has(k))
        fits.set(
          k,
          fit(s, z => FB(z / 0.72, 900), mw, mh, sx)
        );
      return fits.get(k);
    };

  return flickered({
    dur,
    draw(lt) {
      const q = quant(lt, 12),
        P = payout(q);
      once('in', true, () => sfx('stat'));
      once('m' + Math.floor(P / 200), lt < tW0, () => chatS('tick'));
      for (const b of JB) once('jb' + b.i, P >= b.m && b.m > P0, () => chatS('blip', 1900));
      once('snag', lt >= tW0, () => (sfx('relay'), sfx('alarm')));
      once('over', lt >= tOver, () => sfx('ng'));
      if (purge) {
        once('pg', lt >= tPg, () => sfx('relay'));
        for (let k = 0; k < 9; k++) once('pn' + k, lt >= tPg + k * 2 * AF, () => chatS('relay'));
      }
      once('cut', lt >= tCut, () => (purge ? sfx('lock') : sfx('stamp'), sfx('down')));
      once('sw', lt >= tSw, () => sfx('field'));
      if (recon) {
        for (let k = 0; k < 9; k++) once('rn' + k, lt >= tRc0 + k * 2 * AF, () => chatS('lock'));
        once('rc', lt >= tRc1, () => sfx('ok'));
      } else once('end', lt >= tEnd, () => sfx('alarm3'));

      const { w, h, port } = stage(),
        M = port ? 40 : 56,
        O = A('a'),
        pi = phase(lt),
        [tBeg, en0, jp0, k0] = PH[pi],
        isFin = en0 === 'FIN',
        tens = tension(q),
        intl = internal(lt);

      // ---- the corners: the title, the status ----
      cap(
        'UMBILICAL CABLE',
        'アンビリカルケーブル   REEL ' + reel + ' → UNIT-' + unit,
        M,
        port ? 56 : 30,
        port ? 28 : 24
      );
      {
        const white = en0 === 'CABLE SEVERED' && lt - tBeg < AF,
          blank = pi > 0 && lt - tBeg < 2 * AF && !white,
          inv = isFin
            ? lt - tBeg > 1.2 || flip(lt - tBeg, 5)
            : (en0 === 'TENSION WARNING' && lt >= tOver) || en0 === 'CABLE SEVERED'
              ? flip(lt - (en0 === 'CABLE SEVERED' ? tBeg : tOver), 5)
              : false,
          en = isFin ? (recon ? fin[0] + ' // ' + fin[2] : fin[2] + ' — ' + fin[3]) : en0,
          jp = isFin ? fin[1] : jp0,
          fs = port ? 26 : 22,
          sx = port ? M : w - M,
          sy = port ? 190 : 30,
          al = port ? 'left' : 'right';
        if (white) lbox(en, sx, sy, fs, 'w', true, al);
        else if (!blank) {
          lbox(en, sx, sy, fs, k0, inv, al, '#000');
          T(jp, sx, sy + fs * 2.35, FM(fs * 0.8), A(k0), al);
        }
      }

      // ---- the card: a field, a black band, the word giant in the field's colour, the kanji boxed ----
      const cy0 = port ? 330 : 108,
        cy1 = port ? 860 : 430,
        bh = port ? 250 : 164,
        bm = (cy0 + cy1) / 2,
        snag = lt >= tW0 && lt < tCut,
        over = lt >= tOver && lt < tCut,
        white = lt >= tCut && lt < tCut + AF,
        white2 = recon && lt >= tRc1 && lt < tRc1 + AF,
        word = intl ? 'INTERNAL' : 'EXTERNAL',
        kj = intl ? '内部電源' : '外部電源',
        fk = intl ? 'b' : snag ? 'r' : 'g',
        dark = over && !flip(lt - tOver, 5);
      if (white || white2) FR(0, cy0, w, cy1 - cy0, A('w'));
      else {
        const fc = dark ? '#000' : A(fk),
          ink = dark ? A(fk) : '#000';
        FR(0, cy0, w, cy1 - cy0, fc);
        if (dark) {
          FR(0, cy0, w, 4, A(fk));
          FR(0, cy1 - 4, w, 4, A(fk));
        }
        FR(0, bm - bh / 2, w, bh, '#000');
        const wh = Math.min(bh * 0.74, fitW(word, w - 2 * M - 40, bh * 0.74, 0.86));
        big(word, w / 2, bm + wh / 2, wh, A(fk), 'center', 0.86);
        // the kanji, boxed, above and below the band
        const ks = Math.min(((cy1 - cy0 - bh) / 2) * 0.56, 64),
          kw = ks * 4.6,
          ky = [cy0 + (bm - bh / 2 - cy0) / 2, bm + bh / 2 + (cy1 - bm - bh / 2) / 2];
        for (const y of ky) {
          SR(w / 2 - kw / 2, y - ks * 0.72, kw, ks * 1.44, ink, 3);
          T(kj, w / 2, y + 2, FM(ks), ink, 'center', 'middle');
        }
      }

      // ---- the cable: one thick line, the station at the left, the unit on its end ----
      const ly = port ? 1080 : 560,
        x0 = M + (port ? 120 : 150),
        x1 = w - M - (port ? 60 : 90),
        xm = m => x0 + (clamp(m, 0, Lr) / Lr) * (x1 - x0),
        ux = xm(P),
        xs = xm(mS),
        LW = port ? 16 : 14;
      // the station
      FR(M, ly - 40, x0 - M - 10, 80, O);
      T('POWER', M + (x0 - M - 10) / 2, ly - 6, FB(port ? 22 : 20, 900), '#000', 'center', 'alphabetic', 0.8);
      T('発電所', M + (x0 - M - 10) / 2, ly + 22, FM(port ? 18 : 17), '#000', 'center', 'middle');
      // the planned route, a thin dashed line to the reel's end
      pen(A('a', 0.4), 2, [10, 8]);
      X.beginPath();
      X.moveTo(x0, ly);
      X.lineTo(x1, ly);
      X.stroke();
      X.setLineDash([]);
      // a tick every 200 m and the junction boxes, under the line
      pen(O, 2);
      X.beginPath();
      for (let m = 200; m < Lr; m += 200) {
        const x = xm(m);
        X.moveTo(x, ly + LW / 2 + 8);
        X.lineTo(x, ly + LW / 2 + (m % 1000 ? 20 : 32));
      }
      X.stroke();
      const tf = FB(port ? 17 : 15, 900);
      for (let m = 1000; m < Lr; m += 1000) T(m + 'm', xm(m), ly + LW / 2 + 52, tf, O, 'center');
      // the cable itself
      const parted = lt >= tCut && !purge,
        dropped = purge && lt >= tCut,
        hot = snag ? (over ? (flip(lt, 5) ? A('r') : A('b')) : A('r')) : null,
        live = lt < tCut ? O : A('a', 0.3);
      if (!parted && !dropped) {
        FR(x0, ly - LW / 2, (snag ? xs : ux) - x0, LW, live);
        if (snag) FR(xs, ly - LW / 2, ux - xs, LW, hot);
      } else if (parted) {
        FR(x0, ly - LW / 2, xs - 8 - x0, LW, A('a', 0.3));
        FR(xs + 8, ly - LW / 2, ux - xs - 8, LW, A('r'));
      } else FR(x0, ly - LW / 2, ux - 26 - x0, LW, A('a', 0.3));
      // the junction boxes the cable has reached
      for (const b of JB) {
        const x = xm(b.m),
          on = P >= b.m;
        FR(x - 10, ly - 18, 20, 36, on ? (lt < tCut ? O : A('a', 0.3)) : '#000');
        SR(x - 10, ly - 18, 20, 36, O, 2);
      }
      // the snag: a red cross on the line, boxed SNAG
      if (lt >= tW0) {
        pen(A('r'), 4);
        X.beginPath();
        X.moveTo(xs - 16, ly - 26);
        X.lineTo(xs + 16, ly + 26);
        X.moveTo(xs + 16, ly - 26);
        X.lineTo(xs - 16, ly + 26);
        X.stroke();
        lbox(parted ? 'BREAK' : 'SNAG', xs, ly - 78, port ? 20 : 18, 'r', parted, 'center', '#000');
      }
      // the unit: a block on the cable's end, or walking to the spare socket and plugging in
      let ubx = ux,
        uby = ly;
      const sky = ly + (port ? 170 : 130),
        skx = clamp(ux + skDir * (port ? 150 : 200), x0 + 80, x1);
      if (recon && lt >= tCut + 0.2) {
        // the socket
        const kS = lt >= tRc1 ? 'g' : 'b';
        SR(skx - 34, sky - 22, 68, 44, A(kS), 3);
        T('SOCKET ' + sock, skx + 46, sky + 7, FB(port ? 20 : 17, 900), A(kS), 'left');
        if (q >= tWk0) {
          const u = clamp((q - tWk0) / (tWk1 - tWk0), 0, 1),
            l1 = Math.abs(skx - ux),
            l2 = sky - 60 - ly,
            d = u * (l1 + l2);
          ubx = d <= l1 ? ux + Math.sign(skx - ux) * d : skx;
          uby = d <= l1 ? ly : ly + (d - l1);
        }
        // the new short line, lit pin by pin
        if (lt >= tRc0) {
          let n = 0;
          for (let k = 0; k < 9; k++) if (pinSt(k, lt) === 'on') n++;
          FR(skx - LW / 2, sky - 22 - (60 * n) / 9, LW, (60 * n) / 9, A('g'));
        }
      }
      const uk = snag ? 'r' : intl ? 'b' : lt >= tRc1 ? 'g' : 'a',
        us = port ? 56 : 48;
      FR(ubx - us / 2, uby - us / 2, us, us, A(uk));
      T(unit, ubx, uby + 1, FB(us * 0.5, 900), '#000', 'center', 'middle');
      T('UNIT-' + unit, ubx, uby - us / 2 - 12, FB(port ? 20 : 17, 900), A(uk), 'center');
      // the tension, over the cable's right end
      {
        const rx = w - M,
          ry = ly - (port ? 96 : 44),
          kk = tens >= TL ? 'r' : tens >= TW ? 'b' : 'a',
          th = port ? 52 : 44;
        T('TENSION  張力   WARN ' + TW + ' / LIMIT ' + TL, rx, ry - th - 10, FB(port ? 18 : 16, 900), O, 'right');
        T('kN', rx, ry, FB(port ? 26 : 22, 900), O, 'right');
        T(pad(Math.round(tens), 3), rx - (port ? 40 : 34), ry, FB(th / 0.72, 900), A(kk), 'right', 'alphabetic', 0.7);
        T('PAYOUT  ' + pad(Math.round(P), 4) + ' m', M, ly + (port ? 110 : 96), FB(port ? 22 : 18, 900), O);
      }

      // ---- the internal battery: a giant countdown from 5:00 ----
      {
        const it = lt >= tRc1 ? tRc1 - tSw : Math.max(0, q - tSw),
          left = Math.max(0, 300 - (intl || lt >= tRc1 ? it : 0)),
          cs = Math.floor(left * 100),
          ac = pad(Math.floor(cs / 6000)) + ':' + pad(Math.floor(cs / 100) % 60) + ':' + pad(cs % 100),
          dh = port ? 168 : 150,
          dx = port ? w / 2 : w - M,
          dy = port ? Math.min(h - 300, 1520) : 712,
          on = intl ? A('b') : A('a', 0.3);
        T(
          'ACTIVE TIME REMAINING',
          port ? M : w - M - dh * 4.84 - 20,
          dy - (port ? 70 : 8),
          FB(port ? 26 : 22, 900),
          intl ? A('b') : A('a', 0.5),
          port ? 'left' : 'right',
          'alphabetic',
          0.9
        );
        T(
          '活動限界まで',
          port ? M : w - M - dh * 4.84 - 20,
          dy + (port ? -36 : 30),
          FM(port ? 24 : 22),
          intl ? A('b') : A('a', 0.5),
          port ? 'left' : 'right',
          'middle'
        );
        seven(ac, dx, dy, dh, on, 'rgba(0,0,0,0)', port ? 'center' : 'right');
      }
      X.restore();
    },
  });
});
