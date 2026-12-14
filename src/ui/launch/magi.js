/* 04 MAGI (the 提訴 / 決議 deliberation screen, 103217): the three MAGI plates round a circle in a thin frame. The top
   plate, BALTHASAR·2, is LAUNCH; the other two show 承認 (approved). Above, the proposal's code block under a 起動 header
   between green rules on the left, the warning under a 癲癇警告 header between red rules on the right. */
import {
  CTA,
  EN,
  FB,
  FC,
  FM,
  FR,
  GR,
  JP,
  N1,
  N2,
  O,
  RED,
  SR,
  X,
  boxes,
  boxesW,
  fb,
  fc,
  fitz,
  fm,
  hit,
  hov,
  key,
  ln,
  note,
  pen,
  tx,
} from './kit.js';

// the fan note in four lines (for the narrow right column), fitted to mw, its last line's baseline at y
function note4(x, y, mw, z, c) {
  const L = [N1.slice(0, N1.indexOf(' · ')), N1.slice(N1.indexOf(' · ') + 3)],
    k = N2.indexOf(' AND A CLICK');
  L.push(N2.slice(0, k), N2.slice(k + 1));
  const f = Math.min(...L.map(s => fitz(s, fc, mw, z, 1, 0.06)));
  L.forEach((s, i) => tx(s, x, y - (3 - i) * f * 1.45, FC(f, 600), c, 'right', 'alphabetic', 1, f * 0.06));
}
// a header: its name between double rules, bw wide from x, its top at hy (110 high)
function head(x, hy, bw, s, c, rc) {
  pen(rc, 2.5);
  for (const y of [hy, hy + 8, hy + 102, hy + 110]) ln(x, y, x + bw, y);
  const z = fitz(s, fm, bw * 0.9, 68, 1, 0.12);
  tx(s, x + bw / 2 + z * 0.06, hy + 58, FM(z), c, 'center', 'middle', 1, z * 0.12);
}
/* the diagram at scale k round (cx, my): the circle, the two lower plates turned on it, MAGI in the middle and the
   top plate, LAUNCH. It reaches 355 k above my, 300 k below and 354 k either side. */
function diagram(cx, my, k, port) {
  const r = (port ? 210 : 200) * k,
    pz = (port ? 270 : 262) * k;
  pen(O(), 3);
  X.beginPath();
  X.arc(cx, my, r, 0, Math.PI * 2);
  X.stroke();
  const plate = (x, y, ang, name) => {
    X.save();
    X.translate(x, y);
    X.rotate(ang);
    FR(-pz * 0.45, -pz * 0.45, pz * 0.9, pz * 0.9, '#000');
    pen(O(), 3);
    X.strokeRect(-pz * 0.45, -pz * 0.45, pz * 0.9, pz * 0.9);
    X.restore();
    tx(name, x, y - 14 * k, FC((port ? 26 : 22) * k, 700), O(), 'center', 'middle', 1, 2 * k);
    tx('承認', x, y + 26 * k, FM((port ? 40 : 34) * k), GR(), 'center', 'middle');
  };
  plate(cx - r * 0.95, my + r * 0.62, -0.6, 'CASPER·3');
  plate(cx + r * 0.95, my + r * 0.62, 0.6, 'MELCHIOR·1');
  tx('MAGI', cx, my + r * 0.12, FM((port ? 52 : 44) * k), O(), 'center', 'middle');
  // the top plate is LAUNCH: flat accent, black type; black with accent type and rule while the pointer is on it
  const tw = pz * 1.25,
    th = pz * 0.95,
    tX = cx - tw / 2,
    tY = my - r - th * 0.62,
    on = hov('go'),
    fg = on ? O() : '#000';
  hit('go', tX, tY, tw, th);
  if (on) {
    FR(tX, tY, tw, th, '#000');
    SR(tX + 2, tY + 2, tw - 4, th - 4, O(), 4);
  } else FR(tX, tY, tw, th, O());
  tx('BALTHASAR·2', tX + 16 * k, tY + 26 * k, FC((port ? 22 : 18) * k, 700), fg, 'left', 'middle', 1, 2 * k);
  const lz = fitz('LAUNCH', fb, tw * 0.84, 64 * k, 1, 0.03),
    cz = fitz(CTA(), z => FC(z, 700), tw * 0.86, (port ? 24 : 19) * k, 1, 0.1);
  tx('LAUNCH', cx, tY + th * 0.62, FB(lz, 900), fg, 'center', 'alphabetic', 1, lz * 0.03);
  tx(CTA(), cx, tY + th * 0.62 + lz * 0.55, FC(cz, 700), fg, 'center', 'middle', 1, 2 * k);
}

