import { R } from '../core/util.js';
import { AU, makeIR } from './engine.js';
import { MZ, musLoad } from './music.js';
import { cueLoad } from './cues.js';
import { aBQ, aCH, aGN, aOS, aWS } from './synth.js';
import { ambTick, buildSmp } from './mech.js';

export function auInit(ctx) {
  if (AU.C) return true;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!ctx && !AC) return false;
  const C = (AU.C = ctx || new AC());
  MZ.src = {};
  MZ.g = {};
  AU.out = C.createDynamicsCompressor();
  AU.out.threshold.value = -10;
  AU.out.knee.value = 8;
  AU.out.ratio.value = 3;
  AU.out.attack.value = 0.006;
  AU.out.release.value = 0.25;
  AU.out.connect(C.destination);
  AU.master = aGN(ctx ? AU.vol : 0);
  AU.master.connect(AU.out);
  AU.mbus = aGN(AU.mus ? 1 : 0);
  AU.mbus.connect(AU.master);
  AU.sbus = aGN(AU.fx ? 0.9 : 0); // the effects (SOUND)
  AU.sbus.connect(AU.master);
  const sr = C.sampleRate,
    nb = C.createBuffer(1, sr * 2, sr),
    nd = nb.getChannelData(0),
    bb = C.createBuffer(1, sr * 2, sr),
    bd = bb.getChannelData(0);
  let br = 0,
    bpk = 0;
  for (let i = 0; i < nd.length; i++) {
    nd[i] = Math.random() * 2 - 1;
    br = br * 0.995 + nd[i] * 0.1;
    bd[i] = br;
    bpk = Math.max(bpk, Math.abs(br));
  }
  for (let i = 0; i < bd.length; i++) bd[i] /= bpk || 1;
  AU.nb = nb;
  AU.bn = bb;
  // spaces: the command hall (long, dark) and the bridge consoles (short, boxy)
  AU.hall = C.createConvolver();
  AU.hall.buffer = makeIR(
    C,
    3,
    [
      [19, 0.3, 0.2, 0.6],
      [31, 0.2, 0.32, 0.55],
      [47, 0.26, 0.18, 0.5],
      [66, 0.16, 0.24, 0.45],
      [88, 0.2, 0.14, 0.4],
    ],
    1.9,
    0.2,
    0.3
  );
  const hl = aBQ('lowpass', 4000, 0.7),
    hr = aGN(0.8);
  aCH(AU.hall, hl, hr, AU.sbus);
  AU.small = C.createConvolver();
  AU.small.buffer = makeIR(
    C,
    0.5,
    [
      [4, 0.4, 0.3, 0.5],
      [7, 0.25, 0.35, 0.5],
      [11, 0.2, 0.15, 0.4],
    ],
    9,
    0.1,
    0.2
  );
  AU.small.connect(AU.sbus);
  const send = (from, to, v) => {
    const g = aGN(v);
    from.connect(g);
    g.connect(to);
  };
  // bridge console speakers: small cones in a box, a little breakup
  const s1 = aBQ('highpass', 150, 0.7),
    s2 = aBQ('highpass', 150, 0.7),
    s3 = aBQ('peaking', 900, 1.2, 3),
    s4 = aBQ('peaking', 2800, 2, 5),
    s5 = aBQ('lowpass', 6000, 0.7),
    s6 = aWS(1.5);
  aCH(s1, s2, s3, s4, s5, s6, AU.sbus);
  send(s6, AU.small, 0.14);
  AU.spk = s1;
  // command-hall PA horn: clipped, band-limited, early echoes, long hall
  const p1 = aWS(3),
    p2 = aBQ('highpass', 300, 0.7),
    p3 = aBQ('peaking', 1500, 1, 6),
    p4 = aBQ('lowpass', 5000, 0.7),
    po = aGN(0.8);
  aCH(p1, p2, p3, p4, po, AU.sbus);
  [0.033, 0.121, 0.165].forEach(dl => {
    const d = C.createDelay(0.5),
      g = aGN(0.12);
    d.delayTime.value = dl;
    p4.connect(d);
    d.connect(g);
    g.connect(AU.sbus);
  });
  send(p4, AU.hall, 0.45);
  AU.pa = p1;
  // the cage / hangar: full range for machinery and impacts
  AU.room = aGN(1);
  AU.room.connect(AU.sbus);
  send(AU.room, AU.hall, 0.35);
  // desk: keyboards, switches, disks and counters on the consoles, close and dry with a little room
  AU.desk = aGN(1);
  const dk = aBQ('highpass', 90, 0.7);
  aCH(AU.desk, dk, AU.sbus);
  send(dk, AU.small, 0.22);
  // intercom / radio band
  const l1 = aBQ('highpass', 300, 0.7),
    l2 = aBQ('highpass', 300, 0.7),
    l3 = aBQ('lowpass', 3000, 0.7),
    l4 = aBQ('lowpass', 3000, 0.7),
    l5 = aBQ('peaking', 1800, 1, 4),
    l6 = aWS(1.3);
  aCH(l1, l2, l3, l4, l5, l6, AU.sbus);
  send(l6, AU.small, 0.2);
  AU.line = l1;
  // waveforms: narrow pulse (data), rotor siren, glottal pulse (roar)
  const wave = (re, im) => C.createPeriodicWave(new Float32Array(re), new Float32Array(im));
  {
    const re = [0],
      im = [0];
    for (let k = 1; k < 28; k++) {
      re.push((2 * Math.sin(k * Math.PI * 0.25)) / (k * Math.PI));
      im.push(0);
    }
    AU.pw.pulse = wave(re, im);
  }
  AU.pw.siren = wave([0, 0, 0, 0, 0, 0], [0, 1, 0.5, 0.3, 0.15, 0.08]);
  {
    const re = [0],
      im = [0];
    for (let k = 1; k < 40; k++) {
      re.push(0);
      im.push(1 / Math.pow(k, 1.2));
    }
    AU.pw.glot = wave(re, im);
  }
  buildSmp();
  // never start from digital silence: mains hum (50 Hz east Japan, beating pair) and a brown-noise room
  AU.bed = aGN(0);
  AU.bed.connect(AU.sbus);
  [
    [50, 0.004],
    [100.2, 0.003],
    [99.8, 0.003],
    [150, 0.0015],
  ].forEach(([f, g]) => {
    const o = aOS('sine', f),
      og = aGN(g);
    aCH(o, og, AU.bed);
    o.start();
  });
  {
    const b = C.createBufferSource();
    b.buffer = bb;
    b.loop = true;
    const bl = aBQ('lowpass', 300, 0.7),
      bg = aGN(0.02);
    aCH(b, bl, bg, AU.bed);
    b.start();
  }
  // equipment fans and a disk spindle
  {
    const f = C.createBufferSource();
    f.buffer = nb;
    f.loop = true;
    const fb = aBQ('bandpass', 190, 0.8),
      fg = aGN(0.012);
    aCH(f, fb, fg, AU.bed);
    f.start();
    [
      [120, 0.0015],
      [240, 0.0008],
      [90, 0.001],
    ].forEach(([fq, g]) => {
      const o = aOS('sine', fq),
        og = aGN(g);
      aCH(o, og, AU.bed);
      o.start();
    });
  }
  if (!ctx) {
    musLoad();
    cueLoad();
    setInterval(() => {
      if (R() < 0.12) ambTick();
    }, 1000);
  }
  return true;
}
