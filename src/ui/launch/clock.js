/* 10 ACTIVATION CLOCK, after the racing timer (the battery scene's internal-battery monitor, v3-S10; owner,
   2026-12-13: "update it to look like the racing timer"). The gradient bezel, green at the top right running to red
   at the bottom left, with its mint dashes; on the black screen the warning in red where the scene's message line
   runs, a boxed 起動待機中 / 現在時刻 label, the local time in the scene's huge slanted amber segments (no unlit
   segments), the hazard-striped box is LAUNCH with the supply-system box under it, and the mode band's keys are
   音響 SOUND and 音楽 MUSIC, the red bar under a key lit while it is on. The note under the bezel. The scene's own
   colours whatever the era. Nothing flashes; only the seconds change. On a tall screen the parts stack and the two
   keys take a row each. */
import { seven, stripes } from '../../core/draw.js';
import {
  AUDIO,
  CTA,
  EN,
  FB,
  FC,
  FL,
  FM,
  FR,
  JP,
  RED,
  SR,
  TOUCH,
  X,
  fc,
  fitz,
  hit,
  hov,
  key,
  keyW,
  note,
  tick,
  tx,
  wd,
} from './kit.js';

const AM = '#ffb21e', // type and digits
  OR = '#ff7b00', // box lines
  MN = '#7dffb0', // the bezel's dashes
  RD = '#e8201a', // stripes and the mode bars
  L1 = 'CONTAINS FLASHING LIGHTS',
  L2 = 'AND STROBE EFFECTS',
  p2 = v => String(v).padStart(2, '0');

// Mincho made chunky with a stroke of its own colour, as the scene's boxes have it
function ts(s, x, y, f, c, lw, al = 'left', bl = 'middle') {
  X.font = f;
  X.textAlign = al;
  X.textBaseline = bl;
  X.lineJoin = 'round';
  X.lineWidth = lw;
  X.strokeStyle = c;
  X.strokeText(s, x, y);
  X.fillStyle = c;
  X.fillText(s, x, y);
}

// the warning where the scene's red message line runs: 癲癇警告 boxed and EPILEPSY WARNING on one line, the
// flashing-lights line under it (in two when one would be small); fitted to mw from (x, y); returns the height
function warn(x, y, mw, z0, draw = true) {
  const kw = z => wd(JP, FM(z * 1.05)) + z * 0.8,
    w1 = z => kw(z) + z * 0.7 + wd(EN, FB(z, 900), 0.9, z * 0.05),
    z = Math.min(z0, (z0 * mw) / w1(z0)),
    kh = z * 1.5,
    l1 = fitz(FL, fc, mw, z * 0.7, 1, 0.08),
    one = l1 >= z * 0.68,
    lz = one ? l1 : fitz(L1, fc, mw, z * 0.7, 1, 0.08),
    hgt = kh + z * 0.55 + lz * (one ? 1 : 2.35);
  if (!draw) return hgt;
  const k = kw(z),
    my = y + kh / 2 + z * 0.04,
    ly = y + kh + z * 0.55 + lz * 0.8,
    lf = FC(lz, 700);
  SR(x + 1.25, y + 1.25, k - 2.5, kh - 2.5, RED, 2.5);
  tx(JP, x + k / 2, my, FM(z * 1.05), RED, 'center', 'middle');
  tx(EN, x + k + z * 0.7, my, FB(z, 900), RED, 'left', 'middle', 0.9, z * 0.05);
  if (one) tx(FL, x, ly, lf, RED, 'left', 'alphabetic', 1, lz * 0.08);
  else {
    tx(L1, x, ly, lf, RED, 'left', 'alphabetic', 1, lz * 0.08);
    tx(L2, x, ly + lz * 1.35, lf, RED, 'left', 'alphabetic', 1, lz * 0.08);
  }
  return hgt;
}

/* The monitor in its design space, the scene's own (src/scenes/battery.js lay()) with room for the note under it.
   Landscape: 1600 × 960. Tall: 900 wide and as tall as the screen allows (from about 1360 to 1950), the parts
   stacked, the spare height shared between the gaps, the LAUNCH box and the keys. */