export function draw(t, { w, h, port }) {
  const fx = port ? 36 : 110,
    fy = port ? 56 : 66,
    fw = w - 2 * fx,
    fh = h - 2 * fy;
  pen(O(), 3);
  X.strokeRect(fx, fy, fw, fh);
  // the two columns' heads, the code block and the warning
  const bw = port ? (fw - 90) / 2 : 340,
    lx = fx + (port ? 30 : 40),
    rx = fx + fw - (port ? 30 : 40) - bw,
    hy = fy + 40;
  head(lx, hy, bw, '起動', O(), GR(0.9));
  head(rx, hy, bw, JP, RED, RED);
  const cy = hy + 170;
  tx('CODE : 696', lx, cy, FC(port ? 40 : 44, 700), O(), 'left', 'alphabetic', 1, 1);
  ['FILE : MAGI_SYS', 'EXTENSION : LAUNCH', 'PRIORITY : AAA'].forEach((s, i) =>
    tx(s, lx, cy + 38 + i * 30, FC(22, 700), O(), 'left', 'alphabetic', 1, 2)
  );
  const ez = fitz(EN, fb, bw, 30, 1, 0.05);
  SR(rx + 1, cy - ez * 1.15, bw - 2, ez * 1.6, RED, 2);
  tx(EN, rx + bw / 2, cy - ez * 0.32, FB(ez, 900), RED, 'center', 'middle', 1, ez * 0.05);
  ['CONTAINS FLASHING', 'LIGHTS AND STROBE', 'EFFECTS'].forEach((s, i) =>
    tx(s, rx, cy + 46 + i * 32, FC(25, 700), RED, 'left', 'alphabetic', 1, 2)
  );
  const colBot = cy + 118; // the columns' foot
  if (!port && w / h >= 1.6) {
    // a wide screen: the diagram centred in the frame's height, the key and the checkboxes in a column at the foot
    // of the left column, the note at the foot of the right one, both beside the lower plates
    const k = Math.min(1, (fh - 60) / 655),
      my = (fy + 30 + 355 * k + fy + fh - 30 - 300 * k) / 2;
    diagram(w / 2, my, k, false);
    const o = { z: 20, c: O(), dir: 'col' },
      bx = boxesW(o),
      yq = fy + fh - 40 - bx.h + 20 * 0.65;
    key('ENTER', 'LAUNCH', lx, yq - 50, 14, O(0.9));
    boxes(lx, yq, o);
    note4(fx + fw - 40, fy + fh - 40, bw + 40, 14, O(0.6));
    return;
  }
  if (!port) {
    // a squarer screen: the checkboxes, the key and the note in a row along the frame's foot, the diagram above it
    // as large as the room allows (the top plate between the two columns, the lower plates inside the frame)
    const rowY = fy + fh - 50,
      o = { z: 20, c: O() },
      r = boxes(lx, rowY, o),
      kx = key('ENTER', 'LAUNCH', lx + r.w + 40, rowY, 14, O(0.9));
    note(fx + fw - 40, rowY - 5, fx + fw - 40 - kx - 40, 13, O(0.6), 'right');
    const top = fy + 30,
      bot = rowY - 45,
      k = Math.max(0.6, Math.min(1.35, (bot - top) / 655, (fw - 2 * (40 + bw) - 80) / 327, (fw - 80) / 708)),
      my = (top + 355 * k + bot - 300 * k) / 2;
    diagram(w / 2, my, k, false);
    return;
  }
  // portrait: the diagram and the checkboxes under it, as one group between the columns and the note at the foot
  const G = 40,
    o = { z: 40, c: O(), al: 'center' },
    bx = boxesW(o);
  o.z *= Math.min(1, (fw - 60) / bx.w);
  const bh = boxesW(o).h,
    nTop = fy + fh - 88,
    avail = nTop - G - (colBot + G) - (G + bh),
    k = Math.max(0.5, Math.min(1.07, avail / 670, (fw - 40) / 738)),
    gh = 670 * k + G + bh,
    top = colBot + G + Math.max(0, (nTop - G - (colBot + G) - gh) / 2),
    my = top + 370 * k;
  diagram(w / 2, my, k, true);
  boxes(w / 2, top + 670 * k + G + bh / 2, o);
  note(w / 2, fy + fh - 70, fw - 60, 18, O(0.6), 'center');
}
