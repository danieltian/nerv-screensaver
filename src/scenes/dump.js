import { H, W, X } from '../core/canvas.js';
import { E } from '../core/era.js';
import { R, chance, clamp, hash, mkOnce, pick, ri, rr } from '../core/util.js';
import { sz } from '../core/type.js';
import { FR, flickered } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';
import { hexPage } from './trace.js';

const AA = 'ACDEFGHIKLMNPQRSTVWY',
  AN = 'abcdefghijklmnopqrstuvwxyz0123456789',
  SP = ['Yl', 'Cu', 'Sc', 'Bs', 'Bt', 'Ec', 'Tt', 'Ta'],
  digits = n => Array.from({ length: n }, () => ri(0, 9)).join(''),
  alnum = n => Array.from({ length: n }, () => AN[ri(0, 35)]).join('');
// run-on key=value soup with no spaces, the shape of the strings in v1-S25 / v3-S25
const TOK = [
  () => `${pick(['Left', 'Right'])}Gauge=${digits(ri(9, 13))}`,
  () => `${pick(['Left', 'Right'])}ToyBox=${digits(ri(9, 13))}`,
  () => `Name=${pick(['Level', 'G.', 'F.', 'K.'])}${ri(1, 60)}bg=bg${alnum(7)}.zlt`,
  () => `song=${ri(1, 6)};gkc\\${pick(['ktn', 'gdn', 'fty', 'fzp', 'bss'])}_${pick(['low', 'med', 'hi', 'mus1'])}.mid;`,
  () => `[LEVEL${pick(['K', 'P', 'G', 'L'])}0${ri(10, 99)}${alnum(3).toUpperCase()}]`,
  () => `K${ri(50, 80)}n${ri(1, 9)}=${digits(7)}`,
  () => `gauge=art\\${pick(['wuk', 'wub', 'wug', 'wup'])}.ar`,
  () => `${pick(['mid', ''])}friction=${ri(1, 9)}`,
  () => `pupprob=${ri(1, 30)}`,
  () => `${pick(['', 'ar'])}WindStart=${ri(1, 4)}00`,
  () => `leveltoys=${ri(0, 1)}${alnum(4).toUpperCase()}`,
  () => `color=${ri(1, 6)}`,
];

/* `hex`: the red hex dump that ends the v4-S27a montage (still videoframe_72503, drawn by hexPage in trace.js) as a
   memory dump of its own. No reference shot holds it, so it takes the soup's anime-frame jumps: runs of a new page
   every anime frame, then one page held for 0.3–1.2 s. Five pages, each a different address range, are drawn up
   front and flipped in random order. At the owner's request it carries the CRT flicker (crtFlicker in core/draw.js). */
function hexDump(once) {
  const tw = clamp(Math.round(W), 320, 1280),
    th = Math.max(120, Math.round((tw * H) / W)),
    pages = [];
  for (let i = 0, a = ri(0x20, 0x3ff) * 16; i < 5; i++) {
    const c = document.createElement('canvas');
    c.width = tw;
    c.height = th;
    a = hexPage(c.getContext('2d'), tw, th, a) + ri(0, 64) * 16;
    pages.push(c);
  }
  // the page on each anime frame, and whether it is part of a run (a flip on every frame)
  const seq = [];
  let last = -1;
  const next = () => {
    let p;
    do p = ri(0, pages.length - 1);
    while (p === last);
    return (last = p);
  };
  while (seq.length < 480) {
    const p = next();
    for (let k = ri(8, 28); k > 0; k--) seq.push([p, 0]);
    for (let k = ri(4, 12); k > 0; k--) seq.push([next(), 1]);
  }
  return flickered({
    dur: 10,
    draw(lt) {
      const [p, run] = seq[Math.floor(lt * 24) % seq.length];
      X.drawImage(pages[p], 0, 0, W, H);
      // a relay rattles with the flips; the drive works between them
      if (run) chatS('relay');
      once('c' + Math.floor(lt / 0.8), true, () => chatS('chatter'));
    },
  });
}

