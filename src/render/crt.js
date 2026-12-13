import { state } from '../core/state.js';
import { DEV, H, VX, VY, VZ, W, cv, gc, setView, zoomed } from '../core/canvas.js';
import { R, chance, n1 } from '../core/util.js';
import { CEL, E } from '../core/era.js';
import { freeH, viewBox } from './camera.js';

/* ---------- CRT: a WebGL pass that films the flat canvas the way the anime's monitor shots look ----------
   soft focus and halation around anything bright, chroma bleeding sideways, radial colour fringing,
   ~330 visible scanlines with bright lines fattening, a faint aperture grille, film grain and dust,
   frame-to-frame exposure flicker and gate weave, a rolling band, slight tube curvature and vignetting.
   It also carries the free cam (ui/freecam.js): the screen from anywhere in front of it, with the monitor bezel when
   it comes into frame. Otherwise the screen is filmed straight on.
   The canvas holds the part of the screen in view (vw, the view of core/canvas.js: where that part sits on the
   screen and how far it is magnified). The camera's homography (Hm) takes each frame point straight onto the canvas,
   the view folded in on the CPU (a magnification applied after the fact would magnify the shader's rounding too),
   and the screen point (sc) is worked back from it for the screen's edge and the bezel. The weave, line jitter,
   fringes, blur and glow taps are measured on the canvas, so they keep their size on screen however far the view is
   magnified. */
