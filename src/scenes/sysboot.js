import { H, W, X } from '../core/canvas.js';
import { E } from '../core/era.js';
import { chance, flip, hash, mkOnce, pick, ri, rr } from '../core/util.js';
import { CJK, sz } from '../core/type.js';
import { FR } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* v1-S16–S21, v1-S46b, v3-S13–S20, v4-S20a: the Jet Alone boot log. In the footage the page is already printed and
   pans up smoothly on video (0.27–0.9 H/s); ours prints live instead (see below). Chunky bold mono, ~58 columns
   across the width, ~36 rows per height, so the glyphs are taller than the row pitch and the table rows touch. */
const P = (s, n) => String(s).padEnd(n);
const hx = () => ri(0, 65535).toString(16).toUpperCase().padStart(4, '0');
const CHECK = [
  ['CO-CPU', 'Check', '256seg'],
  ['I/O VECTORS', 'Check', ''],
  ['CONSOLE DRIVERS', 'Check', ''],
  ['ROOTING TABLES', 'Check', ''],
  ['STATUS ANALYZER', 'Check', 'SLAVE'],
  ['VIRUS PROTECTION', 'Chech', 'GREEN'], // the reference misspells the last row
];
// transcribed from v1-S46b (owner/parameters column); the first boot shows these, reboots vary the numbers
const CFG = [
  ['D020', 'sys', '5296', 'kozaic'],
  ['D22C', 'sys', '2416', 'ersdrv'],
  ['D2C4', '2081', '16384', 'smalldrv'],
  ['DBC3-DBF8', '', '21392', '<free>'],
  ['DE02-E000', '', '8160', '<free>'],
  null,
  ['0586', 'sys', '2144', 'shimem'],
  ['060D', 'sys', '3968', 'hemm386'],
  ['0706', 'sys', '3312', 'smalldrv'],
  ['07ED', 'sys', '13328', 'adam8b CON'],
  ['0C18', 'sys', '65424', '<config>'],
  ['0CD6', '<--', '15008', 'share /L:500'],
  ['2081', '<--', '13712', 'smalldrv'],
];
const cfgRow = ([a, p, s, o], vary) => {
  if (vary) s = String(Math.max(16, Math.round(+s * rr(0.6, 1.5))));
  return a.length > 4 ? `${P(a, 10)}  1  ${s.padStart(7)}   ${o}` : `${P(a, 5)}${P(p, 5)}  1  ${s.padStart(7)}   ${o}`;
};
function jaBoot(re, ver, vary) {
  const L = [
    'CPU MODE High',
    'MEMORY Check   640TB + 2048TB     OK',
    '',
    re ? 'JA Hi-SYS Re-BOOT!' : 'JA Hi-SYS BOOT!',
    '',
    `ジェット・アローン${re ? '再' : ''}起動用オペレーティングシステム, Ver.${ver}`,
    'Copyright(C) 2014,2015 日本重化学工業共同体, 通産省, 防衛庁',
    '',
  ];
  CHECK.forEach(r => L.push(P(r[0], 20) + P(r[1], 10) + P(r[2], 12) + 'OK'));
  L.push(
    '',
    '             -----  SYSTEM CONFIGURATION  ----',
    'addr PSP    blks    size    owner/parameters',
    '---- ----   ----  -------   ---------------------'
  );
  const umb = `                    --- UMB total:  ${vary ? ri(40, 64) : 53} TB ---`;
  CFG.forEach(r => L.push(r ? cfgRow(r, vary) : umb));
  L.push(
    `23DB-9FFF   1   508464   <free>`,
    '',
    '----- HEMS ver14.0 (frame: C000h) -----',
    'handle pages   size    name',
    `  free   ${vary ? ri(96, 127) : 116}   ${vary ? ri(1500, 2047) : 1856}T`,
    ' total   128   2048T',
    '',
    '日本語認識システムKOZAIC7 Ver.2.1 /R1 for JA_Hi-SYS',
    '(C)2014 Reset Co.,Ltd.',
    'KOZAIC7をシステムに組み込みました.',
    '',
    'JA-SYS拡張ドライバ Ver.1.00',
    '',
    ''
  );
  return L;
}
// our original MAGI variant of the same listing
function magiBoot(re) {
  const own = ['magi_kn', 'cdisk', 'smalldrv', 'shmem', 'evadrv', '<free>', '<config>', 'lcl_ctl', 'a10link'],
    ver = `${ri(2, 4)}.${ri(0, 9)}.${ri(1, 9)}${pick(['a', 'b', 'c'])}`;
  const L = [
    'CPU MODE High',
    `MEMORY Check   ${ri(2, 9) * 128}TB + 2048TB     OK`,
    '',
    re ? 'MAGI SYSTEM Re-BOOT!' : 'MAGI SYSTEM BOOT!',
    '',
    `MAGI SYSTEM ${re ? '再' : ''}起動用オペレーティングシステム, Ver.${ver}`,
    'Copyright(C) 2010,2015 特務機関ネルフ 技術開発部',
    '',
  ];
  CHECK.forEach((r, i) => L.push(P(r[0], 20) + P(i === 5 ? 'Check' : r[1], 10) + P(r[2], 12) + 'OK'));
  L.push(P('MAGI LINK', 20) + P('Check', 10) + P('3/3', 12) + 'OK');
  L.push(
    '',
    '             -----  SYSTEM CONFIGURATION  ----',
    'addr PSP    blks    size    owner/parameters',
    '---- ----   ----  -------   ---------------------'
  );
  for (let i = ri(9, 13); i > 0; i--) {
    const psp = P(pick(['sys', 'sys', '<--', hx()]), 6);
    L.push(`${hx()} ${psp}  1  ${String(ri(16, 65535)).padStart(7)}   ${pick(own)}`);
  }
  L.push(
    `                    --- UMB total:  ${ri(20, 90)} TB ---`,
    '',
    `----- HEMS ver${ri(10, 15)}.0 (frame: ${hx()}h) -----`,
    'handle pages   size    name',
    `  free   ${ri(100, 200)}   ${ri(1000, 9999)}T`,
    ` total   ${ri(100, 200)}   ${ri(1000, 9999)}T`,
    '',
    'MAGI-01 MELCHIOR ... READY',
    'MAGI-02 BALTHASAR ... READY',
    'MAGI-03 CASPER ... READY',
    '',
    'SYSTEM START.',
    '',
    ''
  );
  return L;
}

