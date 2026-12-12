import { GL } from '../render/crt.js';
import { camH } from '../render/camera.js';
import { $ } from './dom.js';
import { toast } from './toast.js';
import { booted, wake } from './controls.js';

/* The free cam (owner, 2026-12-11): "add a free cam to the settings that's enabled with the C key. The camera should
   allow traversal up and down, tilt left and right, and change the FOV." Asked what each should do and how to steer
   it, the owner chose a crane, a roll, the FOV as perspective, and dragging on the screen:
   - drag up or down: the camera cranes up or down and keeps looking at the screen's middle, so it sees the screen
     from above or below, in perspective (the camera's pitch, up to about 60°);
   - drag left or right: the camera tilts that way, a dutch angle (its roll, all the way round);
   - mouse wheel, trackpad pinch, or a two-finger pinch on a touch screen: the FOV, 10–70° across the screen's
     height. Wider brings the camera nearer, as the portrait close-ups' wide lens does: the middle of the screen
     keeps its size and an angled screen rakes away more steeply. Straight on, the FOV changes nothing.
   It takes the place of the scenes' own shots until it is turned off (C, or FREE CAM in the settings) and holds
   across scene changes; RESET puts it straight on again. While it is on, a drag or a pinch never changes the scene,
   and neither does a swipe (ui/gestures.js); a click without a drag still does. The camera's values live in
   GL.free (render/crt.js), which the CRT pass reads in place of the scene's shot. */
const SKIP = '#hud,#gear,#boot,#fps,#fpsG,#scList,#sceneToast',
  skip = t => t && t.closest && t.closest(SKIP),
  DEG = 180 / Math.PI,
  // the FOV across one screen height for the camera's distance in screen heights (camH in render/camera.js), and
  // back; the shots' own distance, 2.2, is 26°
  fovOf = D => 2 * Math.atan(0.5 / D) * DEG,
  dOf = fov => 0.5 / Math.tan(fov / 2 / DEG),
  FOV = [10, 70],
  CRANE = 1.05, // about 60°
  clamp = (v, a, b) => Math.min(b, Math.max(a, v)),
  wrap = q => Math.atan2(Math.sin(q), Math.cos(q)),
  bFree = $('bFree'),
  bReset = $('bFreeR'),
  freeS = $('freeS');

// the readout in the settings: the crane (+ above the screen), the tilt (+ to the right) and the FOV
export function freeUI() {
  const P = GL.free.a,
    sg = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v);
  bFree.setAttribute('aria-pressed', String(!!GL.free.on));
  freeS.textContent = `CRANE ${sg(Math.round(P.pitch * DEG))}° · TILT ${sg(Math.round(-P.roll * DEG))}° · FOV ${Math.round(fovOf(P.D))}°`;
}
// a change is taken only if the whole screen stays in front of the camera: a steep crane with a wide FOV can bring
// its near edge too close, and the move stops there
function tryMove(q) {
  const P = GL.free.a,
    c = Object.assign({}, P, q);
  if (!camH(c)) return;
  Object.assign(P, q);
  freeUI();
}
// after a resize the screen's shape has changed: ease the crane until the screen is in front of the camera again
function settle() {
  const P = GL.free.a;
  for (let i = 0; i < 60 && !camH(P); i++) P.pitch *= 0.93;
  if (!camH(P)) P.pitch = 0;
  freeUI();
}
const crane = (d, tilt) => {
  const P = GL.free.a;
  // the camera tilting right turns the picture the other way: roll is the picture's own turn (camera.js)
  tryMove({ pitch: clamp(P.pitch + d, -CRANE, CRANE), roll: wrap(P.roll - tilt) });
};
const setFov = fov => tryMove({ D: dOf(clamp(fov, FOV[0], FOV[1])) });

export function toggleFree() {
  if (!GL.on) {
    toast('FREE CAM // NEEDS WEBGL');
    return;
  }
  GL.free.on = GL.free.on ? 0 : 1;
  settle();
  toast(GL.free.on ? 'FREE CAM // DRAG TO STEER' : 'FREE CAM // OFF');
}
function resetFree() {
  Object.assign(GL.free.a, { pitch: 0, roll: 0, D: 2.2 });
  freeUI();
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
addEventListener('resize', () => GL.free.on && settle());

// steering: one pointer drags, two pinch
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
  if (!GL.free.on || !booted || skip(e.target) || (e.pointerType === 'mouse' && e.button !== 0)) return;
  if (!pts.size) steered = false;
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  // keep the pointer's moves and its release even if it leaves the window
  try {
    e.target.setPointerCapture && e.target.setPointerCapture(e.pointerId);
  } catch (er) {}
  if (pts.size === 1) drag = { x: e.clientX, y: e.clientY, moved: false };
  else if (pts.size === 2) {
    drag = null;
    pinch = { d: spread(), fov: fovOf(GL.free.a.D) };
  }
});
addEventListener('pointermove', e => {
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
  // a drag the screen's full height cranes 90°, its full width tilts 90°; drag up and the camera rises
  crane((-dy / innerHeight) * (Math.PI / 2), (dx / innerWidth) * (Math.PI / 2));
  drag.x = e.clientX;
  drag.y = e.clientY;
  wake();
});
const lift = e => {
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
    setFov(fovOf(GL.free.a.D) * Math.exp(dy * (e.ctrlKey ? 0.01 : 0.0015)));
    wake();
  },
  { passive: false }
);
// a release lost while the window was in the background
addEventListener('blur', () => {
  pts.clear();
  drag = pinch = null;
});
