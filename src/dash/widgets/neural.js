import { X } from '../../core/canvas.js';
import { chance, clamp, lerp, pick, ri, rr } from '../../core/util.js';
import { A } from '../../core/era.js';
import { FC, T } from '../../core/type.js';
import { FR, L } from '../../core/draw.js';
import { def } from '../widget.js';

def('neural', { minW: 140, minH: 100, pref: 'any', w: 2, era: { tv: 0.2, eoe: 0.2, rb: 1.4 } }, p => {
  const N = clamp(Math.round((p.cw * p.ch) / 2600), 8, 30),
    ns = [];
  for (let i = 0; i < N; i++)
    ns.push({
      x: rr(0.05, 0.95),
      y: rr(0.08, 0.92),
      f: 0,
      l: chance(0.2) ? pick(['A10', 'SYN', 'N-' + ri(1, 99), 'CORE', 'PLUG', 'LCL']) : '',
    });
  const es = [];
  ns.forEach((a, i) => {
    const d = ns
      .map((b, j) => [j, Math.hypot((a.x - b.x) * p.cw, (a.y - b.y) * p.ch)])
      .filter(q => q[0] !== i)
      .sort((m, n) => m[1] - n[1]);
    const k = ri(1, 3);
    for (let q = 0; q < k; q++) {
      const j = d[q][0];
      if (!es.some(e => (e[0] === i && e[1] === j) || (e[0] === j && e[1] === i))) es.push([i, j]);
    }
  });
  const ps = [];
  const title = pick(['A10 NERVE CONNECTION', '神経接続', 'SYNAPSE MAP', 'NEURAL LINK', 'シナプス挿入']);
  return {
    title,
    draw(x, y, w, h, t, dt) {
      if (ps.length < N && chance(dt * 6)) {
        const e = pick(es),
          d = chance(0.5);
        ps.push({ a: d ? e[0] : e[1], b: d ? e[1] : e[0], k: 0, s: rr(0.6, 1.6) });
      }
      X.lineWidth = 1;
      X.strokeStyle = A('a', 0.25);
      X.beginPath();
      es.forEach(e => {
        const a = ns[e[0]],
          b = ns[e[1]];
        X.moveTo(x + a.x * w, y + a.y * h);
        X.lineTo(x + b.x * w, y + b.y * h);
      });
      X.stroke();
      for (let i = ps.length - 1; i >= 0; i--) {
        const q = ps[i];
        q.k += dt * q.s;
        const a = ns[q.a],
          b = ns[q.b];
        if (q.k >= 1) {
          b.f = 1;
          ps.splice(i, 1);
          if (chance(0.6)) {
            const nx = es.filter(e => (e[0] === q.b && e[1] !== q.a) || (e[1] === q.b && e[0] !== q.a));
            if (nx.length) {
              const e = pick(nx);
              ps.push({ a: q.b, b: e[0] === q.b ? e[1] : e[0], k: 0, s: q.s });
            }
          }
          continue;
        }
        const px = x + lerp(a.x, b.x, q.k) * w,
          py = y + lerp(a.y, b.y, q.k) * h,
          k0 = Math.max(0, q.k - 0.18);
        X.strokeStyle = A('b', 0.7);
        X.lineWidth = 2;
        L(x + lerp(a.x, b.x, k0) * w, y + lerp(a.y, b.y, k0) * h, px, py);
        FR(px - 2, py - 2, 4, 4, A('w'));
      }
      ns.forEach(n => {
        n.f = Math.max(0, n.f - dt * 1.5);
        const px = x + n.x * w,
          py = y + n.y * h,
          s = 2.5 + n.f * 3;
        FR(px - s, py - s, s * 2, s * 2, A(n.f > 0.1 ? 'w' : 'a', 0.55 + n.f * 0.45));
        if (n.l) T(n.l, px + 6, py - 5, FC(10, 600), A('a', 0.75), 'left', 'bottom');
      });
    },
  };
});
