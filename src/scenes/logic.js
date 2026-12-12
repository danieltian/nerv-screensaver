import { H, W, X } from '../core/canvas.js';
import { hash, mkOnce, rr } from '../core/util.js';
import { FB, T } from '../core/type.js';
import { DS, flickered, FR, L } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// v4-S34c: LOGICsys infection. A mint wiring diagram of subsystems (MAIN, I/Osys, LOGICsys, CIsys, X-prog), each a
// stack of cells with an index strip and tiny code labels. The infection runs as a timed state machine with hard
// per-cell switches, along the links: X-prog and CIsys (and their links) turn red at once; within 4 anime frames
// I/Osys and LOGICsys show random mixed red/green cells for 1.7 s, then go solid red; MAIN reddens from the top;
// cut to a close-up of MAIN, which snaps to red and holds; black.
const G = '#7ae8a0',
  R = '#c00010',
  CF = s => `700 ${s}px "Courier New",Courier,monospace`,
  MN = [
    'pushds',
    'pushsi',
    'movsi 0',
    'read 1',
    'pushcx',
    'cmpsi disk',
    'length 0',
    'pushjust',
    'acrds,dx',
    'ptr,ds',
    'movcx',
    '1000h',
    'popdi',
    'popsi',
    'popds',
    'write',
    'flags',
    'write:movdx',
    'offset write',
    'write2',
    'end of data',
    'jcor_09',
    'popcx',
    'jnzerror09',
    'ret',
    'write close',
    'close',
    'movcs word',
    'idiblock',
    'mov offset',
    'date time',
    'cmphyte',
    'restore',
    'division 0',
  ],
  // subsystem stacks in design space: x, y, width, height, title, title above (1) or below (0)
  ST = {
    main: [81, 20, 100, 350, '', 0],
    io: [347, 40, 112, 262, 'I/Osys', 1],
    lg: [245, 336, 128, 430, 'LOGICsys', 0],
    ci: [574, 180, 112, 370, 'CIsys', 0],
  },
  XP = [1006, 88, 287, 748],
  LINKS = [
    ['main', 'io', 183, 80, 347, 118],
    ['main', 'io', 183, 210, 347, 262],
    ['main', 'lg', 183, 330, 245, 392],
    ['io', 'ci', 461, 150, 574, 222],
    ['lg', 'ci', 375, 430, 574, 486],
    ['io', 'xp', 461, 70, 1006, 130],
    ['ci', 'xp', 688, 262, 1006, 170],
    ['ci', 'xp', 688, 500, 1006, 702],
  ];

