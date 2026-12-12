import { H, W, X } from '../core/canvas.js';
import { E } from '../core/era.js';
import { R, TAU, chance, clamp, hash, lerp, mkOnce, pad, ri, rr, shuffle } from '../core/util.js';
import { FB, MW, sz } from '../core/type.js';
import { FR } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// our own record text: numbered paragraphs in the manner of the file being erased in v2-S03
const PARAS = [
  'The Artificial Evolution Laboratory was founded in the year following the Second Impact as a research body attached to the provisional committee for reconstruction.',
  'Its first task was the survey of the giant of light recovered in Antarctica, carried out by a team of twelve under the direction of the committee.',
  'Building on this experience, the core members of the survey opened a second facility in the Hakone region, where the construction of the Geofront excavation began.',
  'The organisation was renamed GEHIRN and placed under the direct control of the committee. Its budget was drawn from the reconstruction funds of the member nations.',
  'The MAGI system was completed in the same year. The three units, named after the three wise men, were installed in the central command level of the Geofront.',
  'The first activation experiment of the prototype unit was conducted at the second experimental site and ended in failure. The records of the experiment were sealed.',
  'GEHIRN was dissolved and all of its staff and assets were transferred to the special agency NERV, which took over the Geofront and the E project.',
  'The test type unit was activated in the cage under the supervision of the E project staff. The synchronisation ratio did not reach the border line.',
  'Production models were ordered from the branches in Germany and the United States. Construction of the fourth and fifth units was approved by the committee.',
  'The dummy plug programme was begun at the Terminal Dogma level. The personal data of the subjects were classified at the highest level.',
  'The third new Tokyo city was completed as a fortified city for the interception of the Angels, with its buildings retractable into the Geofront.',
  'All records listed above are scheduled for deletion under the provisions of the committee. Copies held at the branches are to be destroyed.',
];

EV('deleted', { tv: 2, eoe: 2, rb: 0.8 }, 'tension', () => {
  const once = mkOnce();
  return chance(0.35) ? board(once) : records(once);
});

/* v2-S03: a tilted, from-below close-up of a monitor in its teal bezel, the clock on the bezel. The screen is a
   black two-column file of dense orange prose and binary blocks; DELETED cells cover it from the top in 8 equal
   steps on twos (2 rows a step, the right column a little behind), full after 16 af, held 2 af, then the wipe
   restarts on the next page. */
