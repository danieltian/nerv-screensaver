import { H, W, X } from '../core/canvas.js';
import { mkOnce, pick, quant, strobe } from '../core/util.js';
import { A, CEL } from '../core/era.js';
import { FB, FC, FM, MW, T, TS, fit } from '../core/type.js';
import { FR } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';
import { errorStrobe } from './danger.js';

// ?v=<variant> pins a variant for test captures
const pinV = vs => {
  const q = new URLSearchParams(location.search).get('v');
  return vs.includes(q) ? q : pick(vs);
};
const AF = t => Math.floor(t * 24);

/* 極秘 / TOP SECRET stamp (v3-S04): one thin rounded box, spaced Mincho kanji over a rule, serif caps beneath */
function stamp(cx, cy, bw, bh, c) {
  const lw = Math.max(1.5, bh * 0.025),
    x = cx - bw / 2,
    y = cy - bh / 2;
  X.strokeStyle = c;
  X.lineWidth = lw;
  X.beginPath();
  X.roundRect ? X.roundRect(x, y, bw, bh, bh * 0.06) : X.rect(x, y, bw, bh);
  X.moveTo(x, y + bh * 0.7);
  X.lineTo(x + bw, y + bh * 0.7);
  X.stroke();
  const kf = Math.min(bh * 0.46, bw * 0.3);
  TS('極　秘', cx, y + bh * 0.37, FM(kf, 900), c, kf * 0.02, 'center', 'middle');
  const sf = Math.min(bh * 0.17, bw * 0.09);
  T('TOP SECRET', cx, y + bh * 0.855, FM(sf, 900), c, 'center', 'middle');
}
// the stamp blinks 2 af on, 1 af black (8 Hz) for as long as it is up
function stampShot(t) {
  if (AF(t) % 3 === 2) return;
  const c = CEL() ? '#bb000d' : A('r');
  // portrait: the same box, sized from the width instead of the height
  if (W < H) stamp(W * 0.46, H * 0.44, W * 0.78, W * 0.46, c);
  else stamp(W * 0.42, H * 0.4, Math.min(W * 0.34, H * 0.62), Math.min(H * 0.27, W * 0.2), c);
}

/* "601" in a rounded-square segment face (v1-S64a): one stroke weight, rounded corners */
function code601(cx, cy, h, c) {
  const w = h * 0.71,
    g = h * 0.27,
    r = w * 0.22,
    x0 = cx - (w * 3 + g * 2) / 2,
    y = cy - h / 2;
  X.strokeStyle = c;
  X.lineWidth = h * 0.15;
  X.lineJoin = 'round';
  X.lineCap = 'butt';
  X.beginPath();
  let x = x0;
  X.moveTo(x + w, y);
  X.arcTo(x, y, x, y + h, r);
  X.arcTo(x, y + h, x + w, y + h, r);
  X.arcTo(x + w, y + h, x + w, y + h / 2, r);
  X.arcTo(x + w, y + h / 2, x, y + h / 2, r);
  X.lineTo(x, y + h / 2);
  x += w + g;
  X.moveTo(x + w / 2, y);
  X.arcTo(x + w, y, x + w, y + h, r);
  X.arcTo(x + w, y + h, x, y + h, r);
  X.arcTo(x, y + h, x, y, r);
  X.arcTo(x, y, x + w, y, r);
  X.closePath();
  x += w + g;
  X.moveTo(x + w / 2, y);
  X.lineTo(x + w / 2, y + h);
  X.stroke();
}

/* a classified-report cover in the manner of v1-S09 / v3-S01, with an invented seal (polar globe grid in a laurel
   wreath), not any real organisation's emblem; the body text is our own wording */