/* The owner asked for a terminal that is printing, not a printed page panning past, so the log is typed out live:
   each line appears in a quick burst of characters, Check rows hold before their OK, headers and reboots pause,
   and the page jumps up one line at each newline once the screen is full. An underscore cursor sits at the print
   position, solid while printing and blinking while the machine waits. The showing starts with the screen already
   full, part-way through the log. */
EV('sysboot', { tv: 1.6, eoe: 1.2, rb: 1 }, 'plan', () => {
  const red = chance(0.45),
    ja = chance(0.75),
    rb = E.id === 'rb',
    // green #84f096 (v1/v3) or the pinker red #d8403a (v1-S46b, v4-S20a); Rebuild tints to its palette
    c = red ? (rb ? '#ff3060' : '#d8403a') : rb ? '#b4ff60' : '#84f096',
    once = mkOnce(),
    L = [],
    boots = [];
  // a reboot loop long enough for the whole showing: the log runs out, the machine boots again
  for (let b = 0; L.length < 300; b++) {
    boots.push(L.length);
    // green follows v1/v3 (Re-BOOT, Ver.2.1.1b), red follows v1-S46b/v4 (BOOT, Ver.2.2.1c); later boots are reboots
    const ver = red ? (b ? `2.2.${ri(2, 9)}c` : '2.2.1c') : `2.1.${b + 1}b`;
    L.push(...(ja ? jaBoot(red ? b > 0 : true, ver, b > 0) : magiBoot(b > 0)));
  }
  // per-line y in rows: Japanese lines are taller and get more room
  const Y = [];
  let acc = 0;
  for (const s of L) {
    const tall = CJK.test(s) ? 0.35 : 0;
    acc += tall;
    Y.push(acc);
    acc += 1 + tall;
  }
  const runs = L.map(s => {
    const r = [];
    for (const ch of s) {
      const j = CJK.test(ch);
      if (r.length && r[r.length - 1][1] === j) r[r.length - 1][0] += ch;
      else r.push([ch, j]);
    }
    return r;
  });
  // the print schedule, in s from the start of the log: when each line starts, how fast it types, and the hold
  // before a Check row's OK ([chars before the hold, seconds])
  const ST = [],
    CPS = [],
    HOLD = [],
    bootAt = new Set(boots);
  let t = 0;
  L.forEach((s, i) => {
    const cps = rr(450, 900),
      ok = / OK$/.test(s) && /Chec[kh]/.test(s),
      hold = ok ? [s.length - 2, s.startsWith('MEMORY') ? rr(0.5, 0.9) : rr(0.12, 0.4)] : null;
    ST.push(t);
    CPS.push(cps);
    HOLD.push(hold);
    t += s.length / cps + (hold ? hold[1] : 0);
    // the pause before the next line
    t += !s
      ? rr(0.02, 0.06)
      : /BOOT!/.test(s)
        ? rr(0.5, 0.9)
        : /^Copyright|^\(C\)/.test(s)
          ? rr(0.25, 0.5)
          : /^-|^addr|^handle| -----/.test(s)
            ? rr(0.08, 0.2)
            : rr(0.03, 0.12);
    if (bootAt.has(i + 1)) t += rr(0.9, 1.5); // the machine resets before the next boot
  });
  const TOT = t, // the whole log; it starts over for long CYCLE settings
    N = L.length,
    lineT = n => Math.floor(n / N) * TOT + ST[n % N],
    Yn = n => Math.floor(n / N) * acc + Y[n % N],
    // characters of line n on screen at log time tau (-1: not started)
    shown = (n, tau) => {
      const i = n % N,
        h = HOLD[i];
      let k = (tau - lineT(n)) * CPS[i];
      if (k < 0) return -1;
      if (h && k > h[0]) k = Math.max(h[0], k - h[1] * CPS[i]);
      return Math.min(L[i].length, Math.floor(k));
    },
    // the last line started by log time tau
    lineAt = tau => {
      const lap = Math.floor(tau / TOT),
        r = tau - lap * TOT;
      let a = 0,
        b = N - 1;
      while (a < b) {
        const m = (a + b + 1) >> 1;
        if (ST[m] <= r) a = m;
        else b = m - 1;
      }
      return lap * N + a;
    },
    // start part-way through the first boot or the next, with the screen already full of earlier lines
    t0 = ST[ri(40, Math.max(41, Math.floor(N * 0.4)))];
  let seen = -1;
  return {
    dur: 11,
    draw(lt) {
      FR(0, 0, W, H, '#000');
      const row = H / 36,
        col = Math.min(W / 58, row * 1.1),
        fa = `700 ${sz(col / 0.6)}px "Courier New",Courier,monospace`,
        fj = `700 ${sz(col * 1.5)}px "MS Gothic","Osaka-Mono","Yu Gothic","Noto Sans JP",monospace`,
        tau = t0 + lt,
        k = lineAt(tau),
        sk = shown(k, tau),
        done = sk >= L[k % N].length,
        cl = done ? k + 1 : k, // the cursor's line: after a full line the newline has already gone out
        fit = H / row - 1.8, // rows from the top line's centre to the lowest centre that still fits
        x0 = W * 0.012;
      // the top line: the first one that leaves room for the cursor's line, so the page moves a whole line at a time
      let top = Math.max(0, cl - 80);
      while (Yn(cl) - Yn(top) > fit) top++;
      const off = Yn(top) * row;
      // a faint rolling band and a few-percent field shimmer: the subtle CRT flicker the owner asked for, kept well
      // under what would read as the flicker the references don't have
      const bandY = (((lt * 0.33) % 1.3) - 0.15) * H;
      FR(0, bandY, W, H * 0.09, red ? 'rgba(255,60,40,.05)' : 'rgba(120,255,150,.05)');
      X.globalAlpha = 0.97 + 0.03 * hash(Math.floor(lt * 60));
      X.fillStyle = X.strokeStyle = c;
      X.lineWidth = Math.max(0.6, col * 0.06); // thicken Courier towards the chunky bitmap face
      X.lineJoin = 'round';
      X.textAlign = 'left';
      X.textBaseline = 'middle';
      let cx = x0;
      for (let n = top; n <= k; n++) {
        const i = n % N,
          y = row * (1 + Yn(n)) - off;
        let x = x0,
          left = n === k ? sk : L[i].length;
        for (const [s0, j] of runs[i]) {
          if (left <= 0) break;
          const s = s0.slice(0, left);
          left -= s.length;
          X.font = j ? fj : fa;
          if (!j) X.strokeText(s, x, y);
          X.fillText(s, x, y);
          x += j ? X.measureText(s).width : s.length * col;
        }
        if (n === k && !done) cx = x;
      }
      // the cursor: solid while characters are coming, blinking (two-state, 2 Hz) while the machine waits
      const busy = !done && shown(k, tau - 0.05) < sk;
      if (busy || flip(tau, 4))
        FR(cx, row * (1 + Yn(cl)) - off + row * 0.3, col * 0.9, Math.max(2, row * 0.16), c);
      X.globalAlpha = 1;
      // sound: the drives working through the log, and the relays as each (re)boot starts printing
      once('c' + Math.floor(lt / 1.3), true, () => chatS('chatter'));
      if (seen >= 0) for (let n = seen + 1; n <= k; n++) if (bootAt.has(n % N)) once('b' + n, true, () => sfx('ok'));
      seen = k;
    },
  };
});