function records(once) {
  const rows = 15,
    bits = () => Array.from({ length: 10 }, () => (R() < 0.5 ? 0 : 1)).join(''),
    BIN = () => Array.from({ length: 4 }, bits).join('  '),
    // the file as one flow of lines per column, wrapped once
    wrap = (maxW, f) => {
      const out = [];
      shuffle(PARAS).forEach((p, i) => {
        const words = `${i + 3}. ${p}`.split(' ');
        let ln = '';
        for (const w of words) {
          if (ln && MW(ln + ' ' + w, f) > maxW) {
            out.push(ln);
            ln = w;
          } else ln = ln ? ln + ' ' + w : w;
        }
        out.push(ln, '');
      });
      return out;
    };
  // portrait (W < H): the screen ends inside the right edge, the lines are sized from the width so the narrow columns
  // still hold dense prose, and the DELETED cells come 2 to a column row instead of 4, in more rows
  const geo = () => {
    const por = W < H,
      x0 = W * 0.075,
      x1 = W * (por ? 0.995 : 1.02),
      y0 = -H * 0.02,
      y1 = H * 0.84,
      mid = (x0 + x1) / 2,
      lh = por ? Math.min((y1 - y0) / 31, W * 0.034) : (y1 - y0) / 31;
    return { por, x0, x1, y0, y1, mid, lh, f: `700 ${sz(lh * 0.92)}px "Courier New",Courier,monospace` };
  };
  const g0 = geo(),
    colL = wrap((g0.mid - g0.x0) * 0.94, g0.f),
    colR = wrap((g0.x1 - g0.mid) * 0.7, g0.f);
  // the right column carries blocks of 10-digit binary numbers between its paragraphs
  for (let i = 4; i < colR.length; i += ri(9, 14)) colR.splice(i, 0, ...Array.from({ length: ri(3, 5) }, BIN), '');
  const bez = { tv: '#0a4c56', eoe: '#2c2e33', rb: '#24262d' }[E.id] || '#0a4c56';
  return {
    dur: 10,
    cam: 'tilt',
    draw(lt) {
      const { por, x0, x1, y0, y1, mid, lh, f } = geo(),
        af = Math.floor(lt * 24),
        cyc = Math.floor(af / 18),
        a = af % 18,
        step = Math.min(8, a >> 1); // 8 steps on twos
      once('c' + Math.floor(lt / 1.4), true, () => chatS('chatter'));
      once('w' + cyc, step === 1, () => sfx('relay'));
      FR(0, 0, W, H, bez);
      X.save();
      X.beginPath();
      X.roundRect(x0, y0, x1 - x0, y1 - y0, W * 0.012);
      X.clip();
      FR(x0, y0, x1 - x0, y1 - y0, '#1c0102');
      FR(mid - W * 0.006, y0, W * 0.012, y1 - y0, '#000');
      // the page under the wipe: each run of the wipe shows the next page of the file
      X.font = f;
      X.fillStyle = X.strokeStyle = '#f08a14';
      X.lineWidth = lh * 0.05; // a heavier, slab-like typewriter face
      X.textAlign = 'left';
      X.textBaseline = 'middle';
      const n = Math.ceil((y1 - y0) / lh);
      for (let i = 0; i < n; i++) {
        const y = y0 + (i + 0.8) * lh,
          l = colL[(cyc * 23 + i) % colL.length],
          r = colR[(cyc * 29 + i) % colR.length];
        for (const [t, x] of [
          [l, x0 + W * 0.012],
          [r, mid + W * 0.014],
        ])
          if (t) {
            X.strokeText(t, x, y);
            X.fillText(t, x, y);
          }
      }
      // DELETED cells: 4 per row in each column (portrait 2), the right column one row behind
      const per = por ? 2 : 4,
        nrow = por ? Math.max(rows, Math.round((y1 - y0) / (W * 0.07))) : rows,
        rh = (y1 - y0) / nrow,
        cf = FB(rh * 0.5, 900);
      [
        [x0 + W * 0.006, mid - W * 0.006, Math.round(step * (nrow / 8))],
        [mid + W * 0.006, x1, Math.max(0, Math.round(step * (nrow / 8)) - 1 + (step === 8))],
      ].forEach(([cx0, cx1, nr]) => {
        const cw = (cx1 - cx0) / per;
        for (let r = 0; r < nr; r++)
          for (let c = 0; c < per; c++) {
            const x = cx0 + c * cw,
              y = y0 + r * rh;
            FR(x + 1, y + 1, cw - 2, rh - 2, '#e8403a');
            FR(x + 3, y + 3, cw - 6, rh - 6, '#b00f06');
            X.save();
            X.translate(x + cw / 2, y + rh / 2 + 1);
            X.font = cf;
            X.scale(Math.min(1, (cw * 0.86) / Math.max(1, MW('DELETED', cf))), 1);
            X.fillStyle = '#e8403a';
            X.textAlign = 'center';
            X.fillText('DELETED', 0, 0);
            X.restore();
          }
      });
      X.restore();
      // bezel screws, and the LCD clock on the bezel below the screen's lower left corner
      X.fillStyle = 'rgba(0,0,0,.35)';
      for (const [sx, sy] of [
        [0.035, 0.2],
        [0.035, 0.5],
        [0.3, 0.93],
        [0.62, 0.93],
        [0.9, 0.93],
      ]) {
        X.beginPath();
        X.arc(W * sx, H * sy, Math.min(W, H) * 0.012, 0, TAU);
        X.fill();
      }
      // (portrait: larger, on the bezel under the screen, clear of the narrow left column)
      const d = new Date(),
        hh = d.getHours(),
        tm = `${pad(hh % 12 || 12)}:${pad(d.getMinutes())}`,
        bf = Math.min(H * 0.05, W * (por ? 0.06 : 0.03)),
        bx = por ? x0 : W * 0.012,
        by = por ? H * 0.855 : H * 0.7,
        bw = bf * 3.6,
        bhh = bf * 1.3;
      X.fillStyle = '#0a4048';
      X.strokeStyle = '#7efefb';
      X.lineWidth = Math.max(1, bf * 0.07);
      X.beginPath();
      X.roundRect(bx, by, bw, bhh, bf * 0.3);
      X.fill();
      X.stroke();
      X.fillStyle = '#7efefb';
      X.textBaseline = 'middle';
      X.textAlign = 'left';
      X.font = FB(bf * 0.8, 800);
      X.fillText(tm, bx + bf * 0.2, by + bhh / 2);
      X.font = FB(bf * 0.42, 800);
      X.fillText(hh < 12 ? 'AM' : 'PM', bx + bf * 2.75, by + bhh * 0.6);
    },
  };
}