function layL() {
  return {
    w: 1600,
    h: 960,
    grad: [900, 40, 60, 860],
    outer: [40, 40, 1520, 820],
    hole: [125, 110, 1385, 585],
    dt: [70, 49, 55], // top dashes: x, step, y
    ds: [80, 26, 70, 1530], // side dashes: y, step, left x, right x
    band: [300, 712, 1220, 118],
    keys: [
      [330, 728, 567, 86],
      [923, 728, 567, 86],
    ],
    mf: 40,
    db: [320, 50, 842], // dashes under the band: x, step, y
    warn: [150, 138, 780, 40],
    lab: [150, 322, 270, 118],
    cap: [440, 425, 500],
    ctr: [165, 452, 232],
    go: [960, 128, 535, 200],
    sup: [960, 340, 535, 100],
    note: [800, 906, 1440, 19],
  };
}
function layP(hs) {
  const wh = warn(0, 0, 716, 44, false),
    fixed = 104 + wh + 36 + 242 + 104 + 36 + 136 + 152 + 26 + 17 + 218 + 30 + 108,
    ph = Math.min(1950, Math.max(fixed, hs)),
    g = ph - fixed,
    gh = 230 + g * 0.18,
    mh = 86 + g * 0.07,
    bh = 46 + 2 * mh;
  let y = 104 + g * 0.08;
  const wy = y;
  y += wh + 36 + g * 0.1;
  const gy = y;
  y += gh + 12;
  const sy = y;
  y += 104 + 36 + g * 0.14;
  const ly = y;
  y += 136;
  const cy = y;
  y += 152 + 26 + g * 0.14;
  const hb = y,
    by = hb + 17,
    ob = by + bh + 30;
  return {
    w: 900,
    h: ph,
    grad: [840, 24, 40, ob],
    outer: [24, 24, 852, ob - 24],
    hole: [74, 80, 768, hb - 80],
    dt: [50, 26, 38],
    ds: [50, (ob - 110) / 29, 42, 856],
    band: [130, by, 722, bh],
    keys: [
      [160, by + 16, 662, mh],
      [160, by + 30 + mh, 662, mh],
    ],
    mf: Math.min(52, 40 * (mh / 86)),
    db: [140, 29, ob - 18],
    warn: [100, wy, 716, 44],
    lab: [100, ly, 270, 118],
    cap: [390, ly + 100, 426],
    ctr: [100, cy, 152],
    go: [100, gy, 716, gh],
    sup: [100, sy, 716, 104],
    note: [450, ob + 44 + g * 0.08, 820, 22],
  };
}

