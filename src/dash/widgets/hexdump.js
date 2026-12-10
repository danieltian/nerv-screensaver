import { clamp, pick, ri, rr } from '../../core/util.js';
import { A } from '../../core/era.js';
import { FV, MW, T } from '../../core/type.js';
import { FR } from '../../core/draw.js';
import { def } from '../widget.js';

def('hexdump', { minW: 150, minH: 80, pref: 'any', w: 1, era: { tv: 0.3, eoe: 0.3, rb: 1 } }, p => {
  const fs = clamp(p.ch / 11, 10, 13),
    f = FV(fs),
    cw = MW('0000 ', f),
    lh = fs * 1.45;
  const cols = Math.max(2, Math.floor((p.cw - cw * 1.4) / cw)),
    rows = Math.max(2, Math.floor(p.ch / lh)),
    v = Array.from({ length: cols * rows }, () => ri(0, 65535)),
    hl = new Float32Array(cols * rows),
    base = ri(0, 0xefff);
  const title = pick(['MEMORY DUMP', 'MAGI CORE DUMP', 'データ転送', 'PACKET STREAM', '暗号解析', 'DECRYPTION']);
  return {
    title,
    draw(x, y, w, h, t, dt) {
      const ch = Math.floor(dt * 60 * rr(1, 4));
      for (let i = 0; i < ch; i++) {
        const j = ri(0, v.length - 1);
        v[j] = ri(0, 65535);
        hl[j] = 1;
      }
      const sr = Math.floor((t * 2) % rows);
      for (let r = 0; r < rows; r++) {
        const ry = y + r * lh + lh * 0.8;
        if (r === sr) FR(x, ry - lh * 0.8, w, lh, A('a', 0.14));
        T((base + r * cols * 2).toString(16).toUpperCase().padStart(4, '0') + ':', x + 2, ry, f, A('a', 0.55));
        for (let c = 0; c < cols; c++) {
          const j = r * cols + c;
          hl[j] = Math.max(0, hl[j] - dt * 2);
          T(
            v[j].toString(16).toUpperCase().padStart(4, '0'),
            x + cw * 1.4 + c * cw,
            ry,
            f,
            hl[j] > 0.05 ? A('w', 0.5 + hl[j] * 0.5) : A('a', 0.85)
          );
        }
      }
    },
  };
});
