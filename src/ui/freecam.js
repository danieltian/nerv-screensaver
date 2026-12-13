import { GL } from '../render/crt.js';
import { W, H, setSharp } from '../core/canvas.js';
import { $ } from './dom.js';
import { toast } from './toast.js';
import { booted, wake } from './controls.js';

/* The free cam (owner, 2026-12-11), flown like a first-person camera (owner, 2026-12-12: "The camera should be like a
   FPS camera. WASD to move around, R and F to raise and lower, Q and E to tilt. Scroll wheel changes FOV. The goal is
   to be able to move the camera close to an element in the scene, then set a wide FOV to reproduce the dynamic look
   of the original screenshots."). The camera stands anywhere in front of the screen and looks wherever it is turned
   (render/camera.js freeH):
   - W and S fly it forward and back along its line of sight, A and D sideways, R and F straight up and down; the
     speed follows its distance from the screen, so it closes on an element smoothly and never crashes through it
     (it stops a fiftieth of a screen height short). Shift moves three times as fast.
   - Q and E roll it left and right (a dutch angle).
   - A drag turns it as in a first-person game, mouse or finger: drag right, look right. A drag across the window's
     height turns it by its FOV.
   - The mouse wheel, a trackpad pinch or a two-finger pinch sets the FOV, 8–120° across the frame's height: the lens
     only, the camera stays put. Near an element with a wide lens the element looms and the screen rakes away
     behind it, as in the series' angled close-ups.
   - On a touch screen with no mouse it is flown as a mobile first-person game is (owner, 2026-12-12: "add in a
     virtual thumb stick like how mobile FPS games do it, with movement outside the virtual thumb stick controlling
     camera rotation. Also add in two buttons to control tilt left and tilt right. Pinch to zoom should still adjust
     fov."; then "add in height adjustment buttons too for the free cam, one for up and one for down"): a thumb stick
     bottom left flies it (up forward, sideways sideways, as far as it is pushed), two buttons bottom right tilt it
     and two above them raise and lower it while held, and any other finger looks (one) or sets the lens (two). The pad is #pad in
     index.html, shown by styles.css only on such a screen, while the free cam is on (body.free).
   It takes the place of the scenes' own shots until it is turned off (C, or FREE CAM in the settings) and holds
   across scene changes; RESET puts it straight on again (26°, the shots' own lens, framing the whole screen). While
   it is on, the steering keys steer (so F and S don't toggle full screen and sound: their buttons do), and a drag, a
   pinch or a swipe never changes the scene (ui/gestures.js); a click without a drag still does. The camera's values
   live in GL.free (render/crt.js); the CRT pass calls step() below once a frame before it draws them. */
const SKIP = '#hud,#gear,#boot,#fps,#fpsG,#scList,#sceneToast,#pad,#ver',
  skip = t => t && t.closest && t.closest(SKIP),
  DEG = 180 / Math.PI,
  FOV = [8, 120],
  HOME = { x: 0, y: 0, z: 2.2, yaw: 0, pitch: 0, roll: 0, fov: 2 * Math.atan(0.5 / 2.2) * DEG },
  PITCH = 89 / DEG,
  ZMIN = 0.02,
  // the steering keys, by their place on the keyboard (so WASD stays under the left hand on any layout)
  KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR', 'KeyF', 'KeyQ', 'KeyE', 'ShiftLeft', 'ShiftRight']),
  held = new Set(),
  clamp = (v, a, b) => Math.min(b, Math.max(a, v)),
  wrap = q => Math.atan2(Math.sin(q), Math.cos(q)),
  bFree = $('bFree'),
  bReset = $('bFreeR'),
  freeS = $('freeS'),
  stickEl = $('stick'),
  knob = stickEl.querySelector('.kn'),
  // a touch screen with no mouse: the pad is shown (styles.css), and the toast names its controls
  touchOnly = matchMedia('(hover: none) and (pointer: coarse)');

