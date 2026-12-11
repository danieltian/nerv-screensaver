import { X } from '../../core/canvas.js';
import { TAU, chance, clamp, fbm, pick, ri, rr } from '../../core/util.js';
import { A, CEL } from '../../core/era.js';
import { CJK, FB, FM, FT, T } from '../../core/type.js';
import { L, blink } from '../../core/draw.js';
import { def } from '../widget.js';

def('city', { minW: 170, minH: 120, pref: 'wide', w: 2, era: { tv: 1.5, eoe: 1, rb: 1.2 } }, p => {
  const mode = chance(0.5) ? 'city' : 'terrain',
    G = mode === 'city' ? ri(7, 11) : ri(14, 22),
    bl = [];
  /* Tokyo-3's armament buildings are raised out of the ground and lowered back into it. About 30 % are moving, each
     one way only and slowly (2.5–6 % of its height a second): risers stop at full height; sinkers stop flush with
     the street and stay there, their roofs highlighted green (owner's request: no bobbing up and down, and a sunk
     building is not hidden). The blocks are solid: painted far to near, each showing only the two walls and the roof
     that face the viewer, all opaque, so a nearer block hides what stands behind it. */
  if (mode === 'city')
    for (let i = 0; i < G; i++)
      for (let j = 0; j < G; j++)
        if (chance(0.55)) {
          const mv = chance(0.3) ? (chance(0.5) ? 1 : -1) : 0;
          bl.push({
            x: i - G / 2 + 0.5,
            z: j - G / 2 + 0.5,
            h: rr(0.3, 3) * (chance(0.15) ? 2 : 1),
            s: rr(0.28, 0.42),
            mv,
            f0: mv > 0 ? rr(0.1, 0.6) : mv < 0 ? rr(0.15, 0.9) : 1, // starting fraction of the full height
            rate: rr(0.025, 0.06),
          });
        }
  let t0 = null; // the first draw: the buildings' movement is timed from it
  const tg = { x: rr(-G / 3, G / 3), z: rr(-G / 3, G / 3) },
    yaw0 = Math.PI / 4 + (ri(0, 3) * Math.PI) / 2,
    ysp = 0,
    pitch = 0.6155,
    seed = rr(0, 99),
    tl = pick(['TARGET', '使徒', 'ANGEL', 'BLUE']);
  const title =
    mode === 'city'
      ? pick(['TOKYO-3', '第3新東京市', 'URBAN DEFENSE', 'BUILDING RETRACTION', '兵装ビル'])
      : pick(['TERRAIN SCAN', 'GEOFRONT', '地形解析', 'HAKONE SECTOR', 'TOPOGRAPHY']);
  const lc = CEL() ? 'a' : 'g';
  return {
    title,
    draw(x, y, w, h, t) {
      const yaw = yaw0 + t * ysp,
        c1 = Math.cos(yaw),
        s1 = Math.sin(yaw),
        cp = Math.cos(pitch),
        sp = Math.sin(pitch);
      const sc = Math.min((w * 0.9) / (G * 1.42), (h * 0.92) / (G * 0.82 + (mode === 'city' ? 4.5 : 2.6))),
        ox = x + w / 2,
        oy = y + h * (mode === 'city' ? 0.62 : 0.58);
      const P = (px, py, pz) => {
          const xr = px * c1 - pz * s1,
            zr = px * s1 + pz * c1,
            yr = py * cp - zr * sp;
          return [ox + xr * sc, oy - yr * sc];
        },
        DZ = (px, pz) => px * s1 + pz * c1;
      X.lineWidth = 1;
      if (mode === 'city') {
        X.strokeStyle = A(lc, 0.25);
        X.beginPath();
        for (let i = 0; i <= G; i++) {
          const a = P(i - G / 2, 0, -G / 2),
            b = P(i - G / 2, 0, G / 2),
            c = P(-G / 2, 0, i - G / 2),
            d = P(G / 2, 0, i - G / 2);
          X.moveTo(a[0], a[1]);
          X.lineTo(b[0], b[1]);
          X.moveTo(c[0], c[1]);
          X.lineTo(d[0], d[1]);
        }
        X.stroke();
        X.strokeStyle = A(lc, 0.9);
        X.lineWidth = CEL() ? 1.4 : 1;
        // an opaque face: black underneath, so a tint never lets what is behind show through
        const poly = (pts, fill) => {
          X.beginPath();
          pts.forEach((q, i) => (i ? X.lineTo(q[0], q[1]) : X.moveTo(q[0], q[1])));
          X.closePath();
          X.fillStyle = '#000';
          X.fill();
          X.fillStyle = fill;
          X.fill();
          X.stroke();
        };
        if (t0 === null) t0 = t;
        // painter's order: the far blocks first (DZ grows towards the viewer)
        for (const b of bl.slice().sort((p, q) => DZ(p.x, p.z) - DZ(q.x, q.z))) {
          const hh = b.h * clamp(b.f0 + b.mv * b.rate * (t - t0), 0, 1),
            s = b.s,
            q = [
              [-s, -s],
              [s, -s],
              [s, s],
              [-s, s],
            ];
          const v = q.map(o => P(b.x + o[0], 0, b.z + o[1]));
          if (hh < 0.02) {
            // sunk: the roof sits flush with the street, highlighted
            X.strokeStyle = A('g');
            poly(v, A('g', 0.55));
            X.strokeStyle = A(lc, 0.9);
            continue;
          }
          const u = q.map(o => P(b.x + o[0], hh, b.z + o[1])),
            dc = DZ(b.x, b.z);
          // the walls that face the viewer (their middles nearer than the block's centre), then the roof
          for (let k = 0; k < 4; k++) {
            const k2 = (k + 1) % 4;
            if (DZ(b.x + (q[k][0] + q[k2][0]) / 2, b.z + (q[k][1] + q[k2][1]) / 2) <= dc + 1e-6) continue;
            poly([v[k], v[k2], u[k2], u[k]], k % 2 ? A(lc, 0.16) : '#000');
          }
          poly(u, A(lc, 0.3));
        }
      } else {
        const hf = (i, j) => fbm(i * 0.18 + seed, j * 0.18) * 2.4 + 0.6;
        X.strokeStyle = A(CEL() ? 'g' : 'g', 0.75);
        X.lineWidth = CEL() ? 1.4 : 1;
        X.beginPath();
        for (let j = 0; j <= G; j++)
          for (let i = 0; i <= G; i++) {
            const q = P(i - G / 2, hf(i, j), j - G / 2);
            i ? X.lineTo(q[0], q[1]) : X.moveTo(q[0], q[1]);
          }
        for (let i = 0; i <= G; i += 2)
          for (let j = 0; j <= G; j++) {
            const q = P(i - G / 2, hf(i, j), j - G / 2);
            j ? X.lineTo(q[0], q[1]) : X.moveTo(q[0], q[1]);
          }
        X.stroke();
      }
      const tb = P(tg.x, 0, tg.z),
        tt = P(tg.x, 4.2, tg.z);
      X.strokeStyle = A('r', 0.85);
      X.lineWidth = 1.5;
      X.setLineDash([3, 3]);
      L(tb[0], tb[1], tt[0], tt[1]);
      X.setLineDash([]);
      const q = (t * 0.8) % 1;
      X.beginPath();
      X.ellipse(tb[0], tb[1], 4 + 18 * q, 2 + 7 * q, 0, 0, TAU);
      X.strokeStyle = A('r', 1 - q);
      X.stroke();
      if (blink(t, 2, 0.7)) {
        X.fillStyle = A('r');
        X.beginPath();
        X.moveTo(tt[0] - 8, tt[1] - 14);
        X.lineTo(tt[0] + 8, tt[1] - 14);
        X.lineTo(tt[0], tt[1]);
        X.closePath();
        X.fill();
        T(tl, tt[0] + 11, tt[1] - 11, CJK.test(tl) ? FM(13) : FB(13, 800), A('r'), 'left', 'middle');
      }
      T(
        `YAW ${((((yaw % TAU) + TAU) % TAU) * 57.2958).toFixed(1)}°  PITCH ${(pitch * 57.3).toFixed(1)}°`,
        x + 4,
        y + h - 4,
        FT(11),
        A(lc, 0.8),
        'left',
        'bottom'
      );
    },
  };
});
