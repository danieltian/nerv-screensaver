import { toast } from '../ui/toast.js';

/* ---------- eras + colour ---------- */
export const ERAS = {
  tv: {
    id: 'tv',
    name: 'TV SERIES',
    yr: 2015,
    a: '#ff7b00',
    b: '#ffc21a',
    g: '#4dffb0',
    r: '#ff1e0f',
    w: '#fff4e4',
    c: '#3d8bff',
    m: '#ff3d9a',
    p: '#9b5cff',
    bg: '#000000',
    pan: '#090502',
  },
  eoe: {
    id: 'eoe',
    name: 'THE END OF EVANGELION',
    yr: 2016,
    a: '#ff3a1a',
    b: '#ff9a1a',
    g: '#3dffa0',
    r: '#ff0f28',
    w: '#fff1ea',
    c: '#5aa0ff',
    m: '#ff2d6e',
    p: '#b03cff',
    bg: '#030000',
    pan: '#0b0202',
  },
  rb: {
    id: 'rb',
    name: 'REBUILD',
    yr: 0,
    a: '#ff6a1a',
    b: '#36f0ff',
    g: '#a4ff40',
    r: '#ff2058',
    w: '#f2f6ff',
    c: '#a070ff',
    m: '#ff40c8',
    p: '#7a5cff',
    bg: '#000105',
    pan: '#02040a',
  },
};
export let E = ERAS.tv;
const RGB = {};
const hex2rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const A = (k, a = 1) => {
  const c = RGB[k] || RGB.a;
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
};
export const CC = k => (k.length > 1 ? k : A(k));
export const CEL = () => E.id !== 'rb';
export function setEra(e, announce) {
  E = e;
  for (const k of 'abgrwcmp') RGB[k] = hex2rgb(e[k]);
  document.documentElement.style.setProperty('--c', e.a);
  if (announce) toast('ERA // ' + e.name);
}
