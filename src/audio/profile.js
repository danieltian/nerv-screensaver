// Written by tools/sfx/profile.mjs from the effects cut from the sound-design videos (120 cues); don't edit.
// Per category: eq, the energy in each octave band (Hz in BANDS) in dB against the library's median; rate, the
// transients a second; crest, the peak-to-RMS ratio in dB; n, the cues measured. src/audio/machinery.js follows it.
export const BANDS = [63, 125, 250, 500, 1000, 2000, 4000, 8000];
export const PROFILE = {
  alarm: {
    n: 10,
    eq: [-0.2, 0.2, -0.3, 0.2, 1, 3.1, 4.4, 3],
    rate: 9.2,
    crest: 13.8,
  },
  collapse: {
    n: 6,
    eq: [2.8, -0.4, 0, 4.2, 2, -1.3, -2.2, 0],
    rate: 7.9,
    crest: 14.4,
  },
  data: {
    n: 29,
    eq: [-1.5, -0.1, 0, -0.3, 0.5, -0.2, -0.2, 0],
    rate: 9.7,
    crest: 14,
  },
  error: {
    n: 16,
    eq: [-0.1, 0, -2.4, -0.3, 0.8, 1.3, 2.2, 2.5],
    rate: 9.7,
    crest: 12.9,
  },
  glitch: {
    n: 3,
    eq: [-6.1, -6.1, -0.7, -2, 0.7, 0.1, 7.5, 8.9],
    rate: 2.9,
    crest: 14.7,
  },
  power: {
    n: 11,
    eq: [-1.7, -2.8, 0.1, 1.5, 0.3, 1.4, -0.2, -1.6],
    rate: 9.5,
    crest: 14.5,
  },
  signal: {
    n: 30,
    eq: [5.3, 2.2, 0.8, -0.5, -0.9, -1.3, 0, -1.9],
    rate: 10.6,
    crest: 12.8,
  },
  stamp: {
    n: 15,
    eq: [0.6, 0, 3.2, 2.2, -1, -4.9, -5.2, -7.4],
    rate: 6.9,
    crest: 12,
  },
};