EV('dump', { tv: 1.6, eoe: 1.2, rb: 1.4 }, 'plan', () => {
  // ?v=soup|protein|hex pins the variant for test captures
  const pin = new URLSearchParams(location.search).get('v'),
    r = R(),
    v = ['soup', 'protein', 'hex'].includes(pin) ? pin : r < 0.2 ? 'hex' : r < 0.52 ? 'protein' : 'soup',
    once = mkOnce();
  if (v === 'hex') return hexDump(once);
  if (v === 'soup') {
    /* v1-S25–S27, v3-S25–S26: a pale serif-mono wall that jumps to a different random crop every anime frame, with
       single-frame full-screen red flashes that accelerate. The footage puts them 6, 5 and 3 anime frames apart (up to
       8 a second); for photosensitive comfort the owner asked for them slower, so ours are 12, 10 and 8 af apart
       (2–3 a second), and each lasts a single field (1/60 s) rather than a whole anime frame. The arc repeats with a fresh quiet stretch; the first page of each run is large type, later
       pages small (v3) or all about 15 rows (v1). */
    const RED = [0, 12, 22, 30], // the red frames, in anime frames after the quiet stretch
      TAIL = 34, // anime frames from the first red to the run's end; a run that ends on one more red adds 5
      rows = Array.from({ length: 140 }, () => {
        let s = '';
        while (s.length < 320) s += pick(TOK)();
        return s;
      }),
      runs = [];
    for (let a = 0; a < 400;) {
      const q = ri(6, 30), // quiet anime frames before the reds
        fin = chance(0.5); // v1 ends its shot on one more red frame, v3 doesn't
      runs.push({ a, q, len: q + TAIL + (fin ? 5 : 0), fin, small: chance(0.5) });
      a += q + TAIL + (fin ? 5 : 0);
    }
    runs.end = runs[runs.length - 1].a + runs[runs.length - 1].len;
    return {
      dur: 10,
      draw(lt) {
        const af = Math.floor(lt * 24) % runs.end;
        let ru = runs[0];
        for (const r of runs) if (af >= r.a) ru = r;
        const k = af - ru.a,
          rk = k - ru.q;
        once('c' + Math.floor(lt / 0.8), true, () => chatS('chatter'));
        // a red frame shows for its first field only; the rest of that anime frame is the page
        if ((RED.includes(rk) || (ru.fin && k === ru.len - 1)) && lt * 24 - Math.floor(lt * 24) < 24 / 60) {
          once('r' + Math.floor(lt * 24) + '-' + ru.a, rk === 0, () => sfx('stat'));
          FR(0, 0, W, H, '#ee1a1e');
          return;
        }
        FR(0, 0, W, H, '#000');
        const h = (n, m = 1) => hash(af * 13.7 + n * 3.1 + ru.a) * m,
          // rows per screen: a new type size every anime frame made the GPU rasterise every glyph again (16 ms
          // frames at 4K), so there are three sizes, which stay cached
          n = k < 2 ? 14 : ru.small ? 25 : 15,
          lp = H / n,
          sx = n > 20 ? 0.82 : 0.92,
          fs = lp * 0.86,
          adv = fs * 0.6 * sx,
          r0 = Math.floor(h(2, rows.length)),
          c0 = Math.floor(h(3, 120)),
          nc = Math.ceil(W / adv) + 2,
          x0 = -h(4) * adv,
          y0 = -h(5) * lp * 0.6;
        X.save();
        X.font = `400 ${sz(fs)}px "Courier New",Courier,monospace`;
        X.fillStyle = '#e6dcd2';
        X.textAlign = 'left';
        X.textBaseline = 'top';
        X.scale(sx, 1);
        for (let i = 0; i <= n + 1; i++) {
          const s = rows[(r0 + i) % rows.length];
          X.fillText(s.slice(c0 + (i % 3), c0 + (i % 3) + nc), x0 / sx, y0 + i * lp);
        }
        X.restore();
      },
    };
  }
  /* v1-S46a: a big bold sequence alignment, 8-row blocks labelled Yl…Ta under position numbers, filling ~90 % of the
     width. It appears as a subliminal double flash (1 field on, 2 off, 1 on). Here each cut to a new stretch of the
     alignment comes in with that double flash, then holds while the page moves up. At the owner's request it moves a
     whole line at a time, as a terminal does, instead of sliding smoothly, at 6–13 lines a second. */
  const blocks = [],
    BL = 56;
  for (let b = 0; b < 14; b++) {
    const base = Array.from({ length: BL }, () => AA[ri(0, 19)]);
    blocks.push(
      SP.map((s, i) => {
        let q = base.map(c => (R() < 0.2 ? (R() < 0.35 ? '-' : AA[ri(0, 19)]) : c)).join('');
        if (b === 0) q = ' '.repeat(i * 3) + q.slice(i * 3); // the first block starts in a staircase
        return [s, q];
      })
    );
  }
  const cuts = [];
  let te = 0.05;
  for (; te < 30; te += rr(0.9, 2.2)) cuts.push([te, ri(0, blocks.length - 1), rr(0.2, 0.45)]); // drift in H/s
  return {
    dur: 10,
    draw(lt) {
      FR(0, 0, W, H, '#000');
      const lap = Math.floor(lt / te),
        tl = lt - lap * te;
      let cu = null;
      for (const c of cuts) if (tl >= c[0]) cu = c;
      if (!cu) return;
      const s = tl - cu[0],
        f = Math.floor(s * 60);
      once('i' + lap + '-' + cu[0], true, () => sfx('stat'));
      once('c' + Math.floor(lt / 1.1), true, () => chatS('chatter'));
      if (f === 1 || f === 2 || f === 4 || f === 5) return; // on 1, off 2, on 1, off 2, then hold
      const lp = H / 30,
        adv = Math.min((W * 0.85) / (BL + 1), lp * 0.95),
        fs = adv / 0.6,
        gx = W * 0.12,
        top = -Math.floor((Math.max(0, s - 0.1) * cu[2] * H) / lp) * lp, // whole lines only
        col = E.id === 'rb' ? '#a4ff40' : '#7fdf92';
      X.font = `700 ${sz(fs)}px "Courier New",Courier,monospace`;
      X.fillStyle = X.strokeStyle = col;
      X.lineWidth = fs * 0.07;
      X.textAlign = 'left';
      X.textBaseline = 'middle';
      for (let r = 0, b = cu[1]; ; r += 10, b++) {
        const y = top + lp * (0.6 + r);
        if (y > H + lp) break;
        if (y + lp * 10 < 0) continue;
        const bk = blocks[b % blocks.length],
          n0 = 50 + (b % blocks.length) * BL;
        let nums = '';
        for (let j = 0; j < BL; j += 10) nums += String(n0 + j).padEnd(10);
        X.fillText(nums, gx, y);
        bk.forEach(([nm, q], i) => {
          const yy = y + lp * (i + 1.2);
          X.strokeText(nm, W * 0.06, yy);
          X.fillText(nm, W * 0.06, yy);
          X.strokeText(q, gx, yy);
          X.fillText(q, gx, yy);
        });
      }
    },
  };
});