const COVER = [
  'Viewing this document requires Level Five Security Clearance and the written permission of the ' +
    'Supreme Advisory Council.',
  'Any person found in contact with this document without such clearance may be held indefinitely under ' +
    "the Council's security statutes, whether or not its contents have been read.",
];
function wrap(s, f, mw) {
  const out = [];
  let line = '';
  for (const wd of s.split(' ')) {
    const t = line ? line + ' ' + wd : wd;
    if (line && MW(t, f) > mw) {
      out.push(line);
      line = wd;
    } else line = t;
  }
  if (line) out.push(line);
  return out;
}
function seal(cx, cy, r, c) {
  X.save();
  X.strokeStyle = c;
  X.fillStyle = c;
  X.lineWidth = Math.max(1, r * 0.04);
  X.beginPath();
  X.arc(cx, cy, r, 0, Math.PI * 2);
  for (const k of [0.27, 0.53, 0.78]) {
    X.moveTo(cx + r * k, cy);
    X.arc(cx, cy, r * k, 0, Math.PI * 2);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    X.moveTo(cx, cy);
    X.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  X.stroke();
  // two laurel branches rising from below the globe, leaves in pairs along each stem
  const rl = r * 1.32;
  for (const sd of [-1, 1]) {
    X.beginPath();
    for (let i = 0; i <= 24; i++) {
      const a = Math.PI / 2 + sd * (0.18 + (i / 24) * 2.55),
        px = cx + Math.cos(a) * rl,
        py = cy + Math.sin(a) * rl;
      i ? X.lineTo(px, py) : X.moveTo(px, py);
    }
    X.stroke();
    for (let i = 0; i < 9; i++) {
      const a = Math.PI / 2 + sd * (0.35 + i * 0.27),
        px = cx + Math.cos(a) * rl,
        py = cy + Math.sin(a) * rl,
        tg = a + (sd * Math.PI) / 2,
        sz = r * (0.17 - i * 0.008);
      for (const io of [-1, 1]) {
        X.beginPath();
        X.ellipse(
          px + Math.cos(a) * io * sz * 0.75,
          py + Math.sin(a) * io * sz * 0.75,
          sz,
          sz * 0.38,
          tg + io * sd * 0.55,
          0,
          Math.PI * 2
        );
        X.fill();
      }
    }
  }
  X.restore();
}
function cover() {
  FR(0, 0, W, H, '#322ace');
  const wc = '#ffffff',
    ol = '#14104a',
    port = W < H,
    hd = (s, y, sz) => {
      // portrait: the type is sized from the width, so a heading may need to come down to fit it
      if (port)
        sz = Math.min(
          sz,
          fit(s, z => FB(z, 900), W * 0.9, sz)
        );
      const f = FB(sz, 900);
      X.font = f;
      X.textAlign = 'center';
      X.textBaseline = 'middle';
      X.lineJoin = 'round';
      X.lineWidth = Math.max(1, sz * 0.08);
      X.strokeStyle = ol;
      X.strokeText(s, W / 2, y);
      X.fillStyle = wc;
      X.fillText(s, W / 2, y);
    };
  // portrait: the page is the screen's width, a larger seal fills the extra height
  const u = port ? W : Math.min(H, W * 0.62);
  hd('TOP SECRET', H * 0.12, u * 0.13);
  hd('EYES ONLY', H * 0.21, u * 0.05);
  seal(W / 2, H * 0.435, u * (port ? Math.min(0.2, (H / W) * 0.08) : 0.13), wc);
  hd('Report of the Supreme Advisory Council', H * 0.665, u * 0.042);
  const bf = `700 ${Math.max(4, u * (port ? 0.03 : 0.026))}px Arial,"Helvetica Neue",sans-serif`,
    mw = Math.min(W * 0.84, u * 1.45);
  let y = H * 0.735;
  for (const p of COVER) {
    for (const ln of wrap(p, bf, mw)) {
      T(ln, W / 2 - mw / 2, y, bf, wc, 'left', 'middle');
      y += u * (port ? 0.038 : 0.032);
    }
    y += u * 0.018;
  }
}

EV('word', { tv: 2, eoe: 2, rb: 1 }, 'tension', () => {
  const v = pinV(['password', 'delete', 'topsecret', 'count', 'vanished', 'cover']),
    once = mkOnce();
  return {
    dur: v === 'vanished' ? 7 : 6.5,
    snd: v, // picks this variant's own sound cue (src/audio/cues.js)
    draw(lt) {
      FR(0, 0, W, H, '#000');
      if (v === 'password') {
        // v4-S27b → S27c: the PASSWORD prompt sits still with a cursor flickering on ones, then the ERROR strobe
        // (red ⇄ black, slowed to 3 Hz, closing on one inverse frame; see errorStrobe). Played twice.
        const ph = lt < 2 ? [0, 0] : lt < 3.55 ? [1, 2] : lt < 5 ? [0, 3.55] : [1, 5],
          t = lt - ph[1];
        if (ph[0]) {
          once('e' + ph[1], true, () => sfx('ng'));
          errorStrobe(AF(t));
          return;
        }
        // someone keys the password in; nothing is echoed
        const kt = Math.floor((t - 0.35) * 7);
        if (t > 0.35 && t < 1.6 && kt % 3 !== 2) once('k' + ph[1] + '.' + kt, true, () => sfx('type'));
        // portrait: sized from the width, twice the share of it, so the prompt keeps its landscape proportions
        const port = W < H,
          ch = port ? Math.min(H * 0.055, W * 0.08) : H * 0.055,
          f = `500 ${Math.max(4, ch / 0.72)}px Arial,"Helvetica Neue",Helvetica,sans-serif`,
          tw = MW('PASSWORD', f),
          sx = Math.min(1.25, (W * (port ? 0.62 : 0.31)) / (tw || 1)),
          x = W / 2 - (tw * sx + ch * 0.75) / 2,
          c = CEL() ? '#c67044' : A('a');
        T('PASSWORD', x, H / 2, f, c, 'left', 'middle', sx);
        if (AF(lt) % 2) FR(x + tw * sx + ch * 0.18, H / 2 - ch * 0.55, ch * 0.5, ch * 1.1, c);
        return;
      }
      if (v === 'delete') {
        // v4-S20b / v1-S46c: DELETE only ever shows as a short strobe over black. Bursts come faster and faster,
        // alternating the 12 Hz six-flash burst (1 af on, 1 af off) with three single-field flashes at 20 Hz.
        const B = [0.12, 1.3, 2.2, 3.0, 3.6, 4.25, 4.75, 5.3, 5.7, 6.0];
        let on = false;
        B.forEach((b, i) => {
          if (lt < b) return;
          once('b' + i, true, () => sfx(i ? 'relay' : 'stamp'));
          const t = lt - b;
          if (i % 2 === 0) on = on || (t < 0.5 && AF(t) % 2 === 0);
          else on = on || strobe(t, 60, [1, 2, 1, 2, 1], false);
        });
        if (!on) return;
        const c = CEL() ? '#bb0015' : A('r'),
          bw = W * (W < H ? 0.86 : 0.55),
          bh = Math.min(H * 0.18, bw * 0.3);
        X.strokeStyle = c;
        X.lineWidth = Math.max(1.5, bh * 0.045);
        X.strokeRect(W / 2 - bw / 2, H / 2 - bh / 2, bw, bh);
        const ff = z => FB(z, 900);
        const fs = (bh * 0.56) / 0.72;
        const sx = Math.min(1.3, (bw * 0.84) / (MW('DELETE', ff(fs)) || 1));
        T('DELETE', W / 2, H / 2 + bh * 0.03, ff(fs), c, 'center', 'middle', sx);
        return;
      }
      if (v === 'topsecret') {
        once('s', true, () => sfx('stamp'));
        stampShot(lt);
        return;
      }
      if (v === 'cover') {
        // the blue cover is a still, held, then a hard cut to the blinking 極秘 stamp
        once('c', true, () => sfx('stat'));
        if (lt < 3) {
          cover();
          return;
        }
        once('s', true, () => sfx('stamp'));
        stampShot(lt - 3);
        return;
      }
      if (v === 'count') {
        // v1-S64a: "601" strobes six single fields at ~21 Hz, then holds steady; repeated after a black beat
        const P = 2.1,
          n = Math.floor(lt / P),
          t = lt - n * P;
        once('c' + n, true, () => sfx('relay'));
        if (t > 1.75 || !strobe(t, 60, [1, 2, 1, 1, 1, 2, 1, 2, 1, 2, 1, 1])) return;
        code601(W / 2, H * 0.49, Math.min(H * 0.3, W * (W < H ? 0.27 : 0.15)), CEL() ? '#a4ff8f' : A('g'));
        return;
      }
      // v1-S33b: two columns of VANISHED, nothing else. The whole frame strobes text ⇄ black every anime frame
      // while the rigid block rises at 21 % H/s from the bottom edge (1¼ rows visible at the start).
      // Portrait: the letters are sized from the column width, so they keep their landscape proportions, and the
      // rows close up to match; the blip still sounds once per landscape-sized row.
      const port = W < H,
        ch = port ? Math.min(H * 0.13, W * 0.09) : H * 0.13,
        pitch = port ? ch * 1.37 : H * 0.178,
        rise = quant(lt, 24) * H * 0.21,
        top = port ? H - pitch * 1.25 - rise : H * 0.7775 - rise,
        row = port ? Math.floor((H * 0.2225 + rise) / (H * 0.178)) : Math.floor((H - top) / pitch);
      once('r' + row, true, () => chatS('blip', 480));
      if (AF(lt) % 2) return;
      const f = FC(ch / 0.72, 700),
        sx = Math.min(1.1, (W * 0.405) / (MW('VANISHED', f) || 1)),
        c = CEL() ? '#c0000c' : A('r');
      for (let i = 0; top + i * pitch < H; i++) {
        const y = top + i * pitch;
        if (y + ch < 0) continue;
        T('VANISHED', W * 0.08, y, f, c, 'left', 'top', sx);
        T('VANISHED', W * 0.52, y, f, c, 'left', 'top', sx);
      }
    },
  };
});
