import { X } from '../core/canvas.js';
import { A } from '../core/era.js';
import { chance, clamp, mkOnce, n1, pad, quant, ri, rr, shuffle, strobe } from '../core/util.js';
import { FB, FC, FM, MW, T } from '../core/type.js';
import { FR, SR, flickered, lbox, stripes } from '../core/draw.js';
import { big, cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const ZR = [
  [0.3, 0.6, 6.45, 4.8],
  [6.45, 0.6, 12.6, 4.8],
  [0.3, 4.8, 6.45, 9.0],
  [6.45, 4.8, 12.6, 9.0],
];
const ZN = [
  ['COMPUTER ROOM A', '電算室A'],
  ['COMPUTER ROOM B', '電算室B'],
  ['CABLE VAULT', 'ケーブル室'],
  ['UPS ROOM', '無停電電源室'],
  ['TAPE LIBRARY', 'テープ庫'],
  ['SWITCHGEAR', '配電盤室'],
  ['MAGI ANNEX', 'MAGI別室'],
];
const SEQ = [
  ['DETECT', '感知'],
  ['CONFIRM', '確認'],
  ['EVACUATE ZONE', '退避'],
  ['DAMPERS CLOSED', 'ダンパー閉'],
  ['DISCHARGE', '放出'],
  ['HOLD', '保持'],
];
const NCYL = 5,
  P_FULL = 15.0,
  P_STEPS = [15.0, 10.4, 6.1, 2.9, 0.9];

/* a short portrait or narrow landscape screen: the layout drawn at its least size (900 × H0, or 1200 × 900) and
   scaled down to fit, centred on the black */
function fitStage({ w, h, port }, H0) {
  const s = port ? Math.min(1, h / H0) : Math.min(1, w / 1200);
  if (s < 1) {
    if (port) {
      X.translate((w - w * s) / 2, 0);
      h = H0;
    } else {
      X.translate(0, (h - h * s) / 2);
      w = 1200;
    }
    X.scale(s, s);
  }
  return { w, h, port };
}

/* Fire suppression, NERV version: the DANGER card (8875). The seconds to agent release are a giant word across a
   black band through a slab of colour, a boxed kanji above it and another below, as 危険 / DANGER / 危険 is:
   - armed, the slab is not lit: the preset 06.00 dim in the band, 自動放出 / 監視中 (予備警報, 火災確認 as the
     detectors trip) in outline;
   - the evacuation alarm cuts the slab in red: 放出まで / SECONDS TO AGENT RELEASE, the count running in red, 退避
     under it; in the last three seconds the slab swaps red and black at 2 a second;
   - at zero the band inverts for two drawings and reads the agent discharged in percent, then 保持 (yellow) and
     消火完了 (green); the manual-hold variant (?v=abort) freezes the digits, flashing at 2 a second, on a yellow slab
     (手動停止, then 放出中止).
   The four zones under it as a short row of fat bars (each one's smoke, its heat over it, its damper's blade
   turning shut in three drawings above it, the fire zone red, hatched while the agent floods it); the agent bank's
   pressure and the sequence step at the right; the stage stamped in at the top right with three flashes.
   Same zones, detectors, timeline, variants (?v=abort|extinguished) and sounds as the original (firesupp.js). */
EVN('firesupp', { tv: 1.3, eoe: 1.3, rb: 1.0 }, 'battle', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    abort = pin === 'abort' || (pin !== 'extinguished' && chance(0.35)),
    DELAY = 6,
    T_D1 = rr(0.4, 0.55),
    T_D1F = T_D1 + rr(0.65, 0.8),
    T_D2 = T_D1F + rr(0.3, 0.4),
    T_CONF = T_D2 + rr(0.4, 0.5),
    T_EVAC = T_CONF + rr(0.8, 0.95),
    T_DMP0 = T_EVAC + 1.0,
    DMP_DT = 0.45,
    T_DMPD = T_DMP0 + 3 * DMP_DT + 0.3,
    T_DIS = T_EVAC + DELAY,
    T_AB = T_DIS - rr(1.6, 3.0),
    STEP_DT = 0.26,
    T_HOLD = T_DIS + (NCYL - 1) / 12 + 4 * STEP_DT + 0.1,
    T_EXT = T_HOLD + 1.0,
    DUR = abort ? T_AB + rr(3.8, 4.2) : T_EXT + rr(2.0, 2.3),
    fz = ri(0, 3),
    names = shuffle(ZN).slice(0, 4),
    block = `${ri(2, 9)}-${String.fromCharCode(65 + ri(0, 5))}`,
    c0 = ri(0, 23) * 3600 + ri(0, 59) * 60 + ri(0, 59),
    clock = t => {
      const s = Math.floor(c0 + t) % 86400;
      return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
    },
    base = ZR.map(() => ({ sm: rr(0.02, 0.18), ht: rr(21, 26), sd: rr(0, 50) })),
    dOrd = [fz, ...[0, 1, 2, 3].filter(i => i !== fz)],
    dRank = [0, 0, 0, 0];
  dOrd.forEach((z, r) => (dRank[z] = r));
  const disOn = !abort;

  /* ---------- the state at time q (as the original) ---------- */
  const dmpAt = (z, q) => clamp(Math.floor((q - T_DMP0 - dRank[z] * DMP_DT) * 12) + 1, 0, 3),
    cylAt = (i, q) => {
      if (!disOn || q < T_DIS + i / 12) return [P_FULL, false];
      const k = Math.min(4, Math.floor((q - T_DIS - i / 12) / STEP_DT) + 1);
      return [P_STEPS[k] + (k ? 0.1 * n1(i * 3.3 + k) : 0), q < T_HOLD];
    },
    disPct = q => {
      if (!disOn || q < T_DIS) return 0;
      let s = 0;
      for (let i = 0; i < NCYL; i++) s += (P_FULL - cylAt(i, q)[0]) / (P_FULL - P_STEPS[4]);
      return clamp(Math.round((s / NCYL) * 100), 0, 100);
    },
    smokeAt = (z, q) => {
      const b = base[z];
      if (z !== fz) return b.sm + 0.03 * n1(q * 2 + b.sd);
      let v = b.sm;
      if (q >= T_D1) v = 1.1 + (q - T_D1) * 2.4;
      if (q >= T_CONF) v = Math.min(9.6, 3.4 + (q - T_CONF) * 0.9);
      if (disOn && q >= T_DIS) v = Math.max(1.2, v - (q - T_DIS) * 2.6);
      return v + 0.08 * n1(q * 5 + b.sd);
    },
    heatAt = (z, q) => {
      const b = base[z];
      if (z !== fz) return b.ht + 0.3 * n1(q * 1.3 + b.sd);
      let v = b.ht;
      if (q >= T_D1F) v = b.ht + (q - T_D1F) * 26;
      if (q >= T_CONF) v = Math.min(96, b.ht + (T_CONF - T_D1F) * 26 + (q - T_CONF) * 7);
      if (disOn && q >= T_DIS) v = Math.max(34, v - (q - T_DIS) * 14);
      return v + 0.6 * n1(q * 4 + b.sd);
    },
    zoneAt = (z, q) => {
      if (z !== fz) return q >= T_EVAC ? ['STANDBY', 'a'] : ['NORMAL', 'a'];
      if (!disOn && q >= T_AB) return ['MANUAL HOLD', 'b'];
      if (disOn && q >= T_EXT) return ['EXTINGUISHED', 'g'];
      if (disOn && q >= T_HOLD) return ['HOLD', 'b'];
      if (disOn && q >= T_DIS) return ['DISCHARGE', 'w'];
      if (q >= T_EVAC) return ['EVACUATE', 'r'];
      if (q >= T_CONF) return ['FIRE', 'r'];
      if (q >= T_D1) return ['PRE-ALARM', 'b'];
      return ['NORMAL', 'a'];
    },
    seqAt = (i, q) => {
      const done = [T_D1F, T_CONF, T_EVAC + 0.8, T_DMPD, T_HOLD, T_EXT][i],
        start = [T_D1, T_D1F, T_CONF, T_EVAC + 0.8, T_DMPD, T_HOLD][i];
      if (!disOn && q >= T_AB && i >= 4) return 3;
      if (q >= done) return 2;
      if (q >= start) return 1;
      return 0;
    },
    STG = [
      ['監視中', 'MONITORING', 'g', 0],
      ['予備警報', 'PRE-ALARM', 'b', T_D1],
      ['火災確認', 'FIRE CONFIRMED', 'r', T_CONF],
      ['退避警報', 'EVACUATE', 'r', T_EVAC],
      ['放出中', 'DISCHARGE', 'r', T_DIS],
      ['保持', 'HOLD', 'b', T_HOLD],
      ['消火完了', 'FIRE EXTINGUISHED', 'g', T_EXT],
      ['手動停止', 'MANUAL HOLD', 'b', T_AB],
      ['放出中止', 'DISCHARGE ABORTED', 'b', T_AB + 1.5],
    ],
    stageAt = q => {
      if (!disOn && q >= T_AB) return q >= T_AB + 1.5 ? 8 : 7;
      if (disOn && q >= T_EXT) return 6;
      if (disOn && q >= T_HOLD) return 5;
      if (disOn && q >= T_DIS) return 4;
      if (q >= T_EVAC) return 3;
      if (q >= T_CONF) return 2;
      if (q >= T_D1) return 1;
      return 0;
    };

  /* ---------- layout ---------- */
  function lay(w, h, port) {
    if (!port)
      return {
        card: [0, 128, w, 444],
        title: [60, 36],
        stat: [w - 60, 36],
        zones: [80, 806, 150, 126],
        bank: [w - 60, 858],
      };
    const zh = clamp(h - 1340, 220, 420);
    return {
      card: [0, 260, w, 560],
      title: [50, 50],
      stat: [50, 150, 'left'],
      zones: [70, 960 + zh, 150, zh],
      bank: [w - 50, h - 70],
    };
  }

  // a boxed kanji, outlined, centred at cx
  function kbox(s, cx, y, z, c) {
    const f = FM(z, 900),
      tw = MW(s, f) + z * 0.9,
      bh = z * 1.4;
    SR(cx - tw / 2, y, tw, bh, c, Math.max(2, z * 0.05));
    T(s, cx, y + bh / 2 + z * 0.04, f, c, 'center', 'middle');
  }

  return flickered({
    dur: DUR,
    draw(lt) {
      const q = quant(lt, 12);
      once('in', true, () => sfx('stat'));
      once('d1', lt >= T_D1, () => sfx('blip', 1800));
      once('d1f', lt >= T_D1F, () => sfx('alarm'));
      once('d2', lt >= T_D2, () => chatS('blip', 2100));
      once('conf', lt >= T_CONF, () => sfx('relay'));
      once('evac', lt >= T_EVAC, () => sfx('klaxon'));
      if (lt >= T_EVAC && lt < (disOn ? T_DIS : T_AB)) {
        const s = Math.ceil(T_DIS - lt);
        once('s' + s, true, () => chatS('tick', s <= 3));
      }
      for (let z = 0; z < 4; z++) once('dm' + z, lt >= T_DMP0 + dRank[z] * DMP_DT, () => sfx('servo'));
      if (disOn) {
        once('dis', lt >= T_DIS, () => sfx('hydraulic'));
        for (let i = 0; i < NCYL; i += 2) once('v' + i, lt >= T_DIS + i / 12, () => sfx('relay'));
        once('dis2', lt >= T_DIS + 0.5, () => sfx('hydraulic'));
        once('hold', lt >= T_HOLD, () => sfx('lock'));
        once('ext', lt >= T_EXT, () => sfx('ok'));
      } else {
        once('ab', lt >= T_AB, () => sfx('stamp'));
        once('ab2', lt >= T_AB + 0.25, () => sfx('ng'));
        once('ab3', lt >= T_AB + 1.5, () => sfx('relay'));
      }

      const { w, h, port } = fitStage(stage(), 1600),
        G = lay(w, h, port),
        st = stageAt(q),
        counting = q >= T_EVAC,
        frozen = !disOn && q >= T_AB,
        rem = frozen ? T_DIS - T_AB : clamp(T_DIS - q, 0, DELAY),
        pct = disOn && q >= T_DIS;

      /* the card */
      {
        const [x, y, cw, ch] = G.card,
          cx = x + cw / 2,
          bandH = ch * 0.44,
          bandY = y + (ch - bandH) / 2,
          kz = Math.min(ch * 0.13, 64);
        // the slab's colour, and whether it is lit
        let k = null;
        if (pct) k = q >= T_EXT ? 'g' : q >= T_HOLD ? 'b' : 'r';
        else if (frozen) k = 'b';
        else if (counting) k = rem <= 3 && Math.floor(q * 4) % 2 === 1 ? null : 'r';
        const inv = pct && q < T_DIS + 2 / 12;
        if (k) FR(x, y, cw, ch, A(k));
        else if (!counting) {
          pen(A('r', 0.5), 2);
          X.strokeRect(x + 30, y, cw - 60, ch);
        }
        FR(x, bandY, cw, bandH, inv ? A('r') : '#000');
        const ink = k ? '#000' : A(counting ? 'r' : q >= T_CONF ? 'r' : 'a', counting ? 1 : 0.7);
        // the boxed kanji above and below the band
        let top, bot;
        if (pct) {
          top = q >= T_EXT ? '鎮火' : q >= T_HOLD ? '保持' : '放出量';
          bot = q >= T_EXT ? '消火完了' : q >= T_HOLD ? '浸漬' : '消火剤放出';
        } else if (frozen) {
          top = '手動停止';
          bot = q >= T_AB + 1.5 ? '放出中止' : '停止中';
        } else if (counting) {
          top = '放出まで';
          bot = '退避';
        } else {
          top = '自動放出';
          bot = q >= T_CONF ? '火災確認' : q >= T_D1 ? '予備警報' : '監視中';
        }
        kbox(top, cx, y + (bandY - y - kz * 1.4) / 2, kz, ink);
        kbox(bot, cx, bandY + bandH + (y + ch - bandY - bandH - kz * 1.4) / 2, kz, ink);
        // the band's captions
        const capC = inv ? '#000' : A(k || (q >= T_CONF ? 'r' : 'a'), k ? 1 : 0.7),
          cf = FB(port ? 15 : 20, 900),
          what = pct
            ? q >= T_HOLD
              ? 'AGENT HOLD // SOAK'
              : 'AGENT DISCHARGED'
            : frozen
              ? 'MANUAL HOLD  手動停止 // RELEASE STOPPED AT'
              : counting
                ? 'SECONDS TO AGENT RELEASE'
                : 'AUTO RELEASE // ARMED';
        T(what, x + 40, bandY + (port ? 18 : 26), cf, capC, 'left', 'middle', 0.9);
        T(`ZONE ${fz + 1} // ${names[fz][0]}`, x + cw - 40, bandY + (port ? 18 : 26), cf, capC, 'right', 'middle', 0.9);
        // the digits
        const dz = bandH * (port ? 0.6 : 0.72),
          dy = bandY + bandH * (port ? 0.56 : 0.5) + dz * 0.42;
        if (pct) {
          const s = pad(disPct(q), 3) + '%',
            c = inv ? '#000' : A(k);
          big(s, cx, dy, dz, c, 'center', 0.9);
        } else {
          const lit = !(frozen && q < T_AB + 1.5 && Math.floor((q - T_AB) * 4) % 2 === 1),
            c = !counting ? A('a', 0.45) : frozen ? A('b') : A('r'),
            sec = Math.min(99, Math.floor(rem + 1e-6)),
            cs = Math.min(99, Math.floor((rem - sec) * 100 + 1e-6)),
            s1 = pad(sec),
            s2 = '.' + pad(cs),
            f1 = FB(dz / 0.72, 900),
            f2 = FB((dz * 0.55) / 0.72, 900),
            w1 = MW(s1, f1) * 0.9,
            w2 = MW(s2, f2) * 0.9,
            x0 = cx - (w1 + 8 + w2) / 2;
          if (lit) {
            big(s1, x0, dy, dz, c, 'left', 0.9);
            T(s2, x0 + w1 + 8, dy, f2, c, 'left', 'alphabetic', 0.9);
            T('SEC  秒', x0 + w1 + 12, dy - dz * 0.72, FC(port ? 18 : 22, 700), c);
          }
        }
      }

      /* the zones: a short row of fat bars */
      {
        const [zx, zy, zw, zh] = G.zones,
          gap = port ? 50 : 40;
        for (let z = 0; z < 4; z++) {
          const x = zx + z * (zw + gap),
            [zs, zk] = zoneAt(z, q),
            sm = clamp(smokeAt(z, q), 0, 10),
            bh = (sm / 10) * zh,
            c = A(zk);
          SR(x + 0.75, zy - zh, zw - 1.5, zh, A('a', 0.35), 1.5);
          FR(x, zy - bh, zw, bh, c);
          if (z === fz && zk === 'w') stripes(x, zy - bh, zw, bh, '#000', 6, q * 60);
          // the damper over it: the blade turns shut in three drawings
          const d = dmpAt(z, q),
            ds = 22,
            dx = x + zw - ds,
            dyy = zy - zh - ds - 30;
          SR(dx, dyy, ds, ds, A('a'), 2);
          if (d === 3) FR(dx, dyy, ds, ds, A('a'));
          else {
            const a = (d * Math.PI) / 6 + Math.PI / 2;
            pen(A('a'), 2.5);
            X.beginPath();
            X.moveTo(dx + ds / 2 - (Math.cos(a) * ds) / 2, dyy + ds / 2 - (Math.sin(a) * ds) / 2);
            X.lineTo(dx + ds / 2 + (Math.cos(a) * ds) / 2, dyy + ds / 2 + (Math.sin(a) * ds) / 2);
            X.stroke();
          }
          T(
            `${Math.round(heatAt(z, q))}°C`,
            x,
            zy - zh - 12,
            FB(port ? 26 : 24, 900),
            A(z === fz && q >= T_D1F ? 'r' : 'a'),
            'left',
            'alphabetic',
            0.85
          );
          if (bh > 28) T(`${sm.toFixed(1)} %/m`, x + 6, zy - bh + 18, FC(16, 700), '#000');
          else T(`${sm.toFixed(1)} %/m`, x, zy - bh - 8, FC(16, 700), c);
          T(`ZONE ${z + 1}  ${names[z][1]}`, x, zy + 26, FC(port ? 19 : 18, 700), A(z === fz ? zk : 'a'));
          T(zs, x, zy + 48, FB(port ? 18 : 16, 900), A(zk), 'left', 'alphabetic', 0.85);
        }
        T('SMOKE  煙濃度   HEAT  温度   DAMPER  ダンパー', zx, zy - zh - 62, FC(port ? 19 : 18, 700), A('a'));
      }

      /* the bank and the sequence at the right */
      {
        const [bx, by] = G.bank,
          ps = Array.from({ length: NCYL }, (_, i) => cylAt(i, q)[0]),
          avg = ps.reduce((a, b) => a + b, 0) / NCYL,
          open = Array.from({ length: NCYL }, (_, i) => cylAt(i, q)[1]).filter(Boolean).length,
          k = pct ? (q >= T_HOLD ? 'b' : 'r') : 'a';
        T('AGENT BANK A  消火剤', bx, by - 124, FC(20, 700), A('a'), 'right');
        T(avg.toFixed(1), bx - 90, by, FB(80 / 0.72, 900), A(k), 'right');
        T('MPa', bx, by, FB(28, 900), A(k), 'right');
        T(`${NCYL} CYL // VALVES OPEN ${open}`, bx, by - 98, FC(17, 700), A('a', 0.8), 'right');
        let si = -1;
        for (let i = 0; i < SEQ.length; i++) if (seqAt(i, q) === 1 || seqAt(i, q) === 2) si = i;
        const ab = !disOn && q >= T_AB,
          s =
            si < 0
              ? 'SEQUENCE 00 / 06   STANDBY  待機'
              : `SEQUENCE ${pad(si + 1)} / 06   ${SEQ[si][0]}  ${SEQ[si][1]}${ab ? '   //   ABORTED' : ''}`;
        T(s, bx, by - 164, FB(port ? 20 : 22, 900), A(ab ? 'b' : 'a'), 'right', 'alphabetic', 0.85);
      }

      /* the title and the stage, stamped in with three flashes */
      cap('FIRE SUPPRESSION', `消火設備   BLOCK ${block} // GAS FLOODING // ${clock(lt)}`, G.title[0], G.title[1], 30);
      {
        const [jp, en, k, t0] = STG[st],
          since = q - t0,
          fill = st > 0 && (since < 0.5 ? strobe(since, 12, [1, 1, 1, 1, 1, 1], false) : st === 6 || st === 8),
          [sx, sy, al] = G.stat,
          bw = lbox(en, sx, sy, 30, k, fill, al || 'right', '#000');
        T(
          jp,
          al === 'left' ? sx + bw + 14 : sx - bw - 14,
          sy + 22,
          FM(28),
          A(k),
          al === 'left' ? 'left' : 'right',
          'middle'
        );
      }
      X.restore();
    },
  });
});