// the readout in the settings: where the camera is (screen heights from the screen's middle: + right, + up, and its
// distance out from the screen), where it looks (+ right, + up), its roll (+ right) and its lens
let shown = '';
function readout() {
  const P = GL.free.a,
    sg = (v, d = 0) => (+v.toFixed(d) > 0 ? '+' : +v.toFixed(d) < 0 ? '−' : '') + Math.abs(v).toFixed(d),
    a = v => sg(v * DEG) + '°',
    s = `X ${sg(P.x, 2)} · Y ${sg(P.y, 2)} · Z ${P.z.toFixed(2)} · YAW ${a(P.yaw)} · PITCH ${a(P.pitch)} · ROLL ${a(P.roll)} · FOV ${Math.round(P.fov)}°`;
  if (s !== shown) freeS.textContent = shown = s;
}
// called once from main.js, after every module is loaded (GL is not ready while this one loads)
export function freeUI() {
  bFree.setAttribute('aria-pressed', String(!!GL.free.on));
  // the touch pad shows while it is on (styles.css)
  document.body.classList.toggle('free', !!GL.free.on);
  // a finer canvas while it is on, for the close-ups (core/canvas.js)
  setSharp(GL.free.on);
  GL.free.step = step;
  readout();
}
// keep the camera in front of the screen and within a few screen sizes of it
function bound() {
  const P = GL.free.a,
    ar = W / H || 16 / 9;
  P.x = clamp(P.x, -ar / 2 - 6, ar / 2 + 6);
  P.y = clamp(P.y, -6.5, 6.5);
  P.z = clamp(P.z, ZMIN, 12);
  P.pitch = clamp(P.pitch, -PITCH, PITCH);
  P.yaw = wrap(P.yaw);
  P.roll = wrap(P.roll);
  P.fov = clamp(P.fov, FOV[0], FOV[1]);
}
// once a frame: fly by the keys held down, by the real time since the last frame (pausing the show doesn't stop it)
let last = 0;
function step() {
  const now = performance.now(),
    dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!held.size && !stick && !presses.size) return;
  const P = GL.free.a,
    k = n => (held.has(n) ? 1 : 0),
    fast = k('ShiftLeft') || k('ShiftRight') ? 3 : 1,
    // the keys, and the touch pad: the stick as far as it is pushed, the tilt buttons held
    fw = clamp(k('KeyW') - k('KeyS') - (stick ? stick.vy : 0), -1, 1),
    sd = clamp(k('KeyD') - k('KeyA') + (stick ? stick.vx : 0), -1, 1),
    pad = kind => [...presses.values()].reduce((a, b) => a + (b[0] === kind ? b[1] : 0), 0),
    up = clamp(k('KeyR') - k('KeyF') + pad('lift'), -1, 1),
    rl = clamp(k('KeyE') - k('KeyQ') + pad('tilt'), -1, 1);
  if (!fw && !sd && !up && !rl) return;
  // speed: 0.7 of the camera's distance from the nearest point of the screen per second
  const ar = W / H,
    dist = Math.hypot(Math.max(0, Math.abs(P.x) - ar / 2), Math.max(0, Math.abs(P.y) - 0.5), P.z),
    v = 0.7 * Math.max(0.04, dist) * fast * dt,
    cy = Math.cos(P.yaw),
    sy = Math.sin(P.yaw),
    cp = Math.cos(P.pitch),
    sp = Math.sin(P.pitch);
  // forward along the line of sight, sideways level with the floor, up and down plumb
  P.x += v * (fw * sy * cp + sd * cy);
  P.y += v * (fw * sp + up);
  P.z += v * (-fw * cy * cp + sd * sy);
  P.roll += rl * 1.2 * (fast > 1 ? 2 : 1) * dt;
  bound();
  readout();
  wake();
}
// the keyboard, from controls.js's keydown handler: true if the key steers the camera (and is then taken)
export function steerKey(e) {
  if (!GL.free.on || !KEYS.has(e.code)) return false;
  if (!held.size) last = performance.now();
  // Shift alone only speeds up the other keys
  if (e.code.startsWith('Shift')) {
    held.add(e.code);
    return false;
  }
  e.preventDefault();
  held.add(e.code);
  return true;
}
addEventListener('keyup', e => held.delete(e.code));

export function toggleFree() {
  if (!GL.on) {
    toast('FREE CAM // NEEDS WEBGL');
    return;
  }
  GL.free.on = GL.free.on ? 0 : 1;
  held.clear();
  bound();
  freeUI();
  toast(
    !GL.free.on
      ? 'FREE CAM // OFF'
      : touchOnly.matches
        ? 'FREE CAM // STICK · DRAG · PINCH · TILT'
        : 'FREE CAM // WASD R F Q E · DRAG · WHEEL'
  );
}
function resetFree() {
  Object.assign(GL.free.a, HOME);
  readout();
  if (GL.free.on) toast('FREE CAM // STRAIGHT ON');
}
bFree.addEventListener('click', () => {
  toggleFree();
  wake();
});
bReset.addEventListener('click', () => {
  resetFree();
  wake();
});
const setFov = fov => {
  GL.free.a.fov = clamp(fov, FOV[0], FOV[1]);
  readout();
};

/* The touch pad. The stick: a finger put down on it takes it, the knob goes under the finger (as far as the rim) and
   the camera flies by how far and which way it is pushed, past a small dead centre; it springs back when the finger
   lifts. A tilt button tilts the camera while a finger holds it, an up or down button raises or lowers it (as R and
   F). Their fingers never look or pinch, and their taps
   never change the scene. */
let stick = null; // { id, cx, cy, r, vx, vy }: its finger, the base's middle and the knob's reach, the push (−1…1)
// the buttons: what each does, as the keys do (tilt: Q −1, E +1; lift: F −1, R +1)
const BTN = { tiltL: ['tilt', -1], tiltR: ['tilt', 1], liftU: ['lift', 1], liftD: ['lift', -1] },
  presses = new Map(); // finger → [what, which way]