/* v3-S07, v4-S03: an orange circuit board of numbered slots, no words. A 45°-ish block of tilted slots on the left,
   a horizontal staircase on the right; after a hold the slots break one at a time on an accelerating schedule (one
   per ~0.4 s, then several per 0.1 s): the label goes out, the bar turns into two shorter dark-maroon notched
   pieces, the wire beside it gains a little kink. Some labels flash yellow for 1–2 af first. */
function board(once) {
  const ang = 0.61, // 35°
    S = [];
  // left: two interleaved diagonal columns of tilted slots, 00127… (design units, 1600×900)
  for (let k = 0; k < 6; k++) {
    S.push({ x: 682 - 132 * k, y: 130 + 98 * k, l: 235, a: ang, n: 129 + k * 2 });
    S.push({ x: 797 - 132 * k, y: 120 + 98 * k, l: 235, a: ang, n: 128 + k * 2 });
  }
  // right: a staircase stepping down to the left, 00223…00240, a few unlabelled stubs beside it
  for (let r = 0; r < 18; r++) {
    const x = 1440 - r * 52 + (r & 1 ? 70 : -40),
      y = 46 + r * 48.6;
    S.push({ x: x + 130, y, l: rr(210, 300), a: 0, n: 223 + r });
    if (chance(0.35)) S.push({ x: x + 430, y, l: rr(120, 200), a: 0, n: 0 });
  }
  // wires: polylines that run level on the right and bend down-left at 35°
  const wires = Array.from({ length: 34 }, (_, i) => {
      const y = -60 + i * 31,
        xb = rr(500, 1300);
      return [
        [1700, y],
        [xb, y],
        [xb - 900, y + 900 * Math.tan(ang)],
      ];
    }),
    vias = Array.from({ length: 40 }, () => [rr(0, 1600), rr(0, 900)]);
  // break schedule: hold, then accelerating
  const order = shuffle(S.map((_, i) => i)).sort((p, q) => (S[q].a === 0) - (S[p].a === 0) || R() - 0.5);
  let t = rr(1.0, 1.4),
    gap = rr(0.38, 0.5);
  order.slice(0, Math.round(S.length * 0.85)).forEach(i => {
    S[i].tb = t;
    S[i].hi = chance(0.35);
    t += gap * rr(0.6, 1.3);
    gap = Math.max(0.06, gap * 0.86);
  });
  const per = t + 3; // after the last break, hold, then the board comes back whole (long CYCLE settings)
  /* portrait (W < H): filling the screen with the 16:9 board would show a sliver of it, cut through the labels at both
     edges. Instead a window at most 700 units wide and 1200 tall (widening to the landscape framing as the screen
     squares up) over the lower half of the 45° block and the staircase, with more wiring above and below the slots
     (fixed by hash, so the landscape board's random draws are unchanged); a label the screen edge would cut is left
     out. */
  const ext = [...Array(30).keys()].map(j => (j < 14 ? j - 14 : j + 20)),
    moreWires = ext.map(i => {
      const y = -60 + i * 31,
        xb = 500 + 800 * hash(i * 7.31 + 0.4);
      return [
        [1700, y],
        [xb, y],
        [xb - 900, y + 900 * Math.tan(ang)],
      ];
    }),
    moreVias = Array.from({ length: 40 }, (_, j) => [
      hash(j * 3.17 + 0.21) * 1600,
      j < 20 ? -440 * hash(j * 5.3 + 0.7) : 900 + 480 * hash(j * 5.3 + 0.7),
    ]);
  return {
    dur: 10,
    draw(lt) {
      FR(0, 0, W, H, '#b04a0c');
      // landscape fills the frame (the board is cropped like the reference); portrait frames the window above
      const por = W < H,
        sq = clamp((W / H - 0.6) / 0.4, 0, 1),
        s = por ? Math.max(W / lerp(700, 900, sq), H / 1200) : Math.max(W / 1600, H / 900),
        ox = por ? W / 2 - lerp(700, 800, sq) * s : (W - 1600 * s) / 2,
        oy = (H - 900 * s) / 2,
        af = Math.floor(lt * 24),
        lap = Math.floor(lt / per),
        // is this slot's label (local x from x0, 22 units tall) wholly on screen?
        whole = (q, x0, w) => {
          const c = Math.cos(q.a),
            sn = Math.sin(q.a);
          for (const lx of [x0, x0 + w])
            for (const ly of [-11, 12]) {
              const px = ox + s * (q.x + c * lx - sn * ly),
                py = oy + s * (q.y + sn * lx + c * ly);
              if (px < 0 || py < 0 || px > W || py > H) return false;
            }
          return true;
        };
      lt -= lap * per;
      once('c' + lap, true, () => sfx('chatter'));
      X.save();
      X.translate(ox, oy);
      X.scale(s, s);
      X.strokeStyle = '#3a1000';
      X.lineWidth = 2.2;
      X.lineJoin = 'round';
      (por ? wires.concat(moreWires) : wires).forEach(P => {
        X.beginPath();
        P.forEach(([x, y], k) => (k ? X.lineTo(x, y) : X.moveTo(x, y)));
        X.stroke();
      });
      X.fillStyle = '#2a0800';
      (por ? vias.concat(moreVias) : vias).forEach(([x, y]) => X.fillRect(x - 5, y - 4, 10, 8));
      for (const q of S) {
        const gone = q.tb !== undefined && lt >= q.tb;
        if (gone) once('b' + lap + q.x + q.y, true, () => chatS('relay'));
        X.save();
        X.translate(q.x, q.y);
        X.rotate(q.a);
        const hl = q.l / 2,
          th = 36;
        if (!gone) {
          FR(-hl, -th / 2, q.l, th, '#050100');
          if (q.n && (!por || whole(q, -hl + 14, MW(pad(q.n, 5), FB(22, 800))))) {
            const hiNow = q.hi && q.tb - lt < 2 / 24 && q.tb > lt;
            X.font = FB(22, 800);
            X.textAlign = 'left';
            X.textBaseline = 'middle';
            X.fillStyle = hiNow ? '#ffe860' : '#98ffa6';
            X.fillText(pad(q.n, 5), -hl + 14, 1);
          }
        } else {
          // two shorter dark-maroon sockets with notched ends, and a kink in the wire alongside
          const p1 = q.l * 0.42,
            p2 = q.l * 0.36,
            notch = (x, w) => {
              X.beginPath();
              X.moveTo(x, -th * 0.42);
              X.lineTo(x + w, -th * 0.42);
              X.lineTo(x + w, -th * 0.12);
              X.lineTo(x + w + 8, -th * 0.12);
              X.lineTo(x + w + 8, th * 0.12);
              X.lineTo(x + w, th * 0.12);
              X.lineTo(x + w, th * 0.42);
              X.lineTo(x, th * 0.42);
              X.closePath();
              X.fill();
            };
          X.fillStyle = '#3c0804';
          notch(-hl, p1);
          notch(hl - p2 - 8, p2);
          X.strokeStyle = '#3a1000';
          X.lineWidth = 1.6;
          X.beginPath();
          for (let k = 0; k <= 12; k++) X.lineTo(-hl + 40 + k * 4, th * 0.9 - Math.sin((k / 12) * TAU) * 9);
          X.stroke();
        }
        X.restore();
      }
      X.restore();
      // film grain on the held board: a few specks re-drawn every anime frame
      X.fillStyle = 'rgba(40,8,0,.25)';
      for (let i = 0; i < 30; i++) X.fillRect(hash(af * 31 + i) * W, hash(af * 17 + i + 0.5) * H, 2, 2);
    },
  };
}
