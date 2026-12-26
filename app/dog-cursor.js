/* Dog Cursor: the mouse pointer is a little dog.
 *
 *   <script src="dog-cursor.js"></script>
 *   <script>const dog = DogCursor.start({ coat: 'golden', toys: true })</script>
 *
 * SPDX-License-Identifier: MIT
 *
 * How it works, in the order of this file:
 *   1. Pose      a table of numbers: hips, chest, head, four paws, tail angles, ears, eyes, mouth.
 *   2. Skeleton  turns a pose into 3D joints (legs bend with two-bone IK).
 *   3. Drawing   a WebGL shader ray-marches rounded shapes blended around the joints, so the body is one piece.
 *   4. Moves     functions of time that return a pose.
 *   5. Control   the nose follows the pointer and the body is towed behind it like a trailer.
 */
(function (root) {
  'use strict';

  const { sin, cos, abs, min, max, hypot, atan2, sqrt, exp, PI } = Math;
  const TAU = PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const wrap = a => atan2(sin(a), cos(a));
  const V = (x, y, z) => [x, y, z];
  const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const len = a => hypot(a[0], a[1], a[2]);
  const unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

  /* Orthographic camera looking down at an angle. x right, y up, z towards the viewer. */
  const ELEV = 24 * PI / 180, SE = sin(ELEV), CE = cos(ELEV);
  const project = p => ({ x: p[0], y: p[2] * SE - p[1] * CE });

  /* ---------- 1. Pose ---------- */
  const STAND = {
    rootY: 0, rootPitch: 0, rootRoll: 0,
    hipX: 0, hipY: 23, hipZ: -12,
    chX: 0, chY: 24, chZ: 10,
    hdX: 0, hdY: 45, hdZ: 18, hdYaw: 0, hdPitch: 0, hdRoll: 0,
    // legs: 0 front left, 1 front right, 2 back left, 3 back right
    x0: 7.5, y0: 0, z0: 12, x1: -7.5, y1: 0, z1: 12,
    x2: 7.5, y2: 0, z2: -14, x3: -7.5, y3: 0, z3: -14,
    tailUp: 1.0, tailCurl: 2.3, tailSide: 0,
    ear: 0, earSide: 0,
    eye: 1, happy: 0, dizzy: 0, lookX: 0, lookY: 0,
    jaw: 0, tongue: 0,
  };
  const KEYS = Object.keys(STAND);
  const pose = o => Object.assign({}, STAND, o);

  /* ---------- 2. Skeleton ---------- */
  function legIK(hip, foot, a, b, bend) {
    let d = sub(foot, hip), l = len(d);
    const reach = (a + b) * 0.99;
    if (l > reach) { foot = add(hip, d, reach / l); d = sub(foot, hip); l = reach; }
    l = max(l, 2);
    const n = unit(d), k = clamp((a * a - b * b + l * l) / (2 * l), -a, a);
    const side = unit(add(bend, n, -dot(bend, n)));
    return { knee: add(add(hip, n, k), side, sqrt(max(0, a * a - k * k))), foot };
  }

  function rotor(yaw, pitch, roll) {
    const cy = cos(yaw), sy = sin(yaw), cp = cos(pitch), sp = sin(pitch), cr = cos(roll), sr = sin(roll);
    return v => {
      const x = v[0] * cr - v[1] * sr, y0 = v[0] * sr + v[1] * cr;
      const y = y0 * cp - v[2] * sp, z = y0 * sp + v[2] * cp;
      return [x * cy + z * sy, y, -x * sy + z * cy];
    };
  }

  const TAIL = 6;
  function skeleton(p, yaw) {
    const R = rotor(yaw, p.rootPitch, p.rootRoll), PIV = 14;
    const put = v => { const q = R([v[0], v[1] - PIV, v[2]]); return [q[0], q[1] + PIV + p.rootY, q[2]]; };
    const hip = V(p.hipX, p.hipY, p.hipZ), chest = V(p.chX, p.chY, p.chZ), head = V(p.hdX, p.hdY, p.hdZ);
    const legs = [];
    for (let i = 0; i < 4; i++) {
      const front = i < 2, s = i % 2 ? -1 : 1;
      const top = front ? add(chest, V(s * 6.5, -4, 1)) : add(hip, V(s * 6.5, -2, -1));
      const f = V(p['x' + i], p['y' + i] + 4.6, p['z' + i]);
      const k = legIK(top, f, front ? 9.5 : 10.5, front ? 9.5 : 10, V(s * 0.25, 0, front ? -1 : 1));
      legs.push({ hip: put(top), knee: put(k.knee), paw: put(k.foot), toe: put(add(k.foot, V(s * 0.3, -0.6, 4))) });
    }
    const tail = [];
    let q = add(hip, V(0, 7, -9)), a = p.tailUp;
    for (let i = 0; i < TAIL; i++) {
      tail.push(put(q));
      const side = p.tailSide * (0.35 + i * 0.22);
      q = add(q, V(sin(side) * 6, sin(a) * 6 * cos(side), -cos(a) * 6 * cos(side)));
      a += p.tailCurl / TAIL;
    }
    const H = rotor(p.hdYaw, p.hdPitch, p.hdRoll);
    const ax = [V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)].map(v => R(H(v)));
    const hc = put(head);
    const ears = [1, -1].map(s => {
      const e = clamp(p.ear + s * p.earSide, -0.4, 1.3);
      return [V(s * 10, 5.5, -1), V(s * 16, 5 + e * 5, -0.5 - e), lerp3(V(s * 18.5, -8, 3), V(s * 28, 13, -6), e)];
    });
    return { hip: put(hip), chest: put(chest), head: hc, ax, legs, tail, ears,
      headPt: v => add(add(add(hc, ax[0], v[0]), ax[1], v[1]), ax[2], v[2]) };
  }

  /* ---------- 3. Drawing ---------- */
  const HALF = 80, MIDY = 30; // view: half its side and its vertical centre, in dog units

  const COATS = {
    golden: { name: 'Golden', fur: '#e79a3c', light: '#fff0d6', ear: '#b9641f', line: '#7a3d12', kind: 0 },
    black: { name: 'Black', fur: '#35302f', light: '#d9925a', ear: '#1f1b1b', line: '#0d0a0a', kind: 1 },
    spotted: { name: 'Spotted', fur: '#fbf6ec', light: '#ffffff', ear: '#8a5230', line: '#8d7763', kind: 2 },
  };
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

  const VERT = 'attribute vec2 a;varying vec2 uv;void main(){uv=a;gl_Position=vec4(a,0.,1.);}';
  const FRAG = `
precision highp float;
varying vec2 uv;
uniform vec3 body[2];
uniform vec3 leg[16];
uniform vec3 tail[${TAIL}];
uniform vec3 ear[6];
uniform vec3 hc, hx, hy, hz, neckC, neckN, tag;
uniform vec4 face;   // eyes open, smile, dizzy, spiral phase
uniform vec4 look;   // look x, look y, jaw, tongue
uniform vec3 cFur, cLight, cEar, cLine;
uniform float kind, px;
uniform vec3 bx, by, bz; // body axes, so fur markings stick to the body

float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float cone(vec3 p, vec3 a, vec3 b, float r1, float r2){
  vec3 d = b - a; float t = clamp(dot(p - a, d) / max(dot(d, d), .001), 0., 1.);
  return length(p - a - d * t) - mix(r1, r2, t);
}
float ell(vec3 p, vec3 r){ float k0 = length(p / r), k1 = length(p / (r * r)); return k0 * (k0 - 1.) / max(k1, .0001); }

float dTrunk(vec3 p){
  float d = cone(p, body[0], body[1], 12.2, 12.8);
  d = smin(d, cone(p, body[1], hc - hy * 6. - hz * 2., 11.5, 9.5), 6.);
  return d;
}
float dLegs(vec3 p){
  float d = 1e3;
  for (int i = 0; i < 4; i++) {
    vec3 a = leg[i*4], b = leg[i*4+1], c = leg[i*4+2], t = leg[i*4+3];
    float r = i < 2 ? 6.4 : 8.6;
    float l = smin(cone(p, a, b, r, 5.4), cone(p, b, c, 5.4, 4.5), 2.);
    d = min(d, smin(l, cone(p, c, t, 4.6, 4.9), 1.5));
  }
  return d;
}
float dTail(vec3 p){
  float d = 1e3;
  for (int i = 0; i < ${TAIL - 1}; i++) {
    float f = float(i) / ${TAIL - 1}.;
    d = min(d, cone(p, tail[i], tail[i+1], 3.6 + 2.4 * sin(f * 3.), 3.6 + 2.4 * sin((f + .2) * 3.)));
  }
  return d;
}
vec3 toHead(vec3 p){ p -= hc; return vec3(dot(p, hx), dot(p, hy), dot(p, hz)); }
float dSkull(vec3 q){
  float d = ell(q, vec3(17.6, 15.8, 15.6));
  d = smin(d, cone(q, vec3(0., -6., 10.), vec3(0., -5.6, 18.5), 9.2, 6.7), 5.);
  return smin(d, cone(q, vec3(0., -10., 9.), vec3(0., -9.8 - look.z * 6.5, 17. - look.z * 2.5), 5.2, 4.2), 1.2);
}
float dEar(vec3 q, int s){
  vec3 a = ear[0], b = ear[1], c = ear[2];
  if (s == 1) { a = ear[3]; b = ear[4]; c = ear[5]; }
  float d = smin(cone(q, a, b, 5., 5.8), cone(q, b, c, 5.8, 4.2), 3.);
  // flatten the ear: soft intersection with a slab, front to back
  return -smin(-d, -abs(dot(q - b, vec3(0.,0.,1.)) - (c.z - b.z) * clamp((b.y - q.y) / max(abs(b.y - c.y), 4.), 0., 1.)) + 3.4, 2.5);
}
float dNose(vec3 q){ return ell(q - vec3(0., -2.4, 24.3), vec3(3.9, 2.9, 2.7)); }
float dTongue(vec3 q){
  if (look.w < .03) return 1e3;
  vec3 r = vec3(1., 1.7, 1.);
  return cone(q * r, vec3(0., -8.6, 14.) * r, vec3(0., -9.2 - look.z * 3. - look.w * 4., 19.5 + look.w * 3.5) * r, 3.4, 3.5) / 1.7;
}
float dCollar(vec3 p){
  p -= neckC; float h = dot(p, neckN);
  return length(vec2(length(p - neckN * h) - 10.6, h)) - 1.9;
}
float fur(vec3 p){
  float d = smin(dTrunk(p), dLegs(p), 3.2);
  return smin(d, dTail(p), 2.5);
}
float head(vec3 p){
  float far = length(p - hc) - 38.;
  if (far > 9.) return far;
  vec3 q = toHead(p);
  float d = dSkull(q);
  d = min(d, min(dEar(q, 0), dEar(q, 1)));
  return min(d, min(dNose(q), dTongue(q)));
}
float map(vec3 p){
  float d = min(fur(p), head(p));
  return min(d, min(dCollar(p), length(p - tag) - 2.7));
}

float spot(vec3 q, vec3 c, float r){ return smoothstep(r + .7, r - .7, length(q - c)); }

vec3 faceInk(vec3 q, vec3 col, vec3 ink){
  if (q.z < 1.) return col;
  vec3 u = normalize(q / vec3(17.6, 15.8, 15.6));
  vec2 g = vec2(atan(u.x, u.z), asin(clamp(u.y, -1., 1.))) * 16.;
  float s = g.x < 0. ? -1. : 1., aa = px * .9 + .12;
  vec2 e = vec2(abs(g.x) - 8.2, g.y - 2.6);
  if (kind > .5 && kind < 1.5) col = mix(col, cLight, smoothstep(aa, -aa, length((e - vec2(-.6, 6.4)) * vec2(1., 1.25)) - 2.3));
  if (face.z > .5) {
    float r = length(e), an = atan(e.y, e.x * s) + face.w;
    float w = abs(mod(r - an * .32 + 1., 2.) - 1.) - .48;
    return mix(col, ink, smoothstep(aa, -aa, max(w, r - 4.3)));
  }
  float open = face.x * (1. - face.y);
  if (open > .22) {
    vec2 r = vec2(3.25, 3.9 * open);
    float d = (length(e / r) - 1.) * min(r.x, r.y);
    col = mix(col, ink, smoothstep(aa, -aa, d));
    vec2 l = vec2(look.x * s, look.y) * .9;
    vec2 o = vec2(e.x * s, e.y) - vec2(-1. , 1.35 * open) - vec2(look.x, look.y) * .9;
    col = mix(col, vec3(1.), smoothstep(aa, -aa, length(o) - 1.15 * open) * step(d, .1));
    o = vec2(e.x * s, e.y) - vec2(1.1, -1.5 * open) - vec2(look.x, look.y) * .5;
    return mix(col, vec3(1.), .55 * smoothstep(aa, -aa, length(o) - .55 * open) * step(d, .1));
  }
  float bow = face.y > .5 ? -1. : 1.;
  float y = e.y - bow * (e.x * e.x * .13 - 1.2);
  return mix(col, ink, smoothstep(aa, -aa, max(abs(y) - .72, abs(e.x) - 3.7)));
}

vec3 paint(vec3 p){
  vec3 q = toHead(p);
  vec3 ink = mix(cLine * .35, vec3(.09, .06, .07), .7);
  float dn = dNose(q), dt = dTongue(q), dc = min(dCollar(p), 1e3), dg = length(p - tag) - 2.7;
  float ds = dSkull(q), de = min(dEar(q, 0), dEar(q, 1)), df = fur(p);
  float m = min(min(min(dn, dt), min(dc, dg)), min(min(ds, de), df)) + .02;
  if (dn < m) return mix(vec3(.13, .09, .1), vec3(.5), smoothstep(1.2, .6, length(q - vec3(-1., -.4, 26.2))));
  if (dt < m) return vec3(.95, .47, .5);
  if (dg < m) return vec3(1., .8, .2);
  if (dc < m) return vec3(.86, .2, .18);
  if (de < m && de < ds - .3) return cEar;
  if (ds < m) {
    vec3 col = cFur;
    float muz = smoothstep(1.2, -1.2, length((q - vec3(0., -8.2, 17.)) * vec3(1., 1.05, .75)) - 10.8);
    if (kind < .5) {
      muz = max(muz, smoothstep(.8, -.8, length((vec2(abs(q.x), q.y) - vec2(9.5, -9.)) * vec2(1., 1.1)) - 7.) * step(0., q.z));
      muz = max(muz, smoothstep(.7, -.7, abs(q.x) - 2.1 + max(0., q.y - 4.) * .16) * smoothstep(12.5, 11., q.y) * step(0., q.z));
      col = mix(col, cLight, muz);
    } else if (kind < 1.5) col = mix(col, cLight, muz);
    else col = mix(col, cEar, spot(q, vec3(10., 5., 11.), 9.));
    // mouth: show the inside when open, a smile line when closed
    if (look.z > .12 && q.z > 8. && abs(q.y + 9.6 + look.z * 2.6) < look.z * 2.9 && abs(q.x) < 5.6) return vec3(.42, .1, .13);
    if (q.z > 12.) {
      float w = min(abs(q.x) - .1, 9.) ;
      float l = max(abs(q.x) - .42, max(-8.4 - q.y, q.y + 4.));
      float c = max(abs(q.y + 9. - abs(sin(clamp(abs(q.x), 0., 6.2) * .5)) * -1.1 - .3) - .42, abs(q.x) - 6.2);
      col = mix(col, ink, smoothstep(.35, -.2, min(l, c)));
    }
    return faceInk(q, col, ink);
  }
  // body: back to body space so markings do not slide when the dog turns
  vec3 o = p - body[1];
  vec3 b = vec3(dot(o, bx), dot(o, by), dot(o, bz));
  vec3 col = cFur;
  float paw = 1e3;
  for (int i = 0; i < 4; i++) paw = min(paw, min(length(p - leg[i*4+2]), length(p - leg[i*4+3])));
  float light = smoothstep(7.6, 6.2, paw);
  light = max(light, smoothstep(1., -1., length((b - vec3(0., -1., 11.)) * vec3(1., .75, 1.)) - 9.2));
  if (kind < .5) light = max(light, smoothstep(1., -1., b.y + 8.5 + abs(b.x) * .25));
  if (kind < .5) light = max(light, smoothstep(7.5, 6., length(p - tail[${TAIL - 1}])));
  if (kind > 1.5) {
    col = mix(col, cEar, spot(b, vec3(-6., 8., -14.), 10.));
    col = mix(col, cEar, spot(b, vec3(11., 4., -24.), 7.));
    col = mix(col, cEar, smoothstep(9., 7.5, length(p - tail[1])));
  }
  return mix(col, cLight, light);
}

void main(){
  vec3 R = vec3(1., 0., 0.), U = vec3(0., ${CE.toFixed(6)}, ${(-SE).toFixed(6)}), F = vec3(0., ${(-SE).toFixed(6)}, ${(-CE).toFixed(6)});
  vec2 s = uv * ${HALF}.; s.y += ${MIDY}. * ${CE.toFixed(6)};
  vec3 ro = R * s.x + U * s.y - F * 90.;
  float t = 0., best = 1e3, bt = 0.;
  for (int i = 0; i < 56; i++) {
    float d = map(ro + F * t);
    if (d < best) { best = d; bt = t; }
    if (d < .008 || t > 190.) break;
    t += d * .92;
  }
  const float RIM = 3.1;
  if (best > RIM + px) { gl_FragColor = vec4(0.); return; }
  float edge = smoothstep(RIM + px * .5, RIM - px * .5, best);
  vec3 col = vec3(1.);
  float inside = smoothstep(px, 0., best);
  if (inside > 0.) {
    vec3 p = ro + F * bt; vec2 h = vec2(.12, -.12);
    vec3 n = normalize(h.xyy * map(p + h.xyy) + h.yyx * map(p + h.yyx) + h.yxy * map(p + h.yxy) + h.xxx * map(p + h.xxx));
    vec3 c = paint(p);
    float l = dot(n, normalize(vec3(-.45, .85, .5)));
    c *= mix(vec3(.74, .68, .74), vec3(1.), smoothstep(-.25, .2, l));
    c += .07 * smoothstep(.72, .95, l);
    c = mix(c, cLine, .85 * smoothstep(.34, .16, dot(n, -F)));
    col = mix(col, c, inside);
  }
  gl_FragColor = vec4(col * edge, edge);
}`;

  function createRenderer() {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false });
    if (!gl) return null;
    let U = null;
    function build() {
      const prog = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
        gl.attachShader(prog, s);
      }
      gl.linkProgram(prog); gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(prog, 'a');
      gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      const seen = {};
      U = n => (n in seen ? seen[n] : (seen[n] = gl.getUniformLocation(prog, n)));
    }
    build();
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); U = null; });
    canvas.addEventListener('webglcontextrestored', build);

    function draw(sk, p, yaw, coat, size, spin) {
      if (!U) return canvas;
      if (canvas.width !== size) canvas.width = canvas.height = size;
      const v3 = (n, a) => gl.uniform3fv(U(n), a);
      gl.viewport(0, 0, size, size);
      v3('body', [...sk.hip, ...sk.chest]);
      v3('leg', sk.legs.flatMap(l => [...l.hip, ...l.knee, ...l.paw, ...l.toe]));
      v3('tail', sk.tail.flat());
      v3('ear', sk.ears.flat(2));
      v3('hc', sk.head); v3('hx', sk.ax[0]); v3('hy', sk.ax[1]); v3('hz', sk.ax[2]);
      const neckEnd = add(add(sk.head, sk.ax[1], -6), sk.ax[2], -2);
      const n = unit(sub(neckEnd, sk.chest)), nc = lerp3(sk.chest, neckEnd, 0.62);
      const B = rotor(yaw, p.rootPitch, p.rootRoll), fwd = B(V(0, 0, 1));
      const tagDir = unit(add(fwd, n, -dot(fwd, n)));
      v3('neckC', nc); v3('neckN', n); v3('tag', add(add(nc, tagDir, 12), n, -3));
      v3('bx', B(V(1, 0, 0))); v3('by', B(V(0, 1, 0))); v3('bz', fwd);
      gl.uniform4f(U('face'), p.eye, p.happy, p.dizzy, spin || 0);
      gl.uniform4f(U('look'), clamp(p.lookX, -1, 1), clamp(p.lookY, -1, 1), clamp(p.jaw, 0, 1), clamp(p.tongue, 0, 1));
      v3('cFur', rgb(coat.fur)); v3('cLight', rgb(coat.light)); v3('cEar', rgb(coat.ear)); v3('cLine', rgb(coat.line));
      gl.uniform1f(U('kind'), coat.kind); gl.uniform1f(U('px'), 2 * HALF / size);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return canvas;
    }
    return { draw };
  }

  /* ---------- 4. Moves ---------- */
  const wag = (t, hz, amp) => sin(t * TAU * hz) * amp;
  const blink = t => { const k = t % 3.7; return k < 0.14 ? abs(k - 0.07) / 0.07 : 1; };

  const MOVES = {
    idle: t => pose({
      hipY: 23 + 0.4 * sin(t * 3), chY: 24 + 0.6 * sin(t * 3), hdY: 45 + 0.9 * sin(t * 3 - 0.5),
      tailSide: wag(t, 2.6, 0.45), hipX: wag(t, 2.6, 0.7), eye: blink(t), jaw: 0.35, tongue: 0.7 + 0.1 * sin(t * 14),
    }),
    sit: t => pose({
      hipY: 13.5, hipZ: -8, chY: 26, chZ: 5, hdY: 48 + 0.8 * sin(t * 3), hdZ: 11,
      hdRoll: 0.24 * smooth(1.2, 1.5, t % 6) * (1 - smooth(3.4, 3.7, t % 6)),
      z0: 11, z1: 11, x0: 5.5, x1: -5.5, x2: 11, x3: -11, z2: 2, z3: 2,
      tailUp: 0.35, tailCurl: 1.6, tailSide: wag(t, 1.8, 0.5), eye: blink(t), jaw: 0.4, tongue: 0.8 + 0.15 * sin(t * 15),
    }),
    sleep: t => {
      const b = sin(t * 1.7);
      return pose({
        hipY: 12 + 0.7 * b, hipZ: -10, chY: 12.5 + 0.9 * b, chZ: 7, hdY: 16.5 + 0.5 * b, hdZ: 23, hdX: 3, hdRoll: 0.16, hdYaw: 0.25,
        x0: 12, x1: -10, z0: 20, z1: 22, x2: 13, x3: -13, z2: -2, z3: -3,
        tailUp: 0.15, tailCurl: 0.5, tailSide: 0.75, eye: 0,
        ear: 0.12 * smooth(0.96, 1, sin(t * 0.9)),
      });
    },
    nudge: (t, d) => {
      const k = t / d, push = smooth(0, 0.28, k) * (1 - smooth(0.42, 1, k));
      return pose({ hipZ: -12 + 3 * push, chZ: 10 + 6 * push, chY: 24 - 3 * push, hdZ: 18 + 11 * push, hdY: 45 - 6 * push, hdPitch: 0.12 * push,
        tailSide: wag(t, 5, 0.6), happy: push > 0.3 ? 1 : 0, ear: 0.5 * push });
    },
    bark: (t, d) => {
      const k = (t / d * 2) % 1, on = smooth(0, 0.18, k) * (1 - smooth(0.4, 0.85, k));
      return pose({ rootY: 2.5 * on, chY: 24 + 2 * on, hdY: 46 + 3 * on, hdZ: 18 + 3 * on, hdPitch: -0.38 * on, jaw: on, tongue: 0.25 * on,
        tailUp: 1.3, tailSide: wag(t, 6, 0.4), ear: 0.7 * on });
    },
    jump: (t, d) => {
      const k = t / d, crouch = smooth(0, 0.16, k) * (1 - smooth(0.16, 0.28, k)) + 0.8 * smooth(0.74, 0.82, k) * (1 - smooth(0.84, 1, k));
      const a = clamp((k - 0.22) / 0.55, 0, 1), up = 4 * a * (1 - a);
      return pose({ rootY: 30 * up, rootPitch: a > 0 && a < 1 ? -0.4 * cos(a * PI) : 0,
        hipY: 23 - 7 * crouch, chY: 24 - 8 * crouch, hdY: 45 - 9 * crouch,
        z0: 12 + 7 * up, z1: 12 + 7 * up, y0: 5 * up, y1: 5 * up, z2: -14 - 6 * up, z3: -14 - 6 * up, y2: 3 * up, y3: 3 * up,
        ear: mix(0, 1, smooth(0.45, 0.7, k)) * (1 - smooth(0.84, 1, k)), jaw: up, tongue: up, happy: up > 0.4 ? 1 : 0, tailSide: wag(t, 5, 0.6) });
    },
    dig: t => {
      const a = t * TAU * 4.2, l = sin(a), r = -l;
      return pose({ hipY: 26, chY: 16, chZ: 11, hdY: 26, hdZ: 27, hdPitch: 0.42, hdX: l, 
        z0: 21 + 6 * l, y0: 5 * max(0, cos(a)), z1: 21 + 6 * r, y1: 5 * max(0, -cos(a)), x0: 5, x1: -5, x2: 10, x3: -10,
        chX: l * 0.8, hipX: -l, tailUp: 1.25, tailSide: wag(t, 5, 0.7), ear: 0.3 * abs(l), eye: 1 });
    },
    chase: t => {
      const a = t * TAU * 3.4, f = i => sin(a + (i === 0 || i === 3 ? 0 : PI));
      return pose({ rootRoll: -0.1, hipX: 3, chX: 3, hdX: 12, hdZ: 12, hdY: 38, hdYaw: 1.05, hdPitch: 0.15, 
        z0: 12 + 5 * f(0), z1: 12 + 5 * f(1), z2: -14 + 5 * f(2), z3: -14 + 5 * f(3),
        y0: 4 * max(0, cos(a)), y3: 4 * max(0, cos(a)), y1: 4 * max(0, -cos(a)), y2: 4 * max(0, -cos(a)),
        tailUp: 0.5, tailCurl: 0.6, tailSide: 0.95, jaw: 0.6 + 0.4 * sin(a), tongue: 0.5, ear: 0.55, lookX: 0.7 });
    },
    shake: (t, d) => {
      const e = smooth(0, 0.15, t) * (1 - smooth(d - 0.35, d, t)), a = t * TAU * 6.5;
      return pose({ hipX: 3.5 * e * sin(a - 1.6), chX: 3.5 * e * sin(a - 0.8), hdRoll: 0.75 * e * sin(a), hdY: 45 - 4 * e, hdPitch: 0.15 * e,
        chY: 24 - 2 * e, x0: 9, x1: -9, x2: 9.5, x3: -9.5, earSide: 0.9 * e * sin(a - 0.7), ear: 0.55 * e, tailSide: 1.1 * e * sin(a - 2.4), eye: 1 - e, happy: 0 });
    },
    dizzy: (t, d) => {
      const fall = smooth(0.15, 0.55, t), up = smooth(d - 0.5, d - 0.05, t), k = fall * (1 - up), w = sin(t * 9) * (1 - fall);
      return pose({ rootRoll: 1.95 * k + 0.12 * w, rootY: -1 * k, hdRoll: 0.25 * w - 0.35 * k, hdX: 3 * w, hdPitch: 0.1 * k, hdY: 45 - 5 * k,
        x0: 7.5 + 2 * k, x1: -7.5 + 3 * k, y0: 6 * k + 1.5 * k * sin(t * 8), y1: 7 * k + 1.5 * k * sin(t * 8 + 2), y2: 5 * k + 1.5 * k * sin(t * 8 + 4), y3: 7 * k,
        tailSide: 0.3 * sin(t * 4), dizzy: 1 - up > 0.4 ? 1 : 0, jaw: 0.4 * k, tongue: k, ear: 0.2 * k });
    },
  };
  const LENGTH = { nudge: 0.42, bark: 0.72, jump: 0.72, shake: 1.25, dizzy: 2.7 };

  /* Walk, trot and gallop share one formula with different rhythm and leg order. vel is the velocity in body space. */
  function gait(phase, speed, vel, spin, t) {
    const run = smooth(330, 560, speed), trot = smooth(60, 200, speed);
    const order = [0, 0.5, mix(0.75, 0.5, trot), mix(0.25, 0, trot)];
    const gallop = [0.05, 0.18, 0.55, 0.65];
    const duty = mix(mix(0.62, 0.5, trot), 0.36, run);
    const stride = mix(mix(15, 24, trot), 42, run), lift = mix(mix(4, 7, trot), 10, run);
    const p = pose({ jaw: 0.3 + 0.5 * run, tongue: 0.5 + 0.5 * run, eye: 1 });
    for (let i = 0; i < 4; i++) {
      const bx = STAND['x' + i], bz = STAND['z' + i];
      let dx = vel[0] + spin * bz, dz = vel[1] - spin * bx;
      const m = hypot(dx, dz) || 1; dx /= m; dz /= m;
      let k = phase + mix(order[i], gallop[i], run); k -= Math.floor(k);
      const amt = k < duty ? 0.5 - k / duty : -0.5 + smooth(0, 1, (k - duty) / (1 - duty));
      p['x' + i] = bx * mix(1, 0.8, run) + dx * amt * stride * 0.7;
      p['z' + i] = bz + dz * amt * stride;
      p['y' + i] = k < duty ? 0 : lift * sin(PI * (k - duty) / (1 - duty));
    }
    const a = phase * TAU, b2 = sin(a * 2) * (1 - run), g = sin(a - 0.6);
    p.rootY = run * max(0, 6 * sin(a + 2.4)) + trot * (1 - run) * abs(sin(a)) * 2;
    p.rootPitch = run * 0.16 * sin(a + 0.9);
    p.hipY += b2 * 0.7; p.chY += -b2 * 0.7 - run * 1.5; p.hipX = sin(a) * 1.3 * (1 - run);
    p.hdY += -b2 * 0.6 - run * (7 + 2 * g); p.hdZ += run * 6; p.hdPitch = -0.05 * run;
    p.hipZ += run * 2.5 * g; p.chZ -= run * 1.5 * g;
    p.tailUp = mix(1.05, 0.55, run); p.tailCurl = mix(2.3, 0.9, run); p.tailSide = sin(t * TAU * 2.8) * mix(0.5, 0.25, run);
    p.ear = run * (0.55 + 0.35 * g);
    return { p, rate: 1 / (stride / duty) };
  }

  /* ---------- Sound, synthesised on the spot ---------- */
  function createSound() {
    let ac = null, out = null, on = true;
    const ready = () => {
      if (!on) return false;
      if (!ac) {
        const A = root.AudioContext || root.webkitAudioContext;
        if (!A) return false;
        ac = new A(); out = ac.createGain(); out.gain.value = 1.3; out.connect(ac.destination);
      }
      if (ac.state === 'suspended') ac.resume().catch(() => {});
      return true;
    };
    const env = (g, t, a, d, v) => { g.setValueAtTime(0.0001, t); g.exponentialRampToValueAtTime(v, t + a); g.setTargetAtTime(0.0001, t + a, d / 3.5); };
    const noise = (t, dur, freq, q, v, type = 'bandpass') => {
      const n = ac.createBufferSource(), b = ac.createBuffer(1, Math.ceil(ac.sampleRate * dur), ac.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      n.buffer = b; const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ac.createGain(); env(g.gain, t, 0.008, dur - 0.01, v); n.connect(f).connect(g).connect(out); n.start(t);
    };
    const bark = (t, f0) => {
      const o = ac.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(f0 * 0.75, t); o.frequency.exponentialRampToValueAtTime(f0 * 1.35, t + 0.035); o.frequency.exponentialRampToValueAtTime(f0 * 0.6, t + 0.17);
      const mixer = ac.createGain(); env(mixer.gain, t, 0.012, 0.16, 0.9);
      for (const [f, q, v] of [[720, 4, 1], [1350, 6, 0.7], [2700, 7, 0.3]]) {
        const b = ac.createBiquadFilter(), g = ac.createGain(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.value = v;
        o.connect(b).connect(g).connect(mixer);
      }
      mixer.connect(out); o.start(t); o.stop(t + 0.2); noise(t, 0.09, 1500, 1.2, 0.25);
    };
    const S = {
      bark: t => { bark(t, 430); bark(t + 0.36, 470); },
      nudge: t => noise(t + 0.06, 0.07, 500, 1.5, 0.5),
      dig: t => noise(t, 0.09, 900, 0.8, 0.22),
      shake: t => { for (let i = 0; i < 12; i++) noise(t + i * 0.09, 0.07, 1800 + (i % 2) * 700, 1, 0.14); },
      jump: t => noise(t + 0.55, 0.08, 220, 1, 0.6),
      dizzy: t => {
        const o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle';
        o.frequency.setValueAtTime(900, t); o.frequency.exponentialRampToValueAtTime(260, t + 0.6);
        env(g.gain, t, 0.03, 0.6, 0.25); o.connect(g).connect(out); o.start(t); o.stop(t + 0.7);
      },
      squeak: t => {
        const o = ac.createOscillator(), g = ac.createGain(); o.type = 'square';
        o.frequency.setValueAtTime(900, t); o.frequency.exponentialRampToValueAtTime(1500, t + 0.06); o.frequency.exponentialRampToValueAtTime(1000, t + 0.13);
        env(g.gain, t, 0.01, 0.13, 0.07); o.connect(g).connect(out); o.start(t); o.stop(t + 0.16);
      },
    };
    return {
      play(n) { if (S[n] && ready() && ac.state !== 'closed') S[n](ac.currentTime + 0.01); },
      set on(v) { on = v; }, get on() { return on; },
      close() { if (ac) ac.close(); },
    };
  }

  /* ---------- 5. Control ---------- */
  const NOSE = 45, NOSEY = 41; // how far the nose is from the body centre and from the ground when standing
  const REST = { sit: 3.5, sleep: 9 };

  let shared = null;
  const renderer = () => shared || (shared = createRenderer());

  function start(options) {
    const opt = Object.assign({ coat: 'golden', scale: 1.12, sound: true, toys: false, bones: false, hideCursor: true, zIndex: 2147483000,
      external: false, offset: [0, 0], side: 0, barkText: 'WOOF!' }, options);
    const gfx = renderer();
    if (!gfx) return null; // no WebGL: keep the normal pointer
    const still = root.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
    const sound = createSound(); sound.on = opt.sound;

    const cv = document.createElement('canvas'), g = cv.getContext('2d');
    cv.setAttribute('aria-hidden', 'true');
    cv.style.cssText = `position:fixed;left:0;top:0;pointer-events:none;will-change:transform;z-index:${opt.zIndex}`;
    document.body.appendChild(cv);
    const css = document.createElement('style');
    css.textContent = '@media (any-pointer:fine){html.dog-cursor-on,html.dog-cursor-on *{cursor:none!important}}';
    document.head.appendChild(css);

    let W = 0, H = 0, dpr = 1, cw = 0, ch = 0, cx = NaN, cy = NaN, quality = min(root.devicePixelRatio || 1, 2);
    const resize = () => {
      W = innerWidth; H = innerHeight; dpr = min(root.devicePixelRatio || 1, 2);
      cw = ch = 0; // fit() allocates it again
    };
    /* Cover only what is drawn: repainting the whole screen every frame is slow on large, sharp displays. */
    function fit(o) {
      const S = opt.scale;
      let x0 = o.x - 130 * S, x1 = o.x + 130 * S, y0 = o.y - 160 * S, y1 = o.y + 70 * S;
      const add = (x, y, r) => { x0 = min(x0, x - r); x1 = max(x1, x + r); y0 = min(y0, y - r); y1 = max(y1, y + r); };
      for (const list of [bits, holes, toys]) for (const b of list) add(b.x, b.y, 32);
      if (mouse.seen && !opt.external) add(mouse.x, mouse.y, 6);
      x0 = Math.floor(x0 / 128) * 128; y0 = Math.floor(y0 / 128) * 128; // moving the canvas costs more than drawing in it, so move it rarely
      const w = Math.ceil((x1 - x0 + 1) / 256) * 256, h = Math.ceil((y1 - y0 + 1) / 256) * 256;
      if (w > cw || h > ch || w < cw - 256 || h < ch - 256) { // sizes move in steps, so this is rare
        cw = w; ch = h; cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
        cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
      }
      if (x0 !== cx || y0 !== cy) { cx = x0; cy = y0; cv.style.transform = `translate(${x0}px,${y0}px)`; }
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
      g.setTransform(dpr, 0, 0, dpr, -x0 * dpr, -y0 * dpr);
    }
    resize();

    const mouse = { x: W * 0.5, y: H * 0.45, seen: false, dx: 0, flips: [], dir: 0, run: 0, speed: 0, vx: 0, vy: 0, at: 0 };
    const nose = { x: mouse.x, y: mouse.y };
    let yaw = 0.6, spin = 0, phase = 0, speed = 0, offX = 0, offZ = 0, lastSide = 1;
    let move = 'idle', mt = 0, still_t = 0, clock = 0, loading = false, digUntil = 0, dizzyAgain = 0, want = null;
    let hold = null, shown = null, fade = null, fadeT = 0, moving = false;
    const ear = { v: 0, x: 0, py: 0 };
    const bits = [], holes = [];
    let bubble = 0, coat = COATS[opt.coat] || COATS.golden;
    const toys = [];
    let carry = null;
    const setToys = v => { // true: bone and ball, 'ball': ball only
      toys.length = 0; carry = null;
      if (v === true) toys.push({ kind: 'bone', x: W * 0.68, y: H * 0.56, vx: 0, vy: 0, a: 0.4, r: 15 });
      if (v) toys.push({ kind: 'ball', x: W * 0.32, y: H * 0.6, vx: 0, vy: 0, a: 0, r: 15 });
    };
    setToys(opt.toys);
    const listeners = {};
    const emit = s => { if (listeners.state) listeners.state(s); };
    const tell = (e, toy) => { if (listeners[e]) listeners[e](toy); }; // 'grab' and 'drop' hand over the toy itself: kind, x, y

    function go(name) {
      if (move === name && !LENGTH[name]) return;
      if (shown) { fade = shown; fadeT = 0; }
      move = name; mt = 0; still_t = LENGTH[name] ? 0 : still_t;
      if (name === 'dizzy' || name === 'chase') hold = null;
      if (LENGTH[name]) sound.play(name);
      if (name === 'bark') bubble = 0.8;
      emit(name);
    }
    const busy = () => move === 'dizzy' || move === 'shake' || move === 'jump';

    function trigger(name) {
      if (name === 'dig') { digUntil = clock + 1.6; if (!busy()) go('dig'); }
      else if (name === 'chase') { api.setLoading(true); setTimeout(() => api.setLoading(false), 2600); }
      else if (name === 'sit' || name === 'sleep') want = name; // sit or lie down once the dog has arrived
      else if (MOVES[name] && move !== 'dizzy') go(name);
    }

  /* Shaking: count horizontal direction changes over the last 0.8 seconds. */
    function watchShake(dx, now) {
      const d = Math.sign(dx);
      if (d && d !== mouse.dir) {
        if (mouse.run > 28) mouse.flips.push({ t: now, run: mouse.run });
        mouse.dir = d; mouse.run = 0;
      }
      mouse.run += abs(dx);
      mouse.flips = mouse.flips.filter(f => now - f.t < 800);
      const n = mouse.flips.length;
      if (n < 5 || busy() || now < dizzyAgain) return;
      const path = mouse.flips.reduce((s, f) => s + f.run, 0);
      const hard = n >= 6 && path > 1150;
      if (n >= 7 || hard) { mouse.flips = []; dizzyAgain = now + 1500; go(hard ? 'dizzy' : 'shake'); }
    }

    const on = (t, e, f, o) => { t.addEventListener(e, f, o); off.push(() => t.removeEventListener(e, f, o)); };
    const off = [];
    const lift = e => (e.pointerType === 'touch' ? 60 : 0);
    const moved = e => point(e.clientX, e.clientY - lift(e), e.timeStamp || performance.now());
    function point(x, y, now) {
      x += opt.offset[0]; y += opt.offset[1];
      if (!mouse.seen) { mouse.seen = true; if (opt.hideCursor && !opt.external) document.documentElement.classList.add('dog-cursor-on'); }
      wake();
      const dt = clamp((now - mouse.at) / 1000, 0.004, 0.1);
      mouse.vx = mix(mouse.vx, (x - mouse.x) / dt, 0.4); mouse.vy = mix(mouse.vy, (y - mouse.y) / dt, 0.4);
      watchShake(x - mouse.x, now);
      if (hypot(x - mouse.x, y - mouse.y) > 0.5) { still_t = 0; if (hypot(x - mouse.x, y - mouse.y) > 6) want = null; }
      mouse.x = x; mouse.y = y; mouse.at = now;
    }
    const click = button => { wake(); if (move !== 'dizzy') go(button === 2 ? 'bark' : button === 1 ? 'jump' : 'nudge'); };
    const wheel = () => { wake(); digUntil = clock + 0.35; if (move !== 'dig' && !busy() && !loading) go('dig'); };
    const release = () => {
      if (!carry) return;
      const quick = performance.now() - mouse.at < 90;
      carry.vx = quick ? clamp(mouse.vx, -1500, 1500) * 0.7 : 0; carry.vy = quick ? clamp(mouse.vy, -1500, 1500) * 0.7 : 0;
      carry.free = clock + 0.45; const toy = carry; carry = null; tell('drop', toy);
    };
    on(root, 'resize', resize);
    if (!opt.external) { // external: the host reports the mouse through api.point, api.click and api.wheel
      on(root, 'pointermove', moved, { passive: true });
      on(root, 'pointerdown', e => {
        moved(e);
        const toy = toys.find(t => hypot(t.x - mouse.x, min(abs(t.y - mouse.y), abs(t.y - mouse.y - lift(e)))) < t.r + 22); // a finger may press the toy itself or use the lifted nose
        if (toy && e.button === 0) { carry = toy; if (toy.kind === 'ball') sound.play('squeak'); emit('carry'); tell('grab', toy); return; }
        click(e.button);
      });
      on(root, 'pointerup', release); on(root, 'pointercancel', release);
      on(root, 'mousedown', e => { if (e.button === 1) e.preventDefault(); });
      on(root, 'contextmenu', e => { if (opt.toys) e.preventDefault(); });
      on(root, 'wheel', wheel, { passive: true });
      on(document.documentElement, 'pointerleave', () => { document.documentElement.classList.remove('dog-cursor-on'); mouse.seen = false; release(); });
    }

    function spawn(kind, x, y, vx, vy, life) { if (!still.matches && bits.length < 90) bits.push({ kind, x, y, vx, vy, life, t: 0, s: Math.random() }); }

    function step(dt) {
      clock += dt; mt += dt; bubble = max(0, bubble - dt);
      const S = opt.scale;

      // The nose follows the pointer. After a spin or a fall the body eases back into place.
      const px = nose.x, py = nose.y, k = 1 - exp(-dt / 0.055);
      nose.x += (mouse.x - nose.x) * k; nose.y += (mouse.y - nose.y) * k;
      const vx = (nose.x - px) / dt / S, vz = (nose.y - py) / dt / S / SE * 0.62; // compress depth a little so the legs do not race
      const v = hypot(vx, vz);
      speed += (v - speed) * (1 - exp(-dt / 0.06));
      const pinned = move === 'dizzy' || move === 'chase';

      // The body is a trailer: sideways nose motion turns it, and moving backwards makes it turn around.
      const f = [sin(yaw), cos(yaw)], along = vx * f[0] + vz * f[1], across = vx * f[1] - vz * f[0];
      let turn = 0;
      if (v > 6 && !pinned) {
        if (abs(across) > 0.12 * v) lastSide = Math.sign(across);
        turn = clamp(across / NOSE * 1.5 + (along < 0 ? lastSide * min(9, -along / NOSE * 1.6) : 0), -13, 13);
      } else if (!pinned && still_t > 0.45 && move !== 'dig' && move !== 'sleep') {
        const face = 0.62 * (opt.side || (wrap(yaw) >= 0 ? 1 : -1)), d = wrap(face - yaw);
        turn = clamp(d * 5, -3.4, 3.4); if (abs(d) < 0.03) turn = 0;
      }
      if (move === 'chase') turn = 8.2;
      spin += (turn - spin) * (1 - exp(-dt / (pinned ? 0.12 : 0.045)));
      const oldYaw = yaw;
      yaw = wrap(yaw + spin * dt);
      if (pinned) { // keep the body centre still instead of turning around the nose
        offX += NOSE * (sin(yaw) - sin(oldYaw)); offZ += NOSE * (cos(yaw) - cos(oldYaw));
      } else { const e = exp(-dt / 0.12); offX *= e; offZ *= e; }

      still_t += dt;
      const walkSpeed = max(speed, abs(spin) * 16);
      const was = moving;
      moving = walkSpeed > (moving ? 9 : 16);
      if (moving && (move === 'sit' || move === 'sleep') && speed > 9) go('idle');
      if (LENGTH[move] && mt >= LENGTH[move]) go(loading ? 'chase' : 'idle');
      if (move === 'dig' && clock > digUntil) go('idle');
      if (loading && (move === 'idle' || move === 'sit' || move === 'sleep')) go('chase');
      if (!loading && move === 'chase') go('idle');
      if (move === 'idle' && still_t > REST.sit && !moving && !carry) go('sit');
      if (move === 'sit' && still_t > REST.sleep) go('sleep');

      if (want && move === 'idle' && !moving) { still_t = REST[want]; go(want); want = null; }

      let p;
      if (moving && (move === 'idle' || move === 'nudge' || move === 'bark')) {
        const c = cos(yaw), s = sin(yaw), w = gait(phase, walkSpeed, [vx * c - vz * s, vx * s + vz * c], spin, clock);
        phase = (phase + dt * min(5.2, max(1.2, walkSpeed * w.rate))) % 1; p = w.p;
        if (move !== 'idle') { // acting while running: add the move's head and chest to the gait
          const a = MOVES[move](mt, LENGTH[move]);
          for (const n of ['chY', 'chZ', 'hdY', 'hdZ', 'hdPitch', 'ear']) p[n] += a[n] - STAND[n];
          p.jaw = max(p.jaw, a.jaw); p.happy = a.happy;
        }
      } else p = MOVES[move](mt, LENGTH[move]);
      if (was !== moving && shown && !fade) { fade = shown; fadeT = 0; }

      // The head leads into turns, and the jaw closes around whatever it carries.
      if (move === 'idle') { p.hdYaw += clamp(spin * 0.07, -0.55, 0.55); p.hdRoll -= clamp(spin * 0.02, -0.15, 0.15); p.lookX += clamp(spin * 0.2, -1, 1); }
      if (carry) { p.jaw = 0.3; p.tongue = 0; p.hdPitch -= 0.08; if (!moving) p.hdRoll += 0.28 * sin(clock * 15) * smooth(0.7, 0.9, sin(clock * 1.6)); }

      if (fade) { // changing moves: blend from the pose on screen to the new one
        fadeT += dt; const T = move === 'sit' || move === 'sleep' ? 0.45 : 0.13, a = smooth(0, T, fadeT);
        for (const n of KEYS) if (n !== 'dizzy' && n !== 'happy') p[n] = mix(fade[n], p[n], a);
        if (a >= 1) fade = null;
      }

      // Floppy ears are springs: when the head drops, the ears fly up.
      const hy = p.hdY + p.rootY, vy = clamp((hy - ear.py) / dt, -260, 260); ear.py = hy;
      ear.v += ((-vy * 0.006 - ear.x) * 420 - ear.v * 17) * dt; ear.x = clamp(ear.x + ear.v * dt, -0.6, 1);
      shown = Object.assign({}, p); p.ear += ear.x; 

      // Particles
      const o = origin();
      if (move === 'dig' && Math.random() < dt * 42) {
        const b = [o.x + sin(yaw) * 24 * S, o.y + cos(yaw) * 24 * SE * S], back = [o.x - sin(yaw) * 26 * S, o.y - cos(yaw) * 26 * SE * S];
        const a = yaw + PI + (Math.random() - 0.5) * 0.9, q = 90 + Math.random() * 90;
        spawn('dirt', back[0], back[1], sin(a) * q, cos(a) * q * SE - 130 - Math.random() * 90, 0.75);
        const h = holes[holes.length - 1];
        if (h && hypot(h.x - b[0], h.y - b[1]) < 26) { h.r = min(20, h.r + 0.5); h.t = 0; } else holes.push({ x: b[0], y: b[1], r: 6, t: 0 });
        if (Math.random() < 0.3) sound.play('dig');
      }
      if (move === 'shake' && mt > 0.1 && mt < 1 && Math.random() < dt * 60) {
        const a = Math.random() * TAU; spawn('drop', o.x + cos(a) * 42 * S, o.y - (32 - sin(a) * 34) * S, cos(a) * 170, sin(a) * 90 - 90, 0.5);
      }
      if (move === 'shake' && mt - dt < 1.1 && mt >= 1.1) for (let i = 0; i < 3; i++) spawn('heart', o.x + (i - 1) * 18, o.y - 62 * S, (i - 1) * 12, -34 - i * 6, 1.1);
      if (move === 'sleep' && mt > 0.6 && Math.floor(mt / 1.1) !== Math.floor((mt - dt) / 1.1)) spawn('zzz', o.x + 22 * S, o.y - 34 * S, 11, -20, 2.2);
      if (move === 'nudge' && mt - dt < 0.12 && mt >= 0.12) spawn('hit', nose.x, nose.y, 0, 0, 0.25);
      for (let i = bits.length; i--;) {
        const b = bits[i]; b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.kind === 'dirt') b.vy += 620 * dt; if (b.kind === 'drop') b.vy += 420 * dt;
        if (b.t > b.life) bits.splice(i, 1);
      }
      for (let i = holes.length; i--;) if ((holes[i].t += dt) > 6) holes.splice(i, 1);

      for (const t of toys) stepToy(t, dt);
      return p;
    }

    function stepToy(t, dt) {
      if (t === carry) { t.x = nose.x; t.y = nose.y + 4; return; }
      const drag = exp(-dt * (t.kind === 'ball' ? 1.1 : 3.2));
      t.vx *= drag; t.vy *= drag; t.x += t.vx * dt; t.y += t.vy * dt;
      t.a += (t.kind === 'ball' ? t.vx / t.r : t.vx * 0.012) * dt;
      if (t.x < t.r) { t.x = t.r; t.vx = abs(t.vx) * 0.75; } if (t.x > W - t.r) { t.x = W - t.r; t.vx = -abs(t.vx) * 0.75; }
      const top = opt.top || 0, bottom = H - (opt.bottom || 0);
      if (t.y < top + t.r) { t.y = top + t.r; t.vy = abs(t.vy) * 0.75; } if (t.y > bottom - t.r) { t.y = bottom - t.r; t.vy = -abs(t.vy) * 0.75; }
      if (t.kind !== 'ball' || clock < (t.free || 0)) return;
      const dx = t.x - nose.x, dy = t.y - nose.y, d = hypot(dx, dy), R = t.r + 9;
      if (d < R && d > 0.01) { // the nose pushes the ball
        const push = max(60, min(900, speed * 0.75)) * (move === 'nudge' ? 2.2 : 1);
        t.vx = dx / d * push; t.vy = dy / d * push; t.x = nose.x + dx / d * R; t.y = nose.y + dy / d * R;
      }
    }

  /* The dog's origin (mid body, on the ground), worked back from the nose position. */
    function origin() {
      const S = opt.scale;
      return { x: nose.x + (offX - sin(yaw) * NOSE) * S, y: nose.y + ((offZ - cos(yaw) * NOSE) * SE + NOSEY * CE) * S };
    }

    function drawToy(t, sk, o) {
      g.save(); g.lineJoin = g.lineCap = 'round';
      let half = 13;
      if (t === carry) {
        const m = project(sk.headPt([0, -8.5, 20])), r = sk.ax[0];
        g.translate(o.x + m.x * opt.scale, o.y + m.y * opt.scale);
        const ux = r[0], uy = r[2] * SE - r[1] * CE;
        if (t.kind === 'bone') { g.rotate(atan2(uy, ux)); half = max(6, 15 * hypot(ux, uy)); }
      } else {
        g.fillStyle = 'rgba(20,40,10,.2)'; g.beginPath(); g.ellipse(t.x + 2, t.y + t.r * 0.72, t.r * 1.05, t.r * 0.38, 0, 0, TAU); g.fill();
        g.translate(t.x, t.y); g.rotate(t.a);
      }
      if (t.kind === 'bone') {
        const path = () => { g.beginPath(); g.rect(-half, -3.6, half * 2, 7.2); for (const s of [-1, 1]) for (const q of [-1, 1]) { g.moveTo(s * half + 5, q * 4); g.arc(s * half, q * 4, 5, 0, TAU); } };
        path(); g.strokeStyle = '#fff'; g.lineWidth = 9; g.stroke(); g.strokeStyle = '#a98a5c'; g.lineWidth = 3; g.stroke(); g.fillStyle = '#fff3d9'; g.fill();
      } else {
        const r = t === carry ? 11 : t.r;
        g.beginPath(); g.arc(0, 0, r + 3, 0, TAU); g.fillStyle = '#fff'; g.fill();
        g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fillStyle = '#e2463b'; g.fill(); g.clip();
        g.strokeStyle = '#ffd84d'; g.lineWidth = 5; g.beginPath(); g.moveTo(-r, 0); g.quadraticCurveTo(0, r * 0.5, r, 0); g.stroke();
        g.rotate(-t.a); g.fillStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.arc(-r * 0.35, -r * 0.4, r * 0.22, 0, TAU); g.fill();
      }
      g.restore();
    }

    function drawBits() {
      for (const b of bits) {
        const k = b.t / b.life; g.save(); g.translate(b.x, b.y); g.globalAlpha = 1 - smooth(0.65, 1, k); g.lineCap = g.lineJoin = 'round';
        if (b.kind === 'dirt') { g.fillStyle = b.s > 0.5 ? '#6b4423' : '#8a5a30'; g.beginPath(); g.arc(0, 0, 2 + b.s * 2.6, 0, TAU); g.fill(); }
        if (b.kind === 'drop') { g.strokeStyle = '#fff'; g.lineWidth = 5.5; const l = hypot(b.vx, b.vy) || 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(-b.vx / l * 7, -b.vy / l * 7); g.stroke(); g.strokeStyle = '#3aa0e0'; g.lineWidth = 3; g.stroke(); }
        if (b.kind === 'heart') { const s = 5 * smooth(0, 0.2, k); g.scale(s, s); g.beginPath(); g.moveTo(0, 1.1); g.bezierCurveTo(-2.2, -0.4, -1, -1.7, 0, -0.6); g.bezierCurveTo(1, -1.7, 2.2, -0.4, 0, 1.1); g.strokeStyle = '#fff'; g.lineWidth = 0.9; g.stroke(); g.fillStyle = '#e8434f'; g.fill(); }
        if (b.kind === 'zzz') { const s = 3 + 4.5 * k; g.translate(sin(b.t * 3) * 3, 0); g.beginPath(); g.moveTo(-s, -s); g.lineTo(s, -s); g.lineTo(-s, s); g.lineTo(s, s); g.strokeStyle = '#fff'; g.lineWidth = 6; g.stroke(); g.strokeStyle = '#23402a'; g.lineWidth = 2.4; g.stroke(); }
        if (b.kind === 'hit') for (const w of [[6, '#fff'], [2.6, '#23402a']]) { g.strokeStyle = w[1]; g.lineWidth = w[0]; g.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3, r = 15 + k * 12; g.moveTo(cos(a) * r, sin(a) * r); g.lineTo(cos(a) * (r + 6), sin(a) * (r + 6)); } g.stroke(); }
        g.restore();
      }
    }

    function drawBubble(sk, o) {
      if (bubble <= 0) return;
      const S = opt.scale, h = project(sk.head), k = smooth(0, 0.12, 0.8 - bubble) * smooth(0, 0.12, bubble);
      const x = clamp(o.x + h.x * S, 48, W - 48), y = max(26, o.y + (h.y - 44) * S);
      g.save(); g.translate(x, y); g.scale(k, k); g.rotate(-0.06);
      g.beginPath(); g.moveTo(-6, 12); g.lineTo(2, 27); g.lineTo(10, 11); g.closePath(); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = '#23402a'; g.lineWidth = 2.5; g.stroke();
      g.beginPath(); g.ellipse(0, 0, 39, 17, 0, 0, TAU); g.fill(); g.stroke();
      g.fillRect(-4, 9, 12, 5); g.fillStyle = '#23402a'; g.font = '800 18px "Baloo 2",system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(opt.barkText, 0, 1);
      g.restore();
    }

    function drawStars(sk, o) {
      if (move !== 'dizzy') return;
      const h = project(sk.head), S = opt.scale, a0 = smooth(0.3, 0.6, mt) * (1 - smooth(2.1, 2.4, mt));
      for (let i = 0; i < 4; i++) {
        const a = mt * 4 + i / 4 * TAU; g.save(); g.globalAlpha = a0; g.translate(o.x + (h.x + cos(a) * 27) * S, o.y + (h.y - 20 + sin(a) * 9) * S);
        g.beginPath(); for (let j = 0; j < 10; j++) { const r = j % 2 ? 2.6 : 6, b = j / 10 * TAU - PI / 2; g.lineTo(cos(b) * r, sin(b) * r); } g.closePath();
        g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.lineWidth = 4; g.stroke(); g.fillStyle = '#ffc928'; g.fill(); g.restore();
      }
    }

    function drawBones(sk, o) {
      const S = opt.scale, line = (pts, c) => {
        const q = pts.map(project); g.strokeStyle = g.fillStyle = c; g.lineWidth = 2; g.beginPath();
        q.forEach((p, i) => (i ? g.lineTo : g.moveTo).call(g, o.x + p.x * S, o.y + p.y * S)); g.stroke();
        for (const p of q) { g.beginPath(); g.arc(o.x + p.x * S, o.y + p.y * S, 2.8, 0, TAU); g.fillStyle = '#fff'; g.fill(); g.stroke(); }
      };
      sk.legs.forEach((l, i) => line([i < 2 ? sk.chest : sk.hip, l.hip, l.knee, l.paw, l.toe], i % 2 ? '#d6336c' : '#1971c2'));
      line([sk.hip, ...sk.tail], '#7048e8'); line([sk.hip, sk.chest, sk.head, sk.headPt([0, -5, 24])], '#111');
      for (const e of sk.ears) line([sk.head, ...e.map(sk.headPt)], '#0b7285');
    }

    function render(p) {
      const S = opt.scale, o = origin(), sk = skeleton(p, yaw);
      fit(o);
      for (const h of holes) { g.globalAlpha = 1 - smooth(4, 6, h.t); g.fillStyle = '#7d5229'; g.beginPath(); g.ellipse(h.x, h.y, h.r * 1.25, h.r * 0.62, 0, 0, TAU); g.fill(); g.fillStyle = '#4f3115'; g.beginPath(); g.ellipse(h.x, h.y + 1, h.r * 0.85, h.r * 0.38, 0, 0, TAU); g.fill(); } g.globalAlpha = 1;
      for (const t of toys) if (t !== carry && t.y <= o.y) drawToy(t, sk, o);
      const away = cos(yaw + p.hdYaw) < -0.15;
      if (carry && away) drawToy(carry, sk, o);
      // shadow: shrinks during a jump
      const air = 1 - 0.4 * smooth(0, 30, p.rootY), hs = project([...sk.hip.slice(0, 1), 0, sk.hip[2]]), cs = project([sk.chest[0], 0, sk.chest[2]]);
      g.lineCap = 'round';
      for (const [w, a] of [[32, 0.07], [26, 0.09], [20, 0.1]]) { g.strokeStyle = `rgba(15,35,10,${a})`; g.lineWidth = w * S * air; g.beginPath(); g.moveTo(o.x + (hs.x + 4) * S, o.y + (hs.y + 2) * S); g.lineTo(o.x + (cs.x + 4.1) * S, o.y + (cs.y + 2) * S); g.stroke(); }
      const size = Math.round(HALF * 2 * S * quality), box = HALF * 2 * S;
      g.drawImage(gfx.draw(sk, p, yaw, coat, size, clock * 7), o.x - box / 2, o.y - box / 2 - MIDY * CE * S, box, box);
      if (opt.bones) drawBones(sk, o);
      if (carry && !away) drawToy(carry, sk, o);
      for (const t of toys) if (t !== carry && t.y > o.y) drawToy(t, sk, o);
      drawStars(sk, o); drawBits(); drawBubble(sk, o);
      // a small dot marks the exact click point until the nose gets there
      const gap = hypot(mouse.x - nose.x, mouse.y - nose.y), da = move === 'chase' || move === 'dizzy' ? 1 : smooth(8, 24, gap);
      if (da > 0.02 && mouse.seen && !opt.external) { g.globalAlpha = da; g.beginPath(); g.arc(mouse.x, mouse.y, 4.5, 0, TAU); g.fillStyle = '#fff'; g.fill(); g.beginPath(); g.arc(mouse.x, mouse.y, 2.6, 0, TAU); g.fillStyle = '#23402a'; g.fill(); g.globalAlpha = 1; }
    }

    let raf = 0, nap = 0, last = 0, slow = 0, skip = 0;
    const next = () => { nap = 0; raf = requestAnimationFrame(frame); };
    const wake = () => { if (nap) { clearTimeout(nap); next(); } };
    function frame(now) {
      const rest = still_t < 0.1 ? 0 : move === 'sleep' ? 90 : move === 'sit' ? 25 : 0; // draw less often at rest to save power
      raf = 0; if (rest) nap = setTimeout(next, rest); else next();
      if (now - last < 12) return; // at most about 60 frames a second, also on 120 Hz displays
      const dt = min(0.1, (now - last) / 1000);
      last = now; if (dt <= 0) return;
      if (move !== 'sleep' && move !== 'sit' && ++skip > 30) { slow = mix(slow, dt, 0.05); if (slow > 0.024 && quality > 0.8) { quality = max(0.75, quality * 0.8); slow = 0.016; skip = 0; } }
      tick(dt);
    }
    function tick(dt) { const n = Math.ceil(dt / 0.017); let p; for (let i = 0; i < n; i++) p = step(dt / n); render(p); }

    const api = {
      trigger, on(e, f) { listeners[e] = f; return api; },
      setCoat(c) { if (COATS[c]) coat = COATS[c]; }, setSound(v) { sound.on = !!v; }, setBones(v) { opt.bones = !!v; },
      setLoading(v) { loading = !!v; }, setScale(v) { if (v > 0) opt.scale = v; }, setToys, setBark(v) { opt.barkText = v; },
      point(x, y) { point(x, y, performance.now()); }, click, wheel,
      moveTo(x, y) { mouse.x = nose.x = x + opt.offset[0]; mouse.y = nose.y = y + opt.offset[1]; still_t = 0; }, bounds(top, bottom) { opt.top = top; opt.bottom = bottom; },
      get toys() { return toys; }, get state() { return moving && move === 'idle' ? 'walk' : move; },
      pause() { cancelAnimationFrame(raf); clearTimeout(nap); raf = nap = 0; }, resume() { api.pause(); last = performance.now(); next(); }, tick,
      stop() { api.pause(); off.forEach(f => f()); cv.remove(); css.remove(); sound.close(); document.documentElement.classList.remove('dog-cursor-on'); },
    };
    api.resume();
    return api;
  }

  /* Draw one still pose into another canvas, for thumbnails. */
  function portrait(canvas, o) {
    const gfx = renderer(); if (!gfx) return false;
    const { move = 'idle', t = 0, yaw = 0.62, coat = 'golden', zoom = 1 } = o || {};
    const p = move === 'walk' || move === 'run' ? gait(t, move === 'run' ? 700 : 120, [0, 1], 0, t).p : MOVES[move](t, LENGTH[move]);
    const w = canvas.width, h = canvas.height, s = Math.round(min(w, h) * 1.5 * zoom), c = canvas.getContext('2d');
    c.clearRect(0, 0, w, h);
    c.drawImage(gfx.draw(skeleton(p, yaw), p, yaw, COATS[coat], s, 0), (w - s) / 2, (h - s) / 2 + (o && o.dy || 0) * h);
    return true;
  }

  root.DogCursor = { start, portrait, coats: COATS, moves: Object.keys(MOVES) };
})(typeof window !== 'undefined' ? window : globalThis);