EV('logic', { tv: 1.6, eoe: 2, rb: 1 }, 'tension', () => {
  const once = mkOnce(),
    // timeline (v4-S34c at true speed, with a longer all-green opening)
    T1 = rr(4.6, 5.4),
    T1b = T1 + 4 / 24,
    T2 = T1 + 1.96,
    T3 = T1 + 2.69,
    T4 = T1 + 3.13,
    T5 = T1 + 4.38,
    sd = rr(0, 99);
  // state of one cell: 0 green, 1 red
  function cell(id, r, n, lt) {
    if (id === 'xp' || id === 'ci') return lt >= T1;
    if (id === 'io' || id === 'lg') {
      if (lt >= T2) return true;
      if (lt < T1b) return false;
      // mixed: about half the cells red; a few re-roll every 6 anime frames
      const k = Math.floor((lt - T1b) * 4);
      return hash(sd + r * 7.13 + (id === 'io' ? 0 : 50) + (hash(r * 3.1 + k) < 0.25 ? k * 1.7 : 0)) < 0.5;
    }
    // MAIN reddens from the top within half a second of T2
    return lt >= T2 && r < ((lt - T2) / 0.5) * n;
  }
  const solid = (id, lt) => (id === 'xp' || id === 'ci' ? lt >= T1 : id === 'main' ? lt >= T2 + 0.5 : lt >= T2);
  function stack(id, lt) {
    const [x, y, w, h, nm, above] = ST[id],
      n = Math.floor((h - 8) / 13),
      red = solid(id, lt);
    X.strokeStyle = red ? R : G;
    X.lineWidth = 2;
    X.strokeRect(x, y, w, h);
    // index strip of small square markers beside the stack
    X.strokeStyle = G;
    X.lineWidth = 1.2;
    X.strokeRect(x - 18, y, 14, h);
    for (let r = 0; r < n; r += 3) X.strokeRect(x - 15, y + 6 + r * 13, 8, 8);
    for (let r = 0; r < n; r++) FR(x + 6, y + 6 + r * 13, w - 12, 9, cell(id, r, n, lt) ? R : G);
    for (let r = 0; r < Math.floor(h / 17); r++)
      T(MN[(r * 3 + x) % MN.length], x + w + 8, y + 9 + r * 17, CF(12), G, 'left', 'middle');
    if (nm) T(nm, x + w / 2, above ? y - 16 : y + h + 26, CF(24), G, 'center', 'middle');
  }
  // the link lines, red once either end is
  const links = (lt, set) =>
    set.forEach(([a, b, x1, y1, x2, y2]) => {
      X.strokeStyle = solid(a, lt) || solid(b, lt) ? R : G;
      L(x1, y1, x2, y2);
    });
  // the subsystem stacks with MAIN's letters and notes (cu: the close-up, where MAIN's stack becomes the giant bar
  // and MAIN stays green until it snaps at T4)
  function cluster(lt, cu) {
    Object.keys(ST).forEach(id => (cu && id === 'main') || stack(id, lt));
    const mr = cu ? lt >= T4 : lt >= T2 + 0.5;
    ['M', 'A', 'I', 'N'].forEach((c, i) => T(c, 132, 440 + i * 82, CF(86), mr ? R : G, 'center', 'middle'));
    ['nrve main', 'comal 9', 'system 2.0', 'calmet hl'].forEach((s, i) =>
      T(s, 100, 790 + i * 19, CF(15), G, 'left', 'middle')
    );
  }
  // X-prog: an outlined listing that steps a line every 3 anime frames
  function xprog(lt) {
    const xr = lt >= T1,
      [x, y, w, h] = XP,
      st = Math.floor(lt * 8);
    X.strokeStyle = xr ? R : G;
    X.lineWidth = 2;
    X.strokeRect(x, y, w, h);
    T('X-prog', x + 12, y - 18, CF(24), xr ? R : G, 'left', 'middle');
    for (let r = 0; r < 41; r++) {
      const i = r + st;
      T(
        MN[(i * 5) % MN.length] + ' ' + Math.floor(hash(i * 1.7) * 90 + 10),
        x + 10,
        y + 14 + r * 18,
        CF(13),
        xr ? R : G,
        'left',
        'middle'
      );
      if (r % 4 === 1) T(MN[(i * 7) % MN.length], x - 12, y + 14 + r * 18, CF(12), G, 'right', 'middle');
    }
  }
  // the slanted panel of dense red text at the right edge
  function redPanel(lt) {
    for (let r = 0; r < 70; r++) {
      const yy = 4 + r * 13,
        x0 = 1338 + yy * 0.07;
      FR(x0, yy, 30 + hash(r * 2.3 + Math.floor(lt * 8)) * 160, 6, 'rgba(200,20,16,.85)');
    }
  }
  function diagram(lt, cu) {
    X.lineWidth = 2;
    links(lt, LINKS);
    cluster(lt, cu);
    xprog(lt);
    redPanel(lt);
  }
  /* portrait (a phone held upright): the 16:9 diagram fitted to the width was a strip across the middle, so it is
     cut in two and stacked in a design space 900 × 1800: the subsystem stacks on top (moved by PC), X-prog below on
     the right (PX) and the slanted red panel below on the left (PR). The links into X-prog run from the stacks'
     bottom corners to its top edge (portrait units), clear of the other stacks. */
  const PC = [31, 20],
    PX = [-416, 880],
    PR = [-1298, 880],
    LINKP = [
      ['io', 'xp', 490, 322, 620, 968],
      ['ci', 'xp', 610, 570, 700, 968],
      ['ci', 'xp', 717, 570, 800, 968],
    ];
  function portrait(lt) {
    const s = Math.min(W / 900, H / 1800);
    X.save();
    X.translate((W - 900 * s) / 2, (H - 1800 * s) / 2);
    X.scale(s, s);
    // the same tilt as landscape, about the middle of the tall frame
    X.transform(1, 0, -0.045, 1, 40.5, 0);
    if (lt < T3) {
      X.lineWidth = 2;
      links(lt, LINKP);
      X.save();
      X.translate(...PC);
      links(lt, LINKS.slice(0, 5));
      cluster(lt);
      X.restore();
      X.save();
      X.translate(...PX);
      xprog(lt);
      X.restore();
      X.save();
      X.translate(...PR);
      redPanel(lt);
      X.restore();
    } else {
      // the close-up on MAIN: the letters large down the frame, the giant bar along its left edge
      X.save();
      X.translate(40, -339);
      X.scale(2.2, 2.2);
      X.lineWidth = 2;
      links(lt, LINKS.slice(0, 5));
      cluster(lt, true);
      X.restore();
      X.fillStyle = lt >= T4 ? R : G;
      X.beginPath();
      // (on past the design space, through the letterbox bands of a phone taller than 1:2)
      X.moveTo(93, -300);
      X.lineTo(233, -300);
      X.lineTo(127, 2100);
      X.lineTo(-13, 2100);
      X.closePath();
      X.fill();
    }
    X.restore();
  }
  return flickered({
    dur: T5 + 0.5,
    draw(lt) {
      FR(0, 0, W, H, '#000');
      if (lt >= T5) return;
      once('c' + Math.floor(lt), lt < T1, () => chatS('chatter'));
      once('t1', lt >= T1, () => sfx('ng'));
      once('mx', lt >= T1b, () => sfx('relay'));
      [0.4, 0.8, 1.2].forEach(d => once('m' + d, lt >= T1b + d, () => chatS('relay')));
      once('t2', lt >= T2, () => sfx('ng'));
      once('t4', lt >= T4, () => sfx('alarm'));
      if (W < H) return portrait(lt);
      DS();
      // the diagram is seen tilted: verticals lean slightly to the right towards the top
      X.transform(1, 0, -0.045, 1, 24, 0);
      if (lt < T3) diagram(lt);
      else {
        // close-up on MAIN: the giant slanted MAIN bar and the letters, which snap to red at T4
        const red = lt >= T4;
        X.save();
        X.translate(-40, -560);
        X.scale(2.05, 2.05);
        diagram(lt, true);
        X.restore();
        X.fillStyle = red ? R : G;
        X.beginPath();
        X.moveTo(40, -10);
        X.lineTo(170, -10);
        X.lineTo(130, 910);
        X.lineTo(0, 910);
        X.closePath();
        X.fill();
      }
      X.restore();
    },
  });
});
