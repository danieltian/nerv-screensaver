import { H, W, X } from '../core/canvas.js';
import { chance, clamp, flip, hash, mkOnce, pad, pick, rr } from '../core/util.js';
import { E } from '../core/era.js';
import { FB, FC, FM, FX, MW, T, TS } from '../core/type.js';
import { FR, L, banner, seven, stripes } from '../core/draw.js';
import { sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// the internal-battery timer as the 1995 monitor draws it: gradient bezel, huge orange segments, 内部 box, mode band — always shot from a fixed low angle
// v3-S10: the full-charge variant can open on the switch-over: EXTERNAL with blank digits and the two boxes swapped,
// one frame of segment scramble, then 5:00:00 on INTERNAL and NORMAL → RACING. The hundredths run a jumpy fixed loop.
const HUN = ['87', '56', '10', '87', '32'];
// The monitor in its design space. Landscape: the 1995 screen, 1600×900. Portrait (a phone held upright): the same
// monitor 900 wide and as tall as the window allows (1180–1600), its parts stacked top to bottom: the two boxes, the
// caption, the counter as wide as the screen allows, then the mode keys in two rows; on taller screens k and m grow
// the boxes and the keys and the spare height opens the gaps.
function lay() {
  if (W >= H)
    return {
      w: 1600,
      h: 900,
      k: 1,
      kl: 1,
      grad: [900, 40, 60, 860],
      outer: [40, 40, 1520, 820],
      hole: [125, 110, 1385, 585],
      dt: [70, 49, 55], // top dashes: x, step, y
      ds: [80, 26, 70, 1530], // side dashes: y, step, left x, right x
      band: [300, 712, 1220, 118],
      mode: [330, 296, 728, 0, 270, 86, 4], // keys: x, x step, y, y step, w, h, per row
      mf: 40,
      db: [320, 50, 842], // dashes under the band: x, step, y
      lab: [150, 300, 270, 118],
      cap: [440, 400, 0], // caption x, baseline, width it must fit in (0: any)
      ctr: [165, 432, 252],
      box: [960, 128, 535],
      msg: [150, 160, 30],
    };
  const ph = clamp((900 * H) / W, 1180, 1600),
    g = (ph - 1180) / 420,
    k = 1 + 0.4 * g,
    kl = 1 + 0.2 * g,
    m = 1 + 0.3 * g,
    mh = 86 * m,
    bh = 46 + 2 * mh,
    // spare height: a fifth above the boxes, the rest split either side of the caption and counter
    sp = ph - 458 - 2 * mh - 288 * k - 118 * kl,
    yb = 150 + sp * 0.2,
    yl = yb + 288 * k + sp * 0.4,
    yc = yl + 118 * kl + 14,
    hb = yc + 177 + sp * 0.4,
    by = hb + 17;
  return {
    w: 900,
    h: ph,
    k,
    kl,
    grad: [840, 24, 40, ph - 24],
    outer: [24, 24, 852, ph - 48],
    hole: [74, 80, 768, hb - 80],
    dt: [50, 26, 38],
    ds: [50, (ph - 110) / 29, 42, 856],
    band: [130, by, 722, bh],
    mode: [160, 344, by + 16, mh + 14, 318, mh, 2],
    mf: 40 * m,
    db: [140, 29, by + bh + 12],
    lab: [100, yl, 270 * kl, 118 * kl],
    cap: [120 + 270 * kl, yl + 100 * kl, 696 - 270 * kl],
    ctr: [100, yc, 177],
    box: [100, yb, 716],
    msg: [100, 124 + sp * 0.1, 30 * k],
  };
}
EV('battery', { tv: 3, eoe: 2, rb: 1 }, 'tension', () => {
  const des = chance(E.id === 'eoe' ? 0.45 : 0.2),
    full = !des && chance(0.45),
    intro = full && chance(0.65) ? rr(0.5, 0.7) : 0, // seconds on EXTERNAL before the cable lets go
    start = intro ? 300 : full ? rr(250, 299.9) : des ? rr(10, 13) : rr(8, 10),
    stop = des ? rr(0.6, 3) : 0,
    mode = full ? pick(['NORMAL', 'RACING']) : 'RACING',
    once = mkOnce();
  const dashes = Array.from({ length: 60 }, (_, i) => i);
  return {
    dur: full ? 11 + intro : start - stop + 4.5,
    cam: chance(0.8) ? pick(['low', 'low', 'ev', 'mon', 'tilt']) : null,
    draw(lt) {
      const ext = lt < intro,
        scr = ext && lt >= intro - 1 / 24, // one anime frame of segment garbage
        // after the switch-over 5:00:00 holds for two anime frames before it starts to run
        ct = Math.max(0, lt - intro - (intro ? 1 / 12 : 0)),
        rem = Math.max(stop, start - ct),
        fin = !full && start - ct <= stop,
        hot = !full && (des || rem < 5);
      if (intro) once('sw', !ext, () => (sfx('stamp'), sfx('relay')));
      if (!fin && !ext) once('t' + Math.floor(rem), true, () => sfx('tick', hot));
      if (fin)
        once('f', true, () => {
          if (des) sfx('ok');
          else {
            sfx('down');
            sfx('alarm3');
          }
        });
      FR(0, 0, W, H, '#000');
      const P = lay(),
        { k, kl } = P,
        s = Math.min(W / P.w, H / P.h);
      X.save();
      X.translate((W - P.w * s) / 2, (H - P.h * s) / 2);
      X.scale(s, s);
      // bezel: one gradient ring, green at the top right running to red at the bottom left
      const g = X.createLinearGradient(...P.grad);
      g.addColorStop(0, '#3fae58');
      g.addColorStop(0.32, '#9ccf3c');
      g.addColorStop(0.58, '#e8b020');
      g.addColorStop(0.8, '#ff6a1a');
      g.addColorStop(1, '#d0181a');
      X.fillStyle = g;
      X.beginPath();
      const [ox, oy, ow, oh] = P.outer,
        [hx, hy, hw, hh] = P.hole;
      X.rect(ox, oy, ow, oh);
      X.rect(hx + hw, hy, -hw, hh);
      X.fill('evenodd');
      X.strokeStyle = '#ff7b00';
      X.lineWidth = 3;
      X.strokeRect(hx, hy, hw, hh);
      X.strokeStyle = '#6a3cff';
      X.lineWidth = 4;
      L(ox + ow, oy, ox + ow, oy + oh);
      X.fillStyle = '#7dffb0';
      const [tx, tdx, ty] = P.dt,
        [sy, sdy, sxl, sxr] = P.ds;
      dashes.forEach(i => {
        if (i < 30) {
          const x = tx + i * tdx;
          FR(x, ty, 10, 4, '#7dffb0');
          FR(x + 14, ty, 4, 4, '#7dffb0');
        } else {
          const y = sy + (i - 30) * sdy;
          FR(sxl, y, 4, 10, '#7dffb0');
          FR(sxr, y, 4, 10, '#7dffb0');
        }
      });
      // mode band along the bottom of the bezel (two rows of keys in portrait)
      const [bx, by, bw, bh] = P.band,
        mg = X.createLinearGradient(bx, 0, bx + bw, 0);
      mg.addColorStop(0, '#c8b020');
      mg.addColorStop(1, '#3cc860');
      X.fillStyle = mg;
      X.fillRect(bx, by, bw, bh);
      const ms = ['STOP', 'SLOW', 'NORMAL', 'RACING'],
        on = fin ? 'STOP' : ext ? 'NORMAL' : mode,
        [mx, mdx, my, mdy, w, h, nc] = P.mode;
      ms.forEach((m, i) => {
        const x = mx + (i % nc) * mdx,
          y = my + Math.floor(i / nc) * mdy;
        FR(x, y, w, h, '#000');
        X.strokeStyle = '#ff7b00';
        X.lineWidth = 3;
        X.strokeRect(x + 3, y + 3, w - 6, h - 6);
        if (m === on && (!fin || flip(lt, 2))) FR(x + 10, y + h * 0.56, w - 20, h * 0.34, '#e8201a');
        T(m, x + w / 2, y + h * 0.36, FB(P.mf, 900), '#ffb21e', 'center', 'middle', 0.86);
      });
      const [dx, ddx, dy] = P.db;
      for (let i = 0; i < 24; i++) FR(dx + i * ddx, dy, 14, 4, '#7dffb0');
      // left label box and caption
      const [lx, ly, lw, lh] = P.lab,
        cap = des ? 'SELF-DESTRUCT IN:' : 'ACTIVE TIME REMAINING:',
        [cx, cy, cw] = P.cap,
        cf = FC(38, 700);
      X.strokeStyle = '#ff7b00';
      X.lineWidth = 3;
      X.strokeRect(lx, ly, lw, lh);
      TS(
        des ? '本部自爆まで' : '活動限界まで',
        lx + 15 * kl,
        ly + 45 * kl,
        FM(38 * kl),
        '#ffb21e',
        0.8,
        'left',
        'middle'
      );
      TS(des ? '残り' : 'あと', lx + 15 * kl, ly + 95 * kl, FM(34 * kl), '#ffb21e', 0.8, 'left', 'middle');
      T(cap, cx, cy, cf, '#ffb21e', 'left', 'alphabetic', cw ? Math.min(0.9, cw / MW(cap, cf)) : 0.9);
      // the counter itself: lit segments only, no ghost segments
      const col = hot && !fin ? (flip(lt, 2.5) ? '#ff3a1a' : '#ffb21e') : '#ffb21e',
        hun = fin || ct === 0 ? pad(Math.floor((rem * 100) % 100)) : HUN[Math.floor(lt * 30) % 5],
        af = Math.floor(lt * 24),
        gar = j => String(Math.floor(hash(af * 3.1 + j * 7.7) * 10)),
        [nx, ny, nh] = P.ctr;
      if (scr) seven(`${gar(1)}:${gar(2)}${gar(3)}:${gar(4)}${gar(5)}`, nx, ny, nh, col, 'rgba(0,0,0,0)');
      else if (!ext)
        seven(`${Math.floor(rem / 60)}:${pad(Math.floor(rem % 60))}:${hun}`, nx, ny, nh, col, 'rgba(0,0,0,0)');
      // 内部 / INTERNAL with hazard stripes, and the supply-system box; on EXTERNAL the two boxes swap places
      const int = !des,
        bj = ext ? '外部' : int ? '内部' : '自爆',
        be = ext ? 'EXTERNAL' : int ? 'INTERNAL' : 'SELF-DESTRUCT',
        [kx, ky, kw] = P.box,
        yb = ext ? ky + 116 * k : ky,
        ym = ext ? ky : ky + 184 * k;
      X.strokeStyle = '#ff7b00';
      X.lineWidth = 4;
      X.strokeRect(kx, yb, kw, 172 * k);
      stripes(kx + kw - 135 * k, yb + 6 * k, 128 * k, 160 * k, '#e8201a', 22 * k, 0);
      TS(bj, kx + 25 * k, yb + 77 * k, FM(104 * k), '#ffb21e', 2 * k, 'left', 'middle');
      T(be, kx + 25 * k, yb + 152 * k, FB((be.length > 9 ? 40 : 52) * k, 900), '#ffb21e', 'left', 'middle', 0.86);
      X.strokeStyle = '#ff7b00';
      X.lineWidth = 3;
      X.strokeRect(kx, ym, kw, 104 * k);
      TS('主電源供給システム', kx + 20 * k, ym + 38 * k, FM(40 * k), '#ffb21e', 1, 'left', 'middle');
      T('MAIN ENERGY SUPPLY SYSTEM', kx + 20 * k, ym + 83 * k, FB(28 * k, 900), '#ffb21e', 'left', 'middle', 0.84);
      const msg = des ? 'MAGI: 自爆決議 可決' : 'UMBILICAL CABLE DISCONNECTED';
      if (!full && flip(lt, 1.5)) T(msg, P.msg[0], P.msg[1], FX(msg, P.msg[2], 700), '#ff3a1a', 'left', 'middle');
      X.restore();
      if (fin) {
        const t0 = start - stop + intro;
        if (des) banner(lt, '自爆決議 取消', 'SELF-DESTRUCT CANCELLED // MAGI OVERRIDE', 'g', t0);
        else if (flip(lt, 1.6)) banner(lt, '活動限界', 'ACTIVITY LIMIT REACHED // EVA HALTED', 'r', t0);
      }
    },
  };
});
