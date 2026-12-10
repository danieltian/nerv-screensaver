import { H, W, X } from '../core/canvas.js';
import { chance, flip, hash, mkOnce, pad, pick, rr } from '../core/util.js';
import { E } from '../core/era.js';
import { FB, FC, FM, FX, T, TS } from '../core/type.js';
import { FR, L, banner, seven, stripes } from '../core/draw.js';
import { sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// the internal-battery timer as the 1995 monitor draws it: gradient bezel, huge orange segments, 内部 box, mode band — always shot from a fixed low angle
// v3-S10: the full-charge variant can open on the switch-over: EXTERNAL with blank digits and the two boxes swapped,
// one frame of segment scramble, then 5:00:00 on INTERNAL and NORMAL → RACING. The hundredths run a jumpy fixed loop.
const HUN = ['87', '56', '10', '87', '32'];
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
      const s = Math.min(W / 1600, H / 900);
      X.save();
      X.translate((W - 1600 * s) / 2, (H - 900 * s) / 2);
      X.scale(s, s);
      // bezel: one gradient ring, green at the top right running to red at the bottom left
      const g = X.createLinearGradient(900, 40, 60, 860);
      g.addColorStop(0, '#3fae58');
      g.addColorStop(0.32, '#9ccf3c');
      g.addColorStop(0.58, '#e8b020');
      g.addColorStop(0.8, '#ff6a1a');
      g.addColorStop(1, '#d0181a');
      X.fillStyle = g;
      X.beginPath();
      X.rect(40, 40, 1520, 820);
      X.rect(1510, 110, -1385, 585);
      X.fill('evenodd');
      X.strokeStyle = '#ff7b00';
      X.lineWidth = 3;
      X.strokeRect(125, 110, 1385, 585);
      X.strokeStyle = '#6a3cff';
      X.lineWidth = 4;
      L(1560, 40, 1560, 860);
      X.fillStyle = '#7dffb0';
      dashes.forEach(i => {
        if (i < 30) {
          const x = 70 + i * 49;
          FR(x, 55, 10, 4, '#7dffb0');
          FR(x + 14, 55, 4, 4, '#7dffb0');
        } else {
          const y = 80 + (i - 30) * 26;
          FR(70, y, 4, 10, '#7dffb0');
          FR(1530, y, 4, 10, '#7dffb0');
        }
      });
      // mode band along the bottom of the bezel
      const mg = X.createLinearGradient(300, 0, 1520, 0);
      mg.addColorStop(0, '#c8b020');
      mg.addColorStop(1, '#3cc860');
      X.fillStyle = mg;
      X.fillRect(300, 712, 1220, 118);
      const ms = ['STOP', 'SLOW', 'NORMAL', 'RACING'],
        on = fin ? 'STOP' : ext ? 'NORMAL' : mode;
      ms.forEach((m, i) => {
        const x = 330 + i * 296,
          y = 728,
          w = 270,
          h = 86;
        FR(x, y, w, h, '#000');
        X.strokeStyle = '#ff7b00';
        X.lineWidth = 3;
        X.strokeRect(x + 3, y + 3, w - 6, h - 6);
        if (m === on && (!fin || flip(lt, 2))) FR(x + 10, y + h * 0.56, w - 20, h * 0.34, '#e8201a');
        T(m, x + w / 2, y + h * 0.36, FB(40, 900), '#ffb21e', 'center', 'middle', 0.86);
      });
      for (let i = 0; i < 24; i++) FR(320 + i * 50, 842, 14, 4, '#7dffb0');
      // left label box and caption
      X.strokeStyle = '#ff7b00';
      X.lineWidth = 3;
      X.strokeRect(150, 300, 270, 118);
      TS(des ? '本部自爆まで' : '活動限界まで', 165, 345, FM(38), '#ffb21e', 0.8, 'left', 'middle');
      TS(des ? '残り' : 'あと', 165, 395, FM(34), '#ffb21e', 0.8, 'left', 'middle');
      T(
        des ? 'SELF-DESTRUCT IN:' : 'ACTIVE TIME REMAINING:',
        440,
        400,
        FC(38, 700),
        '#ffb21e',
        'left',
        'alphabetic',
        0.9
      );
      // the counter itself: lit segments only, no ghost segments
      const col = hot && !fin ? (flip(lt, 2.5) ? '#ff3a1a' : '#ffb21e') : '#ffb21e',
        hun = fin || ct === 0 ? pad(Math.floor((rem * 100) % 100)) : HUN[Math.floor(lt * 30) % 5],
        af = Math.floor(lt * 24),
        gar = k => String(Math.floor(hash(af * 3.1 + k * 7.7) * 10));
      if (scr) seven(`${gar(1)}:${gar(2)}${gar(3)}:${gar(4)}${gar(5)}`, 165, 432, 252, col, 'rgba(0,0,0,0)');
      else if (!ext)
        seven(`${Math.floor(rem / 60)}:${pad(Math.floor(rem % 60))}:${hun}`, 165, 432, 252, col, 'rgba(0,0,0,0)');
      // 内部 / INTERNAL with hazard stripes, and the supply-system box; on EXTERNAL the two boxes swap places
      const int = !des,
        bj = ext ? '外部' : int ? '内部' : '自爆',
        be = ext ? 'EXTERNAL' : int ? 'INTERNAL' : 'SELF-DESTRUCT',
        yb = ext ? 244 : 128,
        ym = ext ? 128 : 312;
      X.strokeStyle = '#ff7b00';
      X.lineWidth = 4;
      X.strokeRect(960, yb, 535, 172);
      stripes(1360, yb + 6, 128, 160, '#e8201a', 22, 0);
      TS(bj, 985, yb + 77, FM(104), '#ffb21e', 2, 'left', 'middle');
      T(be, 985, yb + 152, FB(be.length > 9 ? 40 : 52, 900), '#ffb21e', 'left', 'middle', 0.86);
      X.strokeStyle = '#ff7b00';
      X.lineWidth = 3;
      X.strokeRect(960, ym, 535, 104);
      TS('主電源供給システム', 980, ym + 38, FM(40), '#ffb21e', 1, 'left', 'middle');
      T('MAIN ENERGY SUPPLY SYSTEM', 980, ym + 83, FB(28, 900), '#ffb21e', 'left', 'middle', 0.84);
      const msg = des ? 'MAGI: 自爆決議 可決' : 'UMBILICAL CABLE DISCONNECTED';
      if (!full && flip(lt, 1.5)) T(msg, 150, 160, FX(msg, 30, 700), '#ff3a1a', 'left', 'middle');
      X.restore();
      if (fin) {
        const t0 = start - stop + intro;
        if (des) banner(lt, '自爆決議 取消', 'SELF-DESTRUCT CANCELLED // MAGI OVERRIDE', 'g', t0);
        else if (flip(lt, 1.6)) banner(lt, '活動限界', 'ACTIVITY LIMIT REACHED // EVA HALTED', 'r', t0);
      }
    },
  };
});
