import { H, W, X } from '../core/canvas.js';
import { TAU, hash, mkOnce, rr, strobe } from '../core/util.js';
import { FC, T } from '../core/type.js';
import { DS, FR, L, flickered, lbox, mbox, ruler } from '../core/draw.js';
import { cue } from '../audio/music.js';
import { sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// Psychic essence threshold signal (v2-S02). The green bar is a cel shown on every other anime frame only, turned
// 22.5° clockwise at each showing; its centre wanders and snaps back on a 17-frame loop. The dark-red blob field
// boils through three drawings. The owner asked for more flicker and flash than the footage has, so on top of it:
// the CRT flicker (crtFlicker in core/draw.js), a one-anime-frame blackout of the blob field about once a second,
// and bursts of two-cel flashing (2 af per state) on one of the labels at a time: the title box, LIBIDO or DESTRUDO
// flipping between outlined and filled, or the from/to lines dropping out.
const SAL = '#d85848',
  PAT = [0, 2, 2, 1, 0, 2, 1, 1]; // v2-S02: background drawings B D D G B D G G
// one quarter of the bar outline in bar units (u along the half-length, v across): outer edge, then inner edge
const Q = [
  [0.012, -62],
  [0.75, -62],
  [0.75, -50],
  [0.95, -50],
  [1, -36],
  [1, -6],
  [0.6, -6],
  [0.36, -30],
  [0.012, -30],
];

EV('essence', { tv: 1.8, eoe: 2, rb: 0.8 }, 'tension', () => {
  // three blob drawings on the same loose lattice, each jittered differently (the boil)
  const ow = Math.max(2, Math.round(W / 2)),
    oh = Math.max(2, Math.round(H / 2)),
    sp = Math.max(4, ow * 0.06),
    base = [];
  for (let j = -1, r = 0; j * sp * 0.86 < oh + sp; j++, r++)
    for (let i = -1; i * sp < ow + sp; i++) base.push([i * sp + (r % 2) * sp * 0.5, j * sp * 0.86, rr(0, 99)]);
  const BG = [0, 1, 2].map(k => {
    const oc = document.createElement('canvas');
    oc.width = ow;
    oc.height = oh;
    const g = oc.getContext('2d');
    // drawn at about 60 % of the sampled colours: the CRT glow brightens large fields
    g.fillStyle = '#220000';
    g.fillRect(0, 0, ow, oh);
    for (const [x0, y0, s] of base) {
      const x = x0 + (hash(s + k * 1.7) - 0.5) * sp * 0.45,
        y = y0 + (hash(s * 1.3 + k * 2.9) - 0.5) * sp * 0.45,
        r = sp * (0.5 + 0.18 * hash(s * 2.1 + k)),
        gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(120,6,4,.95)');
      gr.addColorStop(0.5, 'rgba(100,2,2,.7)');
      gr.addColorStop(1, 'rgba(60,0,0,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
    }
    return oc;
  });
  const once = mkOnce(),
    a0 = rr(-0.5, 0.2),
    cx0 = rr(820, 900),
    cy0 = rr(340, 400),
    dT = rr(6.5, 8);
  const quarter = (su, sv) => {
    X.beginPath();
    Q.forEach(([u, v], i) => (i ? X.lineTo(u * su * 480, v * sv) : X.moveTo(u * su * 480, v * sv)));
    X.closePath();
    X.fill();
  };
  return flickered({
    dur: 11,
    draw(lt) {
      const af = Math.floor(lt * 24),
        k = af % 17,
        show = k % 2 === 0,
        // a 0.6 s burst in each 1.7 s slot, somewhere in it, on one label; inside it the label flips every 2 af
        slot = Math.floor(lt / 1.7),
        bs = slot * 1.7 + hash(slot * 4.3 + 1) * 1.1,
        who = lt >= bs && lt < bs + 0.6 ? Math.floor(hash(slot * 9.1 + 2) * 4) : -1,
        on = Math.floor(af / 2) % 2 === 0,
        fl = w => who === w && on;
      if (hash(af * 0.913 + 3) < 0.045) FR(0, 0, W, H, '#000');
      else X.drawImage(BG[PAT[Math.floor((af + 1) / 2) % 8]], 0, 0, W, H);
      DS();
      once('c', true, () => sfx('chatter'));
      const wc = 'rgba(216,88,72,.9)';
      ruler(1330, 96, 792, true, 55, wc, j => (j === 7 ? '±0' : j < 7 ? '+' + (7 - j) : '-' + (j - 7)), 22, 5);
      ruler(140, 600, 1368, false, 75, wc, j => (j === 13 ? '±0' : (j > 13 ? '+' : '') + (j - 13)), 20, 5);
      if (show) {
        // the bar cel: 180° in 8 showings (the bar is symmetric, so the 17-frame loop reads as one turn)
        const ang = a0 + ((k / 2) * Math.PI) / 8,
          ph = k / 17,
          bx = cx0 + Math.sin(ph * Math.PI * 1.5) * 110,
          by = cy0 + Math.sin(ph * Math.PI) * 80;
        X.strokeStyle = 'rgba(255,70,60,.55)';
        X.lineWidth = 1.5;
        L(bx, -10, bx, 910);
        X.save();
        X.translate(bx, by);
        X.rotate(ang);
        L(-700, 0, 700, 0);
        // the dark shadow shapes inside the lozenge gap
        X.fillStyle = 'rgba(40,0,0,.75)';
        X.beginPath();
        X.moveTo(-0.6 * 480, 0);
        X.lineTo(-0.36 * 480, -26);
        X.lineTo(0.36 * 480, -26);
        X.lineTo(0.6 * 480, 0);
        X.lineTo(0.36 * 480, 26);
        X.lineTo(-0.36 * 480, 26);
        X.closePath();
        X.fill();
        X.fillStyle = '#2f9a58';
        for (const su of [-1, 1]) for (const sv of [-1, 1]) quarter(su, sv);
        X.fillRect(-0.07 * 480, -5, 0.14 * 480, 10);
        X.restore();
      }
      mbox([['PSYCHIC ESSENCE THRESHOLD SIGNAL', 1.3]], 120, 40, 30, SAL, 'left', fl(0));
      if (!fl(3)) {
        T('from: TARGET IMAGE FIXATION SYSTEM', 180, 158, FC(32, 700), SAL, 'left', 'middle');
        T('to   : EVA-01 ENTRY PLUG', 180, 198, FC(32, 700), SAL, 'left', 'middle');
      }
      const bad = lt > dT,
        // our own end event: the status turns DANGER and blinks 2 anime frames on, 1 off, like the warnings
        bl = strobe(lt - dT, 24, [2, 1], true, true);
      if (bad)
        once('d', true, () => {
          cue('db');
          sfx('alarm3');
        });
      mbox(
        [
          ['STATUS:', 0.8],
          [bad ? 'DANGER' : 'ALL GREEN', 1.5],
        ],
        120,
        390,
        32,
        bad ? (bl ? 'r' : '#ff8a8a') : '#b8c090'
      );
      lbox('LIBIDO', 1420, 500, 30, SAL, fl(1), 'left', 'rgba(0,0,0,.35)');
      if (bad && bl) lbox('DESTRUDO', 1060, 636, 30, 'r', true, 'left');
      else lbox('DESTRUDO', 1060, 636, 30, SAL, fl(2), 'left', 'rgba(0,0,0,.35)');
      X.restore();
    },
  });
});