export function draw(t, { w, h, port }) {
  const tall = port || h > w * 1.1,
    P = tall ? layP((h * 900) / w) : layL(),
    s = Math.min(w / P.w, h / P.h),
    ox = (w - P.w * s) / 2,
    oy = (h - P.h * s) / 2,
    // the host places its buttons in stage units: the monitor's own units, moved and scaled
    at = (n, x, y, bw, bh) => hit(n, ox + x * s, oy + y * s, bw * s, bh * s);
  X.save();
  X.translate(ox, oy);
  X.scale(s, s);

  // the bezel: one gradient ring; the screen's edge in orange, a violet line down the right, the mint dashes
  const g = X.createLinearGradient(...P.grad);
  g.addColorStop(0, '#3fae58');
  g.addColorStop(0.32, '#9ccf3c');
  g.addColorStop(0.58, '#e8b020');
  g.addColorStop(0.8, '#ff6a1a');
  g.addColorStop(1, '#d0181a');
  const [bx0, by0, bw0, bh0] = P.outer,
    [hx, hy, hw, hh] = P.hole;
  X.fillStyle = g;
  X.beginPath();
  X.rect(bx0, by0, bw0, bh0);
  X.rect(hx + hw, hy, -hw, hh);
  X.fill('evenodd');
  X.strokeStyle = OR;
  X.lineWidth = 3;
  X.strokeRect(hx, hy, hw, hh);
  X.strokeStyle = '#6a3cff';
  X.lineWidth = 4;
  X.beginPath();
  X.moveTo(bx0 + bw0, by0);
  X.lineTo(bx0 + bw0, by0 + bh0);
  X.stroke();
  const [tx0, tdx, ty] = P.dt,
    [sy0, sdy, sxl, sxr] = P.ds;
  for (let i = 0; i < 30; i++) {
    FR(tx0 + i * tdx, ty, 10, 4, MN);
    FR(tx0 + i * tdx + 14, ty, 4, 4, MN);
    FR(sxl, sy0 + i * sdy, 4, 10, MN);
    FR(sxr, sy0 + i * sdy, 4, 10, MN);
  }

  // the mode band; its keys are the two checkboxes
  const [mx, my, mw, mh] = P.band,
    mg = X.createLinearGradient(mx, 0, mx + mw, 0);
  mg.addColorStop(0, '#c8b020');
  mg.addColorStop(1, '#3cc860');
  X.fillStyle = mg;
  X.fillRect(mx, my, mw, mh);
  [
    ['fx', '音響', 'SOUND', 'S'],
    ['mus', '音楽', 'MUSIC', 'M'],
  ].forEach(([n, j, e, kc], i) => {
    const [x, y, kw, kh] = P.keys[i],
      on = AUDIO[n],
      over = hov(n),
      f = P.mf,
      b = f * 0.75,
      jf = FM(f * 0.85),
      ef = FB(f, 900),
      cz = f * 0.42,
      jw = wd(j, jf),
      ew = wd(e, ef, 0.86, f * 0.03),
      tot = b + f * 0.4 + jw + f * 0.3 + ew + (TOUCH ? 0 : f * 0.45 + keyW(kc, '', cz)),
      cy = y + kh * 0.31;
    at(n, x, y, kw, kh);
    FR(x, y, kw, kh, over ? '#2c1700' : '#000');
    X.strokeStyle = over ? AM : OR;
    X.lineWidth = over ? 4 : 3;
    X.strokeRect(x + 3, y + 3, kw - 6, kh - 6);
    if (on) FR(x + 10, y + kh * 0.56, kw - 20, kh * 0.34, RD);
    let lx = x + kw / 2 - tot / 2;
    tick(on, lx, cy - b / 2, b, AM, '#000');
    lx += b + f * 0.4;
    if (!on) X.globalAlpha = 0.55;
    tx(j, lx, cy + f * 0.03, jf, AM, 'left', 'middle');
    lx += jw + f * 0.3;
    tx(e, lx, cy + f * 0.04, ef, AM, 'left', 'middle', 0.86, f * 0.03);
    X.globalAlpha = 1;
    if (!TOUCH) key(kc, '', lx + ew + f * 0.45, cy, cz, AM);
  });
  const [dx, ddx, dy] = P.db;
  for (let i = 0; i < 24; i++) FR(dx + i * ddx, dy, 14, 4, MN);

  // the warning, top left of the screen
  warn(...P.warn);

  // 起動待機中 / 現在時刻 in its box, and the caption
  const [lx, ly, lw, lh] = P.lab,
    [cx, cy, cw] = P.cap,
    cap = 'STANDING BY · LOCAL TIME:',
    cf = FC(38, 700);
  X.strokeStyle = OR;
  X.lineWidth = 3;
  X.strokeRect(lx, ly, lw, lh);
  ts('起動待機中', lx + 15, ly + 45, FM(38), AM, 0.8);
  ts('現在時刻', lx + 15, ly + 95, FM(34), AM, 0.8);
  tx(cap, cx, cy, cf, AM, 'left', 'alphabetic', Math.min(0.9, cw / wd(cap, cf)));

  // LAUNCH: the scene's hazard-striped box (内部 / INTERNAL), amber while the pointer is on it
  {
    const [x, y, bw, bh] = P.go,
      k = bh / 200,
      over = hov('go'),
      fg = over ? '#000' : AM,
      sw = Math.min(150, bw * 0.24),
      tw = bw - sw - 50,
      jz = Math.min(100 * k, fitz('起動', FM, tw, 100 * k)),
      ez = Math.min(
        50 * k,
        fitz('LAUNCH', z => FB(z, 900), tw, 50 * k, 0.86, 0.03)
      ),
      cz = Math.min(20 * k, fitz(CTA(), fc, tw, 20 * k, 1, 0.14));
    at('go', x, y, bw, bh);
    if (over) FR(x, y, bw, bh, AM);
    X.strokeStyle = OR;
    X.lineWidth = 4;
    X.strokeRect(x, y, bw, bh);
    FR(x + bw - sw - 7, y + 6, sw, bh - 12, '#000');
    stripes(x + bw - sw - 7, y + 6, sw, bh - 12, RD, 22, 0);
    ts('起動', x + 25, y + bh * 0.33, FM(jz), fg, 2);
    tx('LAUNCH', x + 25, y + bh * 0.7, FB(ez, 900), fg, 'left', 'middle', 0.86, ez * 0.03);
    tx(CTA(), x + 25, y + bh - 16 * k, FC(cz, 700), fg, 'left', 'alphabetic', 1, cz * 0.14);
  }
  // the supply-system box under it
  {
    const [x, y, bw, bh] = P.sup,
      k = bh / 104,
      jz = Math.min(40 * k, fitz('主電源供給システム', FM, bw - 40, 40 * k)),
      ez = Math.min(
        28 * k,
        fitz('MAIN ENERGY SUPPLY SYSTEM', z => FB(z, 900), bw - 40, 28 * k, 0.84)
      );
    X.strokeStyle = OR;
    X.lineWidth = 3;
    X.strokeRect(x, y, bw, bh);
    ts('主電源供給システム', x + 20, y + bh * 0.37, FM(jz), AM, 1);
    tx('MAIN ENERGY SUPPLY SYSTEM', x + 20, y + bh * 0.8, FB(ez, 900), AM, 'left', 'middle', 0.84);
  }

  // the local time in the scene's segments, lit ones only
  const d = new Date(),
    [nx, ny, nh] = P.ctr;
  seven(`${d.getHours()}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`, nx, ny, nh, AM, 'rgba(0,0,0,0)');

  // the note under the bezel
  const [nx2, ny2, nw, nz] = P.note;
  note(nx2, ny2, nw, nz, 'rgba(255,178,30,.6)', 'center');
  X.restore();
}