function stickTo(x, y) {
  let dx = x - stick.cx,
    dy = y - stick.cy;
  const d = Math.hypot(dx, dy),
    r = stick.r,
    dz = 0.12; // the dead centre, as a share of the reach
  if (d > r) {
    dx *= r / d;
    dy *= r / d;
  }
  knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
  const m = d > dz * r ? (Math.min(d, r) - dz * r) / (r * (1 - dz)) / Math.max(1e-6, Math.min(d, r)) : 0;
  stick.vx = dx * m;
  stick.vy = dy * m;
}
function padDown(e) {
  const t = e.target,
    st = t.closest('#stick'),
    tb = t.closest('#pad button');
  if (!st && !tb) return false;
  e.preventDefault();
  try {
    (st || tb).setPointerCapture(e.pointerId);
  } catch (er) {}
  if (st) {
    if (stick) return true; // a second finger on the stick does nothing
    const b = st.getBoundingClientRect();
    stick = { id: e.pointerId, cx: b.left + b.width / 2, cy: b.top + b.height / 2, r: b.width * 0.3, vx: 0, vy: 0 };
    stickEl.classList.add('on');
    stickTo(e.clientX, e.clientY);
  } else {
    presses.set(e.pointerId, BTN[tb.id] || ['', 0]);
    tb.classList.add('on');
  }
  wake();
  return true;
}
// a pad finger lifted: false if it wasn't one
function padUp(id) {
  if (stick && stick.id === id) {
    stick = null;
    stickEl.classList.remove('on');
    knob.style.transform = '';
    return true;
  }
  if (!presses.delete(id)) return false;
  // a button stays lit while any finger still holds it
  const on = [...presses.values()];
  for (const b in BTN) $(b).classList.toggle('on', on.includes(BTN[b]));
  return true;
}

// the pointer: one drags to look, two pinch for the FOV
const pts = new Map();
let drag = null,
  pinch = null,
  steered = false,
  eatClick = 0;
const spread = () => {
  const [a, b] = [...pts.values()];
  return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
};
addEventListener('pointerdown', e => {
  if (!GL.free.on || !booted || (e.pointerType === 'mouse' && e.button !== 0)) return;
  if (padDown(e) || skip(e.target)) return;
  if (!pts.size) steered = false;
  // a tap while the pad is in use is part of flying, not a tap on the screen
  if (stick || presses.size) steered = true;
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  // keep the pointer's moves and its release even if it leaves the window
  try {
    e.target.setPointerCapture && e.target.setPointerCapture(e.pointerId);
  } catch (er) {}
  if (pts.size === 1) drag = { x: e.clientX, y: e.clientY, moved: false };
  else if (pts.size === 2) {
    drag = null;
    pinch = { d: spread(), fov: GL.free.a.fov };
  }
});
addEventListener('pointermove', e => {
  if (stick && e.pointerId === stick.id) {
    stickTo(e.clientX, e.clientY);
    return;
  }
  const p = pts.get(e.pointerId);
  if (!p) return;
  p.x = e.clientX;
  p.y = e.clientY;
  if (pinch && pts.size >= 2) {
    // fingers apart narrow the FOV (the zoom-in gesture), together widen it
    setFov((pinch.fov * pinch.d) / spread());
    steered = true;
    return;
  }
  if (!drag) return;
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) < 6) return;
  drag.moved = steered = true;
  // a drag across the window's height turns the camera by its FOV, the way the mouse or the finger moves
  const P = GL.free.a,
    k = P.fov / DEG / innerHeight;
  P.yaw += dx * k;
  P.pitch -= dy * k;
  bound();
  readout();
  drag.x = e.clientX;
  drag.y = e.clientY;
  wake();
});
const lift = e => {
  if (padUp(e.pointerId)) return;
  if (!pts.delete(e.pointerId)) return;
  if (pts.size < 2) pinch = null;
  if (pts.size === 1) {
    const [q] = pts.values();
    drag = { x: q.x, y: q.y, moved: true };
  }
  if (!pts.size) {
    drag = null;
    // the click the browser makes from a steering drag's release is not a click on the screen
    if (steered) eatClick = performance.now() + 500;
  }
};
addEventListener('pointerup', lift);
addEventListener('pointercancel', lift);
addEventListener(
  'click',
  e => {
    if (performance.now() < eatClick) {
      eatClick = 0;
      e.stopImmediatePropagation();
      e.preventDefault();
    }
  },
  true
);
// the wheel, and a trackpad's pinch (wheel events with ctrlKey, taken from the browser so the page doesn't zoom); a
// mostly sideways swipe is left to ui/gestures.js, which steps the scene
addEventListener(
  'wheel',
  e => {
    if (!GL.free.on || !booted || skip(e.target)) return;
    if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    e.preventDefault();
    const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1);
    // wheel down (toward you) widens the lens, up narrows it: a notch is about 16 %
    setFov(GL.free.a.fov * Math.exp(dy * (e.ctrlKey ? 0.01 : 0.0015)));
    wake();
  },
  { passive: false }
);
// keys and a release lost while the window was in the background
addEventListener('blur', () => {
  held.clear();
  pts.clear();
  drag = pinch = null;
  if (stick) padUp(stick.id);
  [...presses.keys()].forEach(padUp);
});
