import { GL } from '../render/crt.js';
import { booted } from './controls.js';
import { stepScene } from './scene-picker.js';

/* Swipes change the scene (owner, 2026-12-11: "On mobile and OSX, add the ability to swipe left and right to change
   the scene. Tapping or clicking should refresh the current scene like it does now."). A swipe to the left goes to
   the next scene in the scene list and a swipe to the right to the previous one, as → and ← do, with the same toast.
   - Touch and pen: a quick, mostly horizontal stroke. The click the browser makes from its lift is swallowed, so a
     swipe is never also a tap. A tap or a mouse click still runs advance() (controls.js) as before.
   - Trackpads (macOS): a two-finger horizontal swipe arrives as a burst of horizontal wheel events, momentum
     included; one burst steps once. Horizontal wheel events are taken from the browser, so its back/forward swipe
     doesn't leave the page (styles.css also sets overscroll-behavior). */
const SKIP = '#hud,#gear,#boot,#fps,#fpsG,#scList,#sceneToast,#pad,#ver';
const skip = t => t && t.closest && t.closest(SKIP);

let stroke = null,
  swiped = 0;
addEventListener(
  'pointerdown',
  e => {
    if (e.pointerType === 'mouse' || !e.isPrimary || skip(e.target)) return;
    stroke = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
  },
  { passive: true }
);
addEventListener('pointerup', e => {
  const s = stroke;
  stroke = null;
  // with the free cam on, a drag steers the camera (ui/freecam.js), not the scene list
  if (!s || e.pointerId !== s.id || !booted || GL.free.on) return;
  const dx = e.clientX - s.x,
    dy = e.clientY - s.y;
  if (
    Math.abs(dx) >= Math.max(48, innerWidth * 0.08) &&
    Math.abs(dx) > Math.abs(dy) * 1.5 &&
    performance.now() - s.t < 900
  ) {
    swiped = performance.now();
    stepScene(dx < 0 ? 1 : -1);
  }
});
addEventListener('pointercancel', () => (stroke = null));
// the click from a swipe's lift: stopped before controls.js sees it as a tap
addEventListener(
  'click',
  e => {
    if (performance.now() - swiped < 500) {
      e.stopImmediatePropagation();
      e.preventDefault();
    }
  },
  true
);

let acc = 0,
  last = 0,
  fired = false;
addEventListener(
  'wheel',
  e => {
    if (skip(e.target)) return;
    const now = performance.now();
    if (now - last > 250) {
      // a pause between events: a new gesture
      acc = 0;
      fired = false;
    }
    last = now;
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    if (fired || !booted) return;
    acc += e.deltaX * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerWidth : 1);
    if (Math.abs(acc) >= 60) {
      fired = true;
      // fingers moving left scroll the content right (deltaX > 0): the next scene
      stepScene(acc > 0 ? 1 : -1);
    }
  },
  { passive: false }
);
