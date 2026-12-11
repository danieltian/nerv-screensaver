import { H, W, X } from '../core/canvas.js';
import { R, TAU, clamp, hash, mkOnce, rr } from '../core/util.js';
import { FB, FC, T, fit } from '../core/type.js';
import { FR } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* v1-S33c: Tokyo-3 topographical map. A filled red shaded-relief map (not iso-lines on black) with a black lake and the
   octagonal Tokyo-3 street lattice, panning DOWN continuously on video, with a steady label. The footage pans at
   ~0.65 H/s; the owner found that too fast, so ours runs at 0.1 H/s. At the owner's request the map also carries
   a quick CRT flicker (a per-field brightness shimmer with frequent deeper dips, and a faint band rolling down
   about every two seconds) and a soft phosphor glow so it reads analog; the label stays steady. The map is a seamless vertical loop (3.6 screen
   heights), so the pan can run for the whole showing. */
const PV = 3.6, // map period in screen heights
  F0 = 5, // base noise cells per screen height (PV * F0 must be whole)
  SPEED = 0.1;

EV('topo', { tv: 1.6, eoe: 1.3, rb: 1.3 }, 'plan', () => {
  const once = mkOnce(),
    k = Math.min(1, 1400 / Math.max(1, W)), // texture resolution: full size up to 1400 px wide
    u = H * k, // one screen height in texture px
    cw = Math.max(2, Math.round(W * k)),
    ch = Math.max(2, Math.round(u * PV)),
    oc = document.createElement('canvas');
  oc.width = cw;
  oc.height = ch;
  const o = oc.getContext('2d');
  // periodic value noise: a random lattice, wrapped vertically so the map tiles seamlessly
  const TB = new Float32Array(65536).map(() => R());
  const vn = (x, y, per, s) => {
    const ix = Math.floor(x),
      iy = Math.floor(y),
      fx = x - ix,
      fy = y - iy,
      sx = fx * fx * (3 - 2 * fx),
      sy = fy * fy * (3 - 2 * fy),
      y0 = (((iy % per) + per) % per) << 8,
      y1 = ((((iy + 1) % per) + per) % per) << 8,
      x0 = (ix + s) & 255,
      x1 = (ix + 1 + s) & 255,
      a = TB[y0 | x0],
      b = TB[y0 | x1],
      c = TB[y1 | x0],
      d = TB[y1 | x1];
    return a + (b - a) * sx + (c - a + (a - b - c + d) * sx) * sy;
  };
  const sd = Math.floor(rr(0, 200));
  const fbm = (x, y) => {
    let v = 0,
      am = 0.5;
    for (let q = 0; q < 4; q++) {
      const f = F0 << q;
      v += am * vn(x * f, y * f, PV * f, sd + q * 37);
      am *= 0.5;
    }
    return v;
  };
  // where the city and the lake sit (texture px); the start view puts the lake on screen and the city just above it
  const cx = cw * rr(0.36, 0.48),
    cy = u * 1.0,
    cr = Math.min(cw * 0.21, u * 0.38), // octagon half-width
    lake = [
      [cx - cr * 0.55, cy + cr * 0.75],
      [cx - cr * 0.2, cy + u * 0.75],
      [cw * 0.55, cy + u * 1.25],
      [cw * 0.72, cy + u * 1.7],
      [cw * 0.9, cy + u * 2.05],
      [cw * 1.05, cy + u * 2.15],
    ],
    lw = u * 0.075;
  const segD = (px, py) => {
    let best = 1e9,
      bt = 0;
    for (let i = 0; i < lake.length - 1; i++) {
      const [ax, ay] = lake[i],
        [bx, by] = lake[i + 1],
        dx = bx - ax,
        dy = by - ay,
        t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy), 0, 1),
        d = Math.hypot(px - ax - dx * t, py - ay - dy * t);
      if (d < best) ((best = d), (bt = (i + t) / (lake.length - 1)));
    }
    return [best, bt];
  };
  // heightfield on a coarse grid, hill-shaded into black → #a00010 → #ff3030
  const g = Math.max(2, Math.round(cw / 300)),
    gx = Math.ceil(cw / g) + 1,
    gy = Math.ceil(ch / g),
    Hf = new Float32Array(gx * gy),
    M = new Float32Array(gx * gy);
  for (let j = 0; j < gy; j++)
    for (let i = 0; i < gx; i++) {
      const x = i * g,
        y = j * g,
        h = fbm(x / u, y / u);
      Hf[j * gx + i] = h;
      // lake mask: > 0 inside (wider downstream, ragged shore)
      const [d, t] = segD(x, y);
      M[j * gx + i] = lw * (0.6 + t * 0.9) - d + (h - 0.5) * u * 0.12;
    }
  // a second, finer field whose mid-level threads read as rivers and roads
  const V = new Float32Array(gx * gy);
  for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) V[j * gx + i] = fbm((i * g) / u + 7.7, (j * g) / u);
  const img = o.createImageData(gx, gy),
    px = img.data;
  for (let j = 0; j < gy; j++)
    for (let i = 0; i < gx; i++) {
      const n = j * gx + i,
        jm = (j - 1 + gy) % gy,
        jp = (j + 1) % gy,
        im = Math.max(0, i - 1),
        ip = Math.min(gx - 1, i + 1),
        sh = (Hf[jm * gx + im] - Hf[jp * gx + ip]) * 7, // light from the upper left
        I = M[n] > 0 ? 0 : clamp(0.34 + sh + (Hf[n] - 0.47) * 0.8, 0, 1);
      // mostly #600008–#a00010, shadows to near black, lit slopes towards #ff3030
      px[n * 4] = I < 0.75 ? 6 + I * 190 : 148 + (I - 0.75) * 420;
      px[n * 4 + 1] = I < 0.75 ? 0 : (I - 0.75) * 140;
      px[n * 4 + 2] = I * 18;
      px[n * 4 + 3] = 255;
    }
  const sm = document.createElement('canvas');
  sm.width = gx;
  sm.height = gy;
  sm.getContext('2d').putImageData(img, 0, 0);
  o.imageSmoothingEnabled = true;
  o.drawImage(sm, 0, 0, gx * g, gy * g);
  // fine bright strokes: contours of the relief plus the threads of the second field
  const iso = (F, lv) => {
    o.beginPath();
    for (let j = 0; j < gy - 1; j++)
      for (let i = 0; i < gx - 1; i++) {
        const a = F[j * gx + i] - lv,
          b = F[j * gx + i + 1] - lv,
          c = F[(j + 1) * gx + i + 1] - lv,
          d = F[(j + 1) * gx + i] - lv,
          m = (a > 0 ? 8 : 0) | (b > 0 ? 4 : 0) | (c > 0 ? 2 : 0) | (d > 0 ? 1 : 0);
        if (m === 0 || m === 15) continue;
        if (F !== M && M[j * gx + i] > 0 && M[(j + 1) * gx + i + 1] > 0) continue;
        const x = i * g,
          y = j * g,
          ip = (p, q) => p / (p - q),
          Tp = [x + g * ip(a, b), y],
          Rp = [x + g, y + g * ip(b, c)],
          Bp = [x + g * ip(d, c), y + g],
          Lp = [x, y + g * ip(a, d)],
          sg = (p, q) => {
            o.moveTo(p[0], p[1]);
            o.lineTo(q[0], q[1]);
          };
        if (m === 1 || m === 14) sg(Lp, Bp);
        else if (m === 2 || m === 13) sg(Bp, Rp);
        else if (m === 3 || m === 12) sg(Lp, Rp);
        else if (m === 4 || m === 11) sg(Tp, Rp);
        else if (m === 6 || m === 9) sg(Tp, Bp);
        else if (m === 7 || m === 8) sg(Lp, Tp);
        else if (m === 5) (sg(Lp, Tp), sg(Bp, Rp));
        else (sg(Lp, Bp), sg(Tp, Rp));
      }
    o.stroke();
  };
  o.lineJoin = 'round';
  o.lineWidth = Math.max(0.7, u * 0.0017);
  for (let lv = 0.25; lv < 0.75; lv += 0.028) {
    o.strokeStyle = `rgba(255,${lv > 0.55 ? 60 : 30},30,${lv > 0.55 ? 0.75 : 0.4})`;
    iso(Hf, lv);
  }
  o.lineWidth = Math.max(0.8, u * 0.0022);
  o.strokeStyle = 'rgba(255,50,40,.85)';
  iso(V, 0.47);
  o.strokeStyle = 'rgba(255,40,30,.5)';
  iso(V, 0.4);
  o.strokeStyle = '#ff3a2a';
  o.lineWidth = Math.max(1, u * 0.004);
  iso(M, 0);
  // a small ring island and a few rocks in the lake
  const [ix, iy] = [lerpP(lake, 0.42, 0), lerpP(lake, 0.42, 1)];
  o.strokeStyle = '#ff3a2a';
  o.lineWidth = Math.max(1, u * 0.005);
  o.beginPath();
  o.ellipse(ix + lw * 0.2, iy, lw * 0.5, lw * 0.32, -0.6, 0, TAU);
  o.stroke();
  o.fillStyle = '#ff3a2a';
  for (let i = 0; i < 4; i++) {
    o.beginPath();
    o.arc(ix + rr(-1, 1) * lw * 0.8, iy + rr(-1, 1) * lw, Math.max(1, u * 0.004), 0, TAU);
    o.fill();
  }
  /* Tokyo-3 (v1 #1650): an octagon of black blocks between thin bright streets, outlined diamonds at alternate
     crossings, and long 45° slabs parallel to the four diagonal sides */
  const rx = cr,
    ry = cr * 1.15,
    cell = Math.max(3, cw * 0.034),
    st = cell * 0.2,
    oct = () => {
      o.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = Math.PI / 8 + (i * Math.PI) / 4;
        o.lineTo(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry);
      }
      o.closePath();
    },
    // normalised position → texture px, in a diagonal corner's (along-normal p, along-edge q) frame
    cp = (sx, sy, p, q) => [cx + ((sx * (p + q)) / 2) * rx, cy + ((sy * (p - q)) / 2) * ry],
    corner = (x, y) => Math.max(...[-1, 1].flatMap(a => [-1, 1].map(b => (a * (x - cx)) / rx + (b * (y - cy)) / ry)));
  o.save();
  oct();
  o.clip();
  o.fillStyle = '#c81414';
  o.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
  o.fillStyle = '#050000';
  const na = Math.ceil(rx / cell) + 1,
    nb = Math.ceil(ry / cell) + 1;
  for (let a = -na; a <= na; a++)
    for (let b = -nb; b <= nb; b++) {
      const x = cx + a * cell,
        y = cy + b * cell;
      if (corner(x + cell / 2, y + cell / 2) < 0.9) o.fillRect(x + st / 2, y + st / 2, cell - st, cell - st);
    }
  for (const [sx, sy] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ])
    for (let p = 0.93; p < 1.35; p += 0.105) {
      const L = rr(0.25, 0.45);
      for (let q = -0.9 + rr(0, 0.2); q < 0.9; q += L + 0.03) {
        const P1 = cp(sx, sy, p, q),
          P2 = cp(sx, sy, p, q + L),
          P3 = cp(sx, sy, p + 0.075, q + L),
          P4 = cp(sx, sy, p + 0.075, q);
        o.beginPath();
        o.moveTo(...P1);
        o.lineTo(...P2);
        o.lineTo(...P3);
        o.lineTo(...P4);
        o.fill();
      }
    }
  o.lineWidth = st * 0.8;
  o.strokeStyle = '#c81414';
  for (let a = -na; a <= na; a++)
    for (let b = -nb; b <= nb; b++) {
      const x = cx + a * cell,
        y = cy + b * cell,
        dd = cell * 0.3;
      if ((a + b) & 1 || corner(x, y) > 0.85) continue;
      o.beginPath();
      o.moveTo(x, y - dd);
      o.lineTo(x + dd, y);
      o.lineTo(x, y + dd);
      o.lineTo(x - dd, y);
      o.closePath();
      o.fill();
      o.stroke();
    }
  o.restore();
  o.strokeStyle = '#ff2a22';
  o.lineWidth = st;
  oct();
  o.stroke();
  // the junction ring at the city's south gate
  o.beginPath();
  o.arc(cx, cy + ry * 0.98, cell * 0.7, 0, TAU);
  o.fillStyle = '#050000';
  o.fill();
  o.stroke();
  // bright suburbs spilling over the city's south-east edge (v1 #1650)
  for (let i = 0; i < 320; i++) {
    const a = rr(-0.2, 1.4),
      d = Math.min(rx, ry) * rr(0.2, 0.95);
    o.fillStyle = `rgba(255,${Math.floor(rr(40, 140))},50,${rr(0.2, 0.6)})`;
    o.fillRect(cx + Math.cos(a) * d * 1.2, cy + Math.sin(a) * d, rr(1, 2.5) * k * 1.5, rr(1, 2.5) * k * 1.5);
  }
  // the glow: a soft quarter-size copy of the map (blurred, and three tiles tall while blurring so the loop's seam
  // stays seamless), added over the map so the bright relief and streets bloom like phosphor
  const gs = 4,
    gw = Math.max(2, Math.round(cw / gs)),
    gh = Math.max(2, Math.round(ch / gs)),
    glc = document.createElement('canvas');
  glc.width = gw;
  glc.height = gh;
  const go = glc.getContext('2d');
  go.filter = `blur(${Math.max(1, (u * 0.01) / gs).toFixed(1)}px)`; // ignored where unsupported: the upscale still softens
  for (const t of [-gh, 0, gh]) go.drawImage(oc, 0, t, gw, gh);
  go.filter = 'none';
  // one vertical loop of a map texture (img is cw wide in texture px, or a scaled copy) from texture row y down
  const loop = (img, y) => {
    const k = img.width / cw,
      s = W / cw;
    let dy = 0;
    while (dy < H - 0.5) {
      const sh = Math.min(ch - y, (H - dy) / s);
      X.drawImage(img, 0, y * k, img.width, sh * k, 0, dy, W, sh * s);
      dy += sh * s;
      y = 0;
    }
  };
  const top0 = cy + u * 0.55; // start view: the lake on screen, the city about to enter from the top
  return {
    dur: 11,
    draw(lt) {
      FR(0, 0, W, H, '#000');
      once('c', true, () => sfx('chatter'));
      once('c' + Math.floor(lt / 2.6), lt > 1, () => chatS('chatter'));
      // video-composited pan: moves every frame, content travels down
      const y = (((top0 - SPEED * u * lt) % ch) + ch) % ch;
      loop(oc, y);
      X.save();
      X.globalCompositeOperation = 'lighter';
      X.globalAlpha = 0.26;
      loop(glc, y);
      X.restore();
      // the CRT flicker (as on the boot screen, stronger and quicker): every field the map dims by 0–6 %, about five
      // fields a second dip 15 %, and a faint brighter band rolls down the tube about every two seconds
      const fd = Math.floor(lt * 60),
        dim = hash(fd * 0.37 + 5) < 0.08 ? 0.15 : 0.06 * hash(fd);
      FR(0, 0, W, H, `rgba(0,0,0,${dim.toFixed(3)})`);
      const by = (((lt * 0.75) % 1.4) - 0.2) * H,
        bg = X.createLinearGradient(0, by, 0, by + H * 0.16);
      bg.addColorStop(0, 'rgba(255,70,50,0)');
      bg.addColorStop(0.5, 'rgba(255,70,50,.07)');
      bg.addColorStop(1, 'rgba(255,70,50,0)');
      FR(0, by, W, H * 0.16, bg);
      // the steady label, bottom right (x 65–91 %W, y 70–86 %H)
      const lh = Math.min(H * 0.16, W * 0.09),
        lw2 = Math.min(W * 0.26, lh * 2.9),
        lx = W * 0.905 - lw2,
        ly = H * 0.86 - lh,
        f1 = fit('TOKYO-3', z => FB(z, 900), lw2 * 0.86, lh * 0.5, 0.92),
        f2 = fit('TOPOGRAPHICAL MAP', z => FC(z, 700), lw2 * 0.88, lh * 0.24, 0.92);
      X.save();
      X.strokeStyle = '#c5f399';
      X.lineWidth = Math.max(1.5, lh * 0.03);
      X.beginPath();
      X.roundRect(lx, ly, lw2, lh, lh * 0.09);
      X.stroke();
      X.shadowColor = '#3dff6a';
      X.shadowBlur = lh * 0.12;
      T('TOKYO-3', lx + lw2 / 2, ly + lh * 0.36, FB(f1, 900), '#c8ffc8', 'center', 'middle', 0.92);
      X.shadowBlur = 0;
      FR(lx + lw2 * 0.05, ly + lh * 0.63, lw2 * 0.9, Math.max(1, lh * 0.022), '#9fffa8');
      T('TOPOGRAPHICAL MAP', lx + lw2 / 2, ly + lh * 0.8, FC(f2, 700), '#b8ffb0', 'center', 'middle', 0.92);
      X.restore();
    },
  };
});

// point along a polyline at fraction f (component c)
function lerpP(P, f, c) {
  const x = f * (P.length - 1),
    i = Math.min(P.length - 2, Math.floor(x)),
    t = x - i;
  return P[i][c] + (P[i + 1][c] - P[i][c]) * t;
}