// free: the free cam (ui/freecam.js) while it is on: its position, heading and lens (render/camera.js freeH), and
// step, which ui/freecam.js sets to move it by the keys held down, once a frame before it is drawn; h: this frame's
// homography (glView); whole: the canvas always holds the whole screen, magnified by the camera as it was before the
// view (a test switch, ?view=0)
export const GL = {
  on: false,
  crt: true,
  free: { on: 0, a: { x: 0, y: 0, z: 2.2, yaw: 0, pitch: 0, roll: 0, fov: 25.6 }, step: null },
  h: null,
};
const GL_VS = 'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
// the screen point is worked out in high precision where the GPU has it: a phone's mediump is 16-bit, which put a
// close-up's samples pixels off (the edges came out ragged); the colours stay mediump
const GL_FS = `#ifdef GL_FRAGMENT_PRECISION_HIGH
#define HP highp
#else
#define HP mediump
#endif
precision mediump float;
varying HP vec2 v;uniform sampler2D T0,T1;uniform HP vec2 R;uniform float fr,crt,glw,cam,flk,roll;uniform HP mat3 Hm;uniform vec3 bz;uniform HP vec2 wv;uniform HP vec4 vw;
float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 tx(vec2 u){return texture2D(T0,u).rgb;}
void main(){
 HP vec2 c=v-.5;HP float r2=dot(c,c);
 HP vec2 uv=.5+c*(1.+crt*(.028*r2+.012*r2*r2));
 HP vec2 su=(uv-vw.xy)*vw.zw;if(cam>.5){HP vec3 q=Hm*vec3(uv,1.);su=q.z>1e-6?q.xy/q.z:vec2(-99.);}
 su+=wv;
 HP vec2 sc=su/vw.zw+vw.xy;
 vec2 e=min(sc,1.-sc);float ed=min(e.x,e.y);
 HP float ln=floor(su.y*R.y*.5);su.x+=crt*(h12(vec2(ln,fr*97.))-.5)*.0007;
 HP vec2 px=1./R;HP vec2 d=su-.5;HP vec2 ca=d*crt*.0016+vec2(crt*2.*px.x,crt*.35*px.y);
 vec3 col=vec3(tx(su+ca).r,tx(su).g,tx(su-ca).b);
 vec3 bl=(tx(su+vec2(px.x*1.5,0.))+tx(su-vec2(px.x*1.5,0.))+tx(su+vec2(0.,px.y*1.5))+tx(su-vec2(0.,px.y*1.5)))*.25;
 col=mix(col,bl,crt*.2);
 vec3 smr=(tx(su+vec2(px.x*4.,0.))+tx(su-vec2(px.x*4.,0.))+tx(su+vec2(px.x*8.,0.)))/3.;
 float Y=dot(col,vec3(.299,.587,.114));col=mix(col,vec3(Y)+(smr-dot(smr,vec3(.299,.587,.114))),crt*.16);
 HP vec2 bp=4.*px;
 vec3 g1=texture2D(T1,su).rgb;
 vec3 g2=((texture2D(T1,su+vec2(bp.x*3.,0.))+texture2D(T1,su-vec2(bp.x*3.,0.))+texture2D(T1,su+vec2(0.,bp.y*3.))+texture2D(T1,su-vec2(0.,bp.y*3.))
  +texture2D(T1,su+bp*2.2)+texture2D(T1,su-bp*2.2)+texture2D(T1,su+vec2(bp.x,-bp.y)*2.2)+texture2D(T1,su-vec2(bp.x,-bp.y)*2.2))*.125).rgb;
 col+=glw*(g1*.42+g2*.5*(.4+.6*crt));
 col=mix(vec3(dot(col,vec3(.299,.587,.114))),col,1.+crt*.1);
 float sp=max(2.,R.y/330.);float sl=.5+.5*cos(6.2832*gl_FragCoord.y/sp);
 float lum=clamp(dot(col,vec3(.299,.587,.114)),0.,1.);
 col*=mix(1.,mix(.6,1.1,sl),crt*.55*(1.-lum*.55));
 float m=mod(gl_FragCoord.x,3.);vec3 mk=m<1.?vec3(1.07,.93,.93):m<2.?vec3(.93,1.07,.93):vec3(.93,.93,1.07);col*=mix(vec3(1.),mk,crt*.5);
 float rb=(v.y-roll)*6.;col*=1.+crt*.06*exp(-rb*rb);
 col*=flk;
 vec2 gp=floor(gl_FragCoord.xy/max(1.,R.y/720.));
 float n=h12(gp+fr*61.7)-.5,n2=h12(gp*1.7+fr*13.1)-.5;
 col+=crt*(n*.085*(.2+.8*sqrt(lum))+vec3(n2)*.02);
 if(h12(floor(gl_FragCoord.xy/3.)+fr*7.3)>.99997)col+=crt*.22;
 col+=crt*vec3(.012,.015,.02);
 col*=1.-crt*.38*pow(r2*1.9,1.6);
 col*=smoothstep(0.,.004,ed);
 if(ed<0.){float dd=-ed;vec3 b=cam>.5?bz*(.5+.6*smoothstep(.0,.012,dd))*(1.-smoothstep(.05,.11,dd)):vec3(0.);b+=crt*n*.04;col=b;}
 gl_FragColor=vec4(col,1.);
}`;
export function glInit() {
  const c = document.getElementById('gl');
  let gl = null;
  try {
    gl = c.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    });
  } catch (e) {}
  if (!gl) {
    GL.err = 'no webgl';
    return false;
  }
  const sh = (t, s) => {
    const o = gl.createShader(t);
    gl.shaderSource(o, s);
    gl.compileShader(o);
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o));
    return o;
  };
  try {
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, GL_VS));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, GL_FS));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    gl.useProgram(p);
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(p, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const tex = i => {
      const t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, t);
      [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(k => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      return t;
    };
    GL.t0 = tex(0);
    GL.t1 = tex(1);
    const U = {};
    ['T0', 'T1', 'R', 'fr', 'crt', 'glw', 'cam', 'flk', 'roll', 'Hm', 'bz', 'wv', 'vw'].forEach(
      k => (U[k] = gl.getUniformLocation(p, k))
    );
    gl.uniform1i(U.T0, 0);
    gl.uniform1i(U.T1, 1);
    Object.assign(GL, { gl, c, p, U, on: true });
  } catch (e) {
    GL.err = String((e && e.message) || e);
    console.warn('CRT shader unavailable', e);
    return false;
  }
  c.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    GL.on = false;
    document.body.classList.remove('gl');
  });
  c.addEventListener('webglcontextrestored', () => {
    if (glInit()) document.body.classList.add('gl');
  });
  document.body.classList.add('gl');
  return true;
}
const BEZ = { tv: [0.13, 0.44, 0.44], eoe: [0.2, 0.2, 0.22], rb: [0.16, 0.17, 0.2] };
// before the frame is drawn (app.js frame): move the free cam by the keys held, take this frame's homography, and
// draw the canvas for the part of the screen in the shot (core/canvas.js setView): all of it when there is no camera
// or the shot takes in the whole screen, the part a close-up looks at, magnified, when it does not.
// A new view changes the canvas's pixels, so the scenes draw their caches again (core/layer.js). While the camera
// moves, the view is made a fifth larger than the shot and held as long as it still takes in the whole shot at no
// less than 3/4 of the shot's own resolution, so the caches are drawn again only now and then; once the camera has
// been still for a moment, the view closes in on the shot itself.
const view = { box: null, z: 0, size: '', h: null, still: 0 };
export function glView() {
  if (GL.free.on && GL.free.step) GL.free.step();
  const h = GL.on && GL.free.on ? freeH(GL.free.a) : null,
    b = h && !GL.whole && viewBox(h),
    moved = !h || !view.h || h.some((q, i) => Math.abs(q - view.h[i]) > 1e-7);
  GL.h = h;
  view.h = h;
  view.still = moved ? 0 : view.still + 1;
  if (!b) {
    view.box = null;
    setView(null);
    return;
  }
  const x0 = b[0] * W,
    y0 = b[1] * H,
    x1 = b[2] * W,
    y1 = b[3] * H,
    a = cv.width / cv.height,
    need = cv.width / Math.max(x1 - x0, (y1 - y0) * a), // canvas pixels per CSS pixel the shot asks for
    size = `${cv.width}x${cv.height}/${W}x${H}`,
    cw = cv.width / VZ,
    ch = cv.height / VZ,
    holds =
      view.box && view.size === size && x0 >= VX && y0 >= VY && x1 <= VX + cw && y1 <= VY + ch && VZ >= need * 0.75;
  if (holds && (view.still < 12 || VZ >= need * 0.98)) return;
  const k = view.still < 12 ? 0.6 : 0.5,
    mx = (x0 + x1) / 2,
    my = (y0 + y1) / 2;
  view.box = [mx - (x1 - x0) * k, my - (y1 - y0) * k, mx + (x1 - x0) * k, my + (y1 - y0) * k];
  view.size = size;
  setView(view.box);
}
export function glDraw() {
  const gl = GL.gl,
    c = GL.c;
  // the screen's own resolution, even while the canvas is drawn finer for the free cam (core/canvas.js setSharp), so
  // the scanlines, grille, grain and blur keep their size on screen
  const cw = Math.min(cv.width, Math.round(W * DEV)),
    ch = Math.min(cv.height, Math.round(H * DEV));
  if (c.width !== cw || c.height !== ch) {
    c.width = cw;
    c.height = ch;
  }
  gl.viewport(0, 0, c.width, c.height);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, GL.t0);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, GL.t1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, gc);
  const U = GL.U,
    k = GL.crt ? 1 : 0;
  gl.uniform2f(U.R, c.width, c.height);
  gl.uniform1f(U.fr, state.paused ? 0.5 : R());
  gl.uniform1f(U.crt, k);
  gl.uniform1f(U.glw, state.glowOn ? (CEL() ? 0.85 : 1.1) : 0);
  gl.uniform1f(U.flk, 1 + k * (state.paused ? 0 : (R() - 0.5) * 0.035 - (chance(0.012) ? 0.07 : 0)));
  gl.uniform1f(U.roll, ((state.now * 0.09) % 1.4) - 0.2);
  gl.uniform2f(U.wv, k * n1(state.now * 1.7) * 0.0003, k * n1(state.now * 1.3 + 7) * 0.0004);
  const h = GL.h,
    vs = cv.width / VZ; // CSS px across the canvas
  gl.uniform1f(U.cam, h ? 1 : 0);
  const vw = zoomed() ? [VX / W, VY / H, W / vs, (H * cv.width) / (vs * cv.height)] : [0, 0, 1, 1];
  gl.uniform4f(U.vw, vw[0], vw[1], vw[2], vw[3]);
  if (h) {
    // the frame to the canvas: the homography to the screen, then the view (screen → canvas: (s − vw.xy)·vw.zw)
    const m = [
      vw[2] * (h[0] - vw[0] * h[6]),
      vw[2] * (h[1] - vw[0] * h[7]),
      vw[2] * (h[2] - vw[0] * h[8]),
      vw[3] * (h[3] - vw[1] * h[6]),
      vw[3] * (h[4] - vw[1] * h[7]),
      vw[3] * (h[5] - vw[1] * h[8]),
      h[6],
      h[7],
      h[8],
    ];
    gl.uniformMatrix3fv(U.Hm, false, [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]);
  }
  const bz = BEZ[E.id] || BEZ.tv;
  gl.uniform3f(U.bz, bz[0], bz[1], bz[2]);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}
