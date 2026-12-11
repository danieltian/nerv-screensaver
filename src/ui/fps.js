/* The frame-rate counter under the options tab (owner's request). It shows the frames drawn in the last half
   second, refreshed ten times a second, and turns red below 30. Clicked, it opens a frame graph beside it: the last
   240 frame times as bars (red past 33 ms) against 60 and 30 fps guides, with the average, the 1 % low (the frame
   rate of the slowest 1 % of the last 600 frames) and the longest frame. The graph and the settings panel share
   the corner, so opening one closes the other. */
const el = document.getElementById('fps'),
  num = el && el.querySelector('b'),
  gp = document.getElementById('fpsG'),
  cv = gp && gp.querySelector('canvas'),
  hud = document.getElementById('hud'),
  N = 600, // frame times kept for the 1 % low
  SHOW = 240, // frames in the graph
  MAXMS = 50; // the graph's top
const dt = new Float32Array(N), // frame intervals, ms (a ring)
  at = new Float64Array(N); // when each frame came, ms
let k = 0,
  n = 0,
  last = 0,
  nextUI = 0;
function stats() {
  const m = Math.min(n, N),
    a = Array.from(dt.subarray(0, m)).sort((p, q) => q - p),
    worst = Math.max(1, Math.round(m / 100));
  let sw = 0,
    sa = 0;
  for (let i = 0; i < m; i++) {
    sa += a[i];
    if (i < worst) sw += a[i];
  }
  return { avg: m ? 1000 / (sa / m) : 0, low: m ? 1000 / (sw / worst) : 0, max: a[0] || 0 };
}
function graph() {
  const g = cv.getContext('2d'),
    dpr = Math.min(2, devicePixelRatio || 1),
    w = cv.clientWidth,
    h = cv.clientHeight;
  if (cv.width !== Math.round(w * dpr)) cv.width = Math.round(w * dpr);
  if (cv.height !== Math.round(h * dpr)) cv.height = Math.round(h * dpr);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const c = getComputedStyle(el).getPropertyValue('--c').trim() || '#ff7b00',
    y = ms => h - (Math.min(ms, MAXMS) / MAXMS) * h,
    bw = w / SHOW,
    m = Math.min(n, SHOW);
  // the bars, newest on the right
  for (let i = 0; i < m; i++) {
    const v = dt[(k - 1 - i + N) % N];
    g.fillStyle = v > 1000 / 30 + 0.5 ? '#ff3a2a' : c;
    g.fillRect(w - (i + 1) * bw, y(v), Math.max(1, bw - 0.4), h - y(v));
  }
  // the 60 and 30 fps guides
  g.font = "700 9px 'Archivo Narrow', 'Arial Narrow', sans-serif";
  g.textBaseline = 'bottom';
  for (const [ms, col, lab] of [
    [1000 / 60, '#3dd68c', '60'],
    [1000 / 30, '#ff3a2a', '30'],
  ]) {
    g.fillStyle = col;
    for (let x = 0; x < w; x += 6) g.fillRect(x, Math.round(y(ms)), 3, 1);
    g.fillText(lab, 2, y(ms) - 1);
  }
}
function tick(t) {
  // a gap of over a second is the page being hidden or paused by the browser, not a frame: skip it
  if (last && t - last > 1000) last = 0;
  if (last) {
    dt[k] = t - last;
    at[k] = t;
    k = (k + 1) % N;
    n++;
  }
  last = t;
  if (t >= nextUI) {
    nextUI = t + 100;
    // frames in the last half second
    let c = 0;
    for (let i = 1; i <= Math.min(n, N); i++) {
      if (t - at[(k - i + N) % N] > 500) break;
      c++;
    }
    const f = Math.round((c * 1000) / 500);
    num.textContent = String(f);
    el.classList.toggle('low', f < 30);
    if (!gp.hidden) {
      const s = stats();
      document.getElementById('fpsA').textContent = s.avg.toFixed(0);
      document.getElementById('fpsL').textContent = s.low.toFixed(0);
      document.getElementById('fpsM').textContent = s.max.toFixed(1);
      graph();
    }
  }
  requestAnimationFrame(tick);
}
function setOpen(o) {
  gp.hidden = !o;
  el.setAttribute('aria-expanded', String(o));
  if (o && hud && !hud.hidden) document.getElementById('hudX').click();
  if (o) nextUI = 0;
}
if (el && gp) {
  el.addEventListener('click', () => setOpen(gp.hidden));
  // the settings panel opening takes the corner
  if (hud) new MutationObserver(() => !hud.hidden && !gp.hidden && setOpen(false)).observe(hud, { attributes: true });
  document.addEventListener('visibilitychange', () => (last = 0));
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && !gp.hidden) setOpen(false);
  });
  requestAnimationFrame(tick);
}
