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
    goose: { pet: 'goose', name: 'Goose', fur: '#fdfbf4', light: '#ffffff', ear: '#e3e1d8', tip: '#cfccc2', beak: '#ff9a2e', leg: '#f58a1f', line: '#8b8577', kind: 0 },
    parrot: { pet: 'parrot', name: 'Red parrot', fur: '#e5392f', light: '#fff4e6', ear: '#ffc62b', tip: '#2b6fd6', beak: '#f6e7cb', leg: '#6b6265', line: '#7d1717', kind: 1 },
    blueparrot: { pet: 'parrot', name: 'Blue parrot', fur: '#2f8fe0', light: '#fffaf0', ear: '#ffc21f', tip: '#1d4fae', beak: '#3a3436', leg: '#6b6265', line: '#123a72', kind: 2 },
  };
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

  const VERT = 'attribute vec2 a;varying vec2 uv;void main(){uv=a;gl_Position=vec4(a,0.,1.);}';
  /* Shared by all pets: inputs, shape helpers and eyes. Each pet adds map() for its shape and paint() for its colours. */
  const FRAG_TOP = `
precision highp float;
varying vec2 uv;
uniform vec3 hc, hx, hy, hz;
uniform vec4 face;   // eyes open, smile, dizzy, spiral phase
uniform vec4 look;   // look x, look y, jaw, tongue
uniform vec3 cFur, cLight, cEar, cLine;
uniform float kind, px;
uniform vec3 bx, by, bz; // body axes, so markings stick to the body

float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float cone(vec3 p, vec3 a, vec3 b, float r1, float r2){
  vec3 d = b - a; float t = clamp(dot(p - a, d) / max(dot(d, d), .001), 0., 1.);
  return length(p - a - d * t) - mix(r1, r2, t);
}
float ell(vec3 p, vec3 r){ float k0 = length(p / r), k1 = length(p / (r * r)); return k0 * (k0 - 1.) / max(k1, .0001); }
vec3 toHead(vec3 p){ p -= hc; return vec3(dot(p, hx), dot(p, hy), dot(p, hz)); }
/* Eyes, painted on a head of radii r. at: eye position across and up, scale: eye size. */
vec3 faceInk(vec3 q, vec3 col, vec3 ink, vec3 r, vec2 at, float scale){
  if (q.z < 1.) return col;
  vec3 u = normalize(q / r);
  vec2 g = vec2(atan(u.x, u.z), asin(clamp(u.y, -1., 1.))) * (r.y + .2);
  float s = g.x < 0. ? -1. : 1., aa = (px * .9 + .12) / scale;
  vec2 e = vec2(abs(g.x) - at.x, g.y - at.y) / scale;
  if (face.z > .5) {
    float l = length(e), an = atan(e.y, e.x * s) + face.w;
    float w = abs(mod(l - an * .32 + 1., 2.) - 1.) - .48;
    return mix(col, ink, smoothstep(aa, -aa, max(w, l - 4.3)));
  }
  float open = face.x * (1. - face.y);
  if (open > .22) {
    vec2 s2 = vec2(3.25, 3.9 * open);
    float d = (length(e / s2) - 1.) * min(s2.x, s2.y);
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
`;

  const FRAG_DOG = `
uniform vec3 body[2];
uniform vec3 leg[16];
uniform vec3 tail[${TAIL}];
uniform vec3 ear[6];
uniform vec3 neckC, neckN, tag;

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
    if (kind > .5 && kind < 1.5 && q.z > 1.) { // tan eyebrows
      vec3 u = normalize(q / vec3(17.6, 15.8, 15.6)); vec2 g = vec2(atan(abs(u.x), u.z), asin(clamp(u.y, -1., 1.))) * 16.;
      col = mix(col, cLight, smoothstep(px, -px, length((g - vec2(7.6, 9.)) * vec2(1., 1.25)) - 2.3));
    }
    return faceInk(q, col, ink, vec3(17.6, 15.8, 15.6), vec2(8.2, 2.6), 1.);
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
`;

  /* Goose and parrots. kind 0 is the goose. */
  const FRAG_BIRD = `
uniform vec3 bc, bodyR, nk[3], lg[6], rx, ry, rz, tl[2], toe;
uniform vec3 wg[12]; // per wing: centre, direction and normal of the inner half, then of the outer half
uniform vec3 wr;     // half length of the wing halves and the wing's half width
uniform vec3 cBeak, cLeg, cTip;

float plate(vec3 p, vec3 c, vec3 u, vec3 n, vec3 r){ p -= c; return ell(vec3(dot(p, u), dot(p, cross(n, u)), dot(p, n)), r); }
float dWing(vec3 p){
  float d = 1e3;
  for (int i = 0; i < 2; i++)
    d = min(d, smin(plate(p, wg[i*6], wg[i*6+1], wg[i*6+2], vec3(wr.x, wr.z, 3.)), plate(p, wg[i*6+3], wg[i*6+4], wg[i*6+5], vec3(wr.y, wr.z * .78, 2.3)), 2.));
  return d;
}
float dTailB(vec3 p){
  // flat along the body's up axis
  vec3 a = tl[0], b = tl[1], n = normalize(cross(b - a, bx));
  p += n * dot(p - a, n) * .9;
  return (kind < .5 ? cone(p, a, b, 8., 3.) : cone(p, a, b, 5.4, 3.2)) / 1.9;
}
float dBodyB(vec3 p){
  vec3 o = p - bc, b = vec3(dot(o, bx), dot(o, by), dot(o, bz));
  float d = ell(b, bodyR);
  if (kind < .5) return smin(smin(d, cone(p, nk[0], nk[1], 8.6, 5.7), 9.), cone(p, nk[1], nk[2], 5.7, 5.1), 3.);
  return smin(d, cone(p, nk[0], nk[2], 10., 10.), 6.);
}
float dLegB(vec3 p){
  float d = 1e3;
  for (int i = 0; i < 2; i++) {
    vec3 o = p - lg[i*3+2]; o = vec3(dot(o, rx), dot(o, ry), dot(o, rz) - 2.6);
    d = min(d, smin(min(cone(p, lg[i*3], lg[i*3+1], 3., 2.), cone(p, lg[i*3+1], lg[i*3+2], 2., 1.9)), ell(o, toe), 1.5));
  }
  return d;
}
float dSkullB(vec3 q){
  if (kind < .5) return ell(q, vec3(10.2, 9.8, 11.));
  float d = ell(q, vec3(15.4, 14.6, 14.6));
  return smin(d, cone(q, vec3(0., 12., -4.), vec3(0., 17. + look.w * 5., -11. + look.w * 5.), 3.6, 1.6), 3.);
}
float dBeakTop(vec3 q){
  if (kind < .5) { q.y = (q.y + 2.) * 1.45; return cone(q, vec3(0., 0., 8.), vec3(0., -2.6, 17.6), 6.6, 3.5) / 1.45; }
  return smin(cone(q, vec3(0., 0., 11.), vec3(0., -2.2, 18.), 6.4, 4.6), cone(q, vec3(0., -2.2, 18.), vec3(0., -9.4, 19.4), 4.6, 1.3), 2.);
}
float dBeakLow(vec3 q){
  float j = look.z;
  if (kind < .5) { q.y *= 1.5; return cone(q, vec3(0., -7.4, 7.), vec3(0., -8.2 - j * 11., 15.4 - j * 2.), 4.4, 2.5) / 1.5; }
  return cone(q, vec3(0., -6., 11.), vec3(0., -7.6 - j * 6., 15.6 - j * 1.), 4., 2.4);
}
float map(vec3 p){
  float d = min(min(smin(dBodyB(p), dTailB(p), kind < .5 ? 6. : 2.), dWing(p)), dLegB(p));
  float far = length(p - hc) - 30.;
  if (far > 9.) return min(d, far);
  vec3 q = toHead(p);
  return min(d, min(dSkullB(q), min(dBeakTop(q), dBeakLow(q))));
}
vec3 paint(vec3 p){
  vec3 q = toHead(p), ink = mix(cLine * .3, vec3(.09, .06, .07), .75);
  float ds = dSkullB(q), dt = dBeakTop(q), dl = dBeakLow(q), dw = dWing(p), dg = dLegB(p), db = dBodyB(p), da = dTailB(p);
  float m = min(min(min(ds, dt), min(dl, dw)), min(dg, min(db, da))) + .02;
  if (dt < m) {
    vec3 c = cBeak;
    if (kind < .5) c = mix(c, ink, smoothstep(.95, .6, length((vec2(abs(q.x), q.z) - vec2(2.2, 13.)) * vec2(1.3, .7))) * step(-2., q.y));
    else if (kind < 1.5) c = mix(c, vec3(.23, .2, .21), smoothstep(-6., -7.4, q.y));
    return c;
  }
  if (dl < m) return kind < .5 ? mix(cBeak * .86, vec3(.75, .22, .2), smoothstep(-6., -5.2, q.y) * step(.15, look.z)) : vec3(.23, .2, .21);
  if (dg < m) return cLeg;
  if (ds < m) {
    vec3 col = cFur;
    if (kind > .5) { // bare white cheeks around the eyes, with a few fine lines
      vec2 c = vec2(abs(q.x) - 9.4, q.y + .6);
      float patch_ = smoothstep(.5, -.5, length(c * vec2(1., .92)) - 7.) * step(0., q.z);
      col = mix(col, cLight, patch_);
      if (kind > 1.5) col = mix(col, vec3(.35, .74, .33), smoothstep(6.6, 8.4, q.y + q.z * .12) * smoothstep(2., 6., q.z));
      float w = abs(mod(q.y + 20. + abs(q.x) * .25, 2.2) - 1.1);
      col = mix(col, cFur, .8 * smoothstep(.42, .2, w) * patch_ * smoothstep(-3.6, -4.4, q.y));
      return faceInk(q, col, ink, vec3(15.4, 14.6, 14.6), vec2(8.6, 2.2), .86);
    }
    return faceInk(q, col, ink, vec3(10.2, 9.8, 11.), vec2(6.6, 2.), .7);
  }
  vec3 o = p - bc, b = vec3(dot(o, bx), dot(o, by), dot(o, bz));
  if (dw < m) { // bands run from shoulder to tip
    float t = 1e3, d0 = 1e3;
    for (int i = 0; i < 2; i++) {
      float a = plate(p, wg[i*6], wg[i*6+1], wg[i*6+2], vec3(wr.x, wr.z, 3.)), c = plate(p, wg[i*6+3], wg[i*6+4], wg[i*6+5], vec3(wr.y, wr.z * .78, 2.3));
      if (min(a, c) < d0) { d0 = min(a, c); t = a < c ? dot(p - wg[i*6], wg[i*6+1]) / wr.x : 1.1 + dot(p - wg[i*6+3], wg[i*6+4]) / wr.y; }
    }
    if (kind < .5) return mix(mix(cFur, cEar, smoothstep(.55, .75, t)), cTip, smoothstep(1.45, 1.6, t));
    if (kind < 1.5) return mix(mix(cFur, cEar, smoothstep(.2, .34, t)), cTip, smoothstep(.95, 1.1, t));
    return mix(cFur, cTip, smoothstep(.6, .8, t));
  }
  if (da < db) { float t = clamp(dot(p - tl[0], tl[1] - tl[0]) / max(dot(tl[1] - tl[0], tl[1] - tl[0]), .01), 0., 1.); return kind < .5 ? cFur : mix(cFur, cTip, smoothstep(.5, .62, t)); }
  if (kind > 1.5) return mix(cFur, cEar, smoothstep(.8, -.8, 1.5 - b.z + abs(b.x) * .35) * smoothstep(-1., 1., 1e2));
  return cFur;
}`;

  const FRAG_MAIN = `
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
    const programs = {};
    function build(pet) {
      const prog = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG_TOP + pet.shader + FRAG_MAIN]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
        gl.attachShader(prog, s);
      }
      gl.bindAttribLocation(prog, 0, 'a'); gl.linkProgram(prog);
      const seen = {};
      return { prog, U: n => (n in seen ? seen[n] : (seen[n] = gl.getUniformLocation(prog, n))) };
    }
    function setup() {
      for (const k in programs) delete programs[k];
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    }
    setup();
    canvas.addEventListener('webglcontextlost', e => e.preventDefault());
    canvas.addEventListener('webglcontextrestored', setup);

    function draw(sk, p, yaw, coat, size, spin) {
      if (gl.isContextLost()) return canvas;
      if (canvas.width !== size) canvas.width = canvas.height = size;
      const name = coat.pet || 'dog', { prog, U } = programs[name] || (programs[name] = build(PETS[name]));
      const v3 = (n, a) => gl.uniform3fv(U(n), a);
      gl.useProgram(prog); gl.viewport(0, 0, size, size);
      v3('hc', sk.head); v3('hx', sk.ax[0]); v3('hy', sk.ax[1]); v3('hz', sk.ax[2]);
      PETS[name].shape(v3, sk, p, yaw, coat, (n, a) => gl.uniform4fv(U(n), a));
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

  /* ---------- Birds: two legs, wings, a neck and a beak ---------- */
  const birdStand = o => Object.assign({
    rootY: 0, rootPitch: 0, rootRoll: 0,
    bX: 0, bY: 23, bZ: -4, bPitch: -0.18,          // body centre and tilt, negative is chest up
    hdX: 0, hdY: 65, hdZ: 14, hdYaw: 0, hdPitch: 0, hdRoll: 0, neck: 5, // neck: how far it curves back
    x0: 5.5, y0: 0, z0: 0, x1: -5.5, y1: 0, z1: 0,  // feet: left, right
    wing: 0, flap: 0, tip: 0,                       // wings: 0 folded to 1 spread, angle up, extra angle of the outer half
    tailUp: 0.45, tailSide: 0,
    ear: 0, eye: 1, happy: 0, dizzy: 0, lookX: 0, lookY: 0, jaw: 0, tongue: 0, // tongue lifts the parrot's crest
  }, o);
  const GOOSE = birdStand(), PARROT = birdStand({ bY: 21, bZ: -3, bPitch: -0.62, hdY: 43, hdZ: 4, neck: 0, x0: 5, x1: -5, z0: 1, z1: 1, tailUp: -0.05 });
  const SIZES = {
    goose: { body: [14, 13, 21.5], neck: [0, 6, 13], hip: [5.5, -7, 0], leg: 8.5, wing: [10, 11, 8.6], at: [11.5, 4, 8], tail: [[0, 3, -14], 15], toe: [5, 1.7, 6] },
    parrot: { body: [12, 11.5, 15.5], neck: [0, 1, 9], hip: [4.5, -7, -1], leg: 7, wing: [9.5, 12, 7.2], at: [10.5, 2.5, 7], tail: [[0, 0, -12], 27], toe: [3.2, 1.9, 5] },
  };

  const birdSkeleton = D => (p, yaw) => {
    const R = rotor(yaw, p.rootPitch, p.rootRoll), B = rotor(0, p.bPitch, 0), PIV = 14;
    const put = v => { const q = R([v[0], v[1] - PIV, v[2]]); return [q[0], q[1] + PIV + p.rootY, q[2]]; };
    const c = V(p.bX, p.bY, p.bZ), on = v => put(add(c, B(v))), H = rotor(p.hdYaw, p.hdPitch, p.hdRoll);
    const axes = f => [V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)].map(f), ax = axes(v => R(H(v)));
    const hc = put(V(p.hdX, p.hdY, p.hdZ)), base = on(D.neck), top = add(add(hc, ax[1], -5), ax[2], -2);
    const legs = [1, -1].map((s, i) => {
      const hip = add(c, V(s * D.hip[0], D.hip[1], D.hip[2])), k = legIK(hip, V(p['x' + i], p['y' + i] + 1.8, p['z' + i]), D.leg, D.leg, V(0, 0, -1));
      return { hip: put(hip), knee: put(k.knee), paw: put(k.foot) };
    });
    const wings = [1, -1].map(s => {
      const half = (fold, f) => {
        const u = unit(lerp3(fold, V(s * cos(f), sin(f), -0.22), p.wing)), n = lerp3(V(s, 0.25, 0), V(-s * sin(f), cos(f), 0), p.wing);
        return [u, unit(add(n, u, -dot(n, u)))];
      };
      const a = V(s * D.at[0], D.at[1], D.at[2]), [u, n] = half(V(s * 0.14, -0.2, -1), p.flap), [w, m] = half(V(-s * 0.24, 0.02, -1), p.flap + p.tip);
      const e = add(a, u, D.wing[0] * 1.35), f = v => R(B(v));
      return { shoulder: on(a), elbow: on(e), end: on(add(e, w, D.wing[1] * 1.6)), parts: [on(add(a, u, D.wing[0] * 0.65)), f(u), f(n), on(add(e, w, D.wing[1] * 0.65)), f(w), f(m)] };
    });
    const [t0, l] = D.tail, t1 = add(t0, V(sin(p.tailSide) * l, sin(p.tailUp) * l, -cos(p.tailUp) * l));
    return { hip: on(V(0, 0, -9)), chest: on(V(0, 0, 8)), centre: put(c), head: hc, ax, legs, wings, tail: [on(t0), on(t1)],
      neck: [base, add(lerp3(base, top, 0.5), R(V(0, 0, 1)), -p.neck), top], body: axes(v => R(B(v))), root: axes(R),
      headPt: v => add(add(add(hc, ax[0], v[0]), ax[1], v[1]), ax[2], v[2]) };
  };
  const birdShape = D => (v3, sk, p, yaw, coat) => {
    v3('bc', sk.centre); v3('bodyR', D.body); v3('nk', sk.neck.flat()); v3('lg', sk.legs.flatMap(l => [...l.hip, ...l.knee, ...l.paw]));
    ['bx', 'by', 'bz'].forEach((n, i) => v3(n, sk.body[i])); ['rx', 'ry', 'rz'].forEach((n, i) => v3(n, sk.root[i]));
    v3('wg', sk.wings.flatMap(w => w.parts.flat())); v3('wr', D.wing); v3('tl', sk.tail.flat()); v3('toe', D.toe);
    v3('cBeak', rgb(coat.beak)); v3('cLeg', rgb(coat.leg)); v3('cTip', rgb(coat.tip));
  };
  const birdBones = sk => [
    ...sk.legs.map((l, i) => [[sk.hip, l.hip, l.knee, l.paw], i ? '#d6336c' : '#1971c2']),
    ...sk.wings.map(w => [[sk.chest, w.shoulder, w.elbow, w.end], '#0b7285']),
    [[sk.hip, ...sk.tail], '#7048e8'], [[sk.hip, sk.chest, ...sk.neck, sk.head, sk.headPt([0, -2, 18])], '#111'],
  ];
  const beat = (t, hz) => { const a = t * TAU * hz; return { flap: 0.25 + 0.75 * sin(a), tip: 0.5 * sin(a - 1.3), lift: -cos(a - 0.4) }; };

  /* Both birds share these moves; k is how lively the neck is, P the standing pose. */
  function birdMoves(P, goose) {
    const at = o => Object.assign({}, P, o);
    const low = goose ? 11.5 : 14;
    return {
      idle: t => at({ bY: P.bY + 0.5 * sin(t * 3), hdY: P.hdY + 1 * sin(t * 3 - 0.6), hdYaw: 0.25 * sin(t * 0.9), hdRoll: goose ? 0 : 0.22 * smooth(0.5, 0.8, sin(t * 1.1)),
        tailSide: wag(t, 3, 0.3) * smooth(0.2, 0.6, sin(t * 1.3)), eye: blink(t) }),
      sit: t => at({ bY: low + 0.5 * sin(t * 2.6), bPitch: goose ? -0.05 : -0.5, hdY: P.hdY - P.bY + low + (goose ? -3 : 1) + 0.8 * sin(t * 2.6 - 0.5), hdYaw: 0.35 * sin(t * 0.7),
        hdRoll: 0.2 * smooth(1.2, 1.5, t % 6) * (1 - smooth(3.4, 3.7, t % 6)), y0: 0, y1: 0, z0: 4, z1: 4, tailSide: wag(t, 2.4, 0.2), eye: blink(t) }),
      sleep: t => { // head tucked back onto the wing
        const b = sin(t * 1.7);
        return goose ? at({ bY: low + 0.6 * b, bPitch: -0.02, hdX: -2, hdY: 31 + 0.8 * b, hdZ: 1, hdYaw: -1.3, hdPitch: 0.35, neck: -9, z0: 4, z1: 4, eye: 0, tailUp: 0.3 })
          : at({ bY: low + 0.7 * b, bPitch: -0.4, hdX: 2, hdY: 31 + 0.9 * b, hdZ: 7, hdYaw: 0.5, hdPitch: 0.35, hdRoll: 0.2, z0: 3, z1: 3, eye: 0 });
      },
      nudge: (t, d) => { // a quick peck
        const k = t / d, push = smooth(0, 0.28, k) * (1 - smooth(0.42, 1, k));
        return at({ hdZ: P.hdZ + (goose ? 13 : 8) * push, hdY: P.hdY - (goose ? 9 : 4) * push, hdPitch: 0.3 * push, bPitch: P.bPitch + 0.2 * push, neck: P.neck - 4 * push, happy: push > 0.3 ? 1 : 0, wing: 0.12 * push });
      },
      bark: (t, d) => {
        const k = (t / d * 2) % 1, on = smooth(0, 0.18, k) * (1 - smooth(0.45, 0.9, k));
        return at({ hdY: P.hdY + (goose ? 1 : 3) * on, hdZ: P.hdZ + (goose ? 8 : 3) * on, hdPitch: -0.32 * on, bPitch: P.bPitch - 0.12 * on, neck: P.neck * (1 - on), jaw: on, tongue: on,
          wing: 0.55 * smooth(0, 0.15, t / d) * (1 - smooth(0.8, 1, t / d)), flap: 0.35 + 0.5 * on, tip: 0.3, tailUp: P.tailUp + 0.3 * on });
      },
      jump: (t, d) => { // a flutter: up on a few wing beats, then glide down
        const k = t / d, a = clamp((k - 0.12) / 0.74, 0, 1), up = sin(PI * a) * (1 + 0.1 * sin(a * 9)), open = smooth(0.05, 0.2, k) * (1 - smooth(0.82, 1, k)), w = beat(t, 6.5);
        const crouch = smooth(0, 0.1, k) * (1 - smooth(0.12, 0.22, k)) + 0.7 * smooth(0.84, 0.9, k) * (1 - smooth(0.9, 1, k));
        return at({ rootY: (goose ? 24 : 32) * up, bY: P.bY - 6 * crouch, hdY: P.hdY - 6 * crouch, rootPitch: -0.15 * up, wing: open, flap: w.flap * open, tip: w.tip * open,
          y0: 5 * up, y1: 5 * up, z0: P.z0 - 6 * up, z1: P.z1 - 6 * up, jaw: 0.6 * up, tongue: up, happy: up > 0.4 ? 1 : 0 });
      },
      dig: t => {
        if (goose) { // grazing: neck down, short tugs at the grass
          const a = sin(t * TAU * 3), tug = max(0, a);
          return at({ bPitch: 0.22, bY: 22, hdY: 14 + 3 * tug, hdZ: 25 - 2 * tug, hdX: 1.5 * sin(t * 5), hdPitch: 0.75 - 0.25 * tug, neck: -6, jaw: 0.35 * max(0, -a), tailUp: 0.7, tailSide: wag(t, 4, 0.4) });
        }
        const a = t * TAU * 2.1, b = abs(sin(a / 1)); // dancing
        return at({ bY: P.bY - 4 * b, bX: 3 * sin(a / 2), hdX: 5 * sin(a / 2), hdY: P.hdY + 2 - 9 * b, hdZ: P.hdZ + 3 * b, hdRoll: 0.35 * sin(a / 2), hdPitch: 0.15 * b, tongue: 1, happy: 1,
          wing: 0.3, flap: 0.2 + 0.5 * b, y0: 3 * max(0, sin(a / 2)), y1: 3 * max(0, -sin(a / 2)), jaw: 0.25 * b, tailSide: 0.35 * sin(a / 2) });
      },
      chase: t => {
        const a = t * TAU * 3.6, w = beat(t, 4.5);
        return at({ rootRoll: -0.14, hdYaw: 0.7, hdX: 6, z0: P.z0 + 6 * sin(a), z1: P.z1 - 6 * sin(a), y0: 4 * max(0, cos(a)), y1: 4 * max(0, -cos(a)), wing: 0.85, flap: 0.5 * w.flap, tip: w.tip, jaw: 0.4 + 0.3 * sin(a), tongue: 0.8, lookX: 0.7 });
      },
      shake: (t, d) => { // ruffling the feathers
        const e = smooth(0, 0.15, t) * (1 - smooth(d - 0.35, d, t)), a = t * TAU * 6.5;
        return at({ bX: 2 * e * sin(a - 1), rootRoll: 0.1 * e * sin(a - 1), hdRoll: 0.6 * e * sin(a), hdX: 3 * e * sin(a + 0.6), hdY: P.hdY - 4 * e, wing: 0.28 * e, flap: 0.35 * e * (1 + sin(a * 1.5)), tailSide: 0.7 * e * sin(a - 2.2), eye: 1 - e, tongue: e });
      },
      dizzy: (t, d) => { // flat on its back, feet in the air
        const fall = smooth(0.15, 0.55, t), up = smooth(d - 0.5, d - 0.05, t), k = fall * (1 - up), w = sin(t * 9) * (1 - fall);
        return at({ rootRoll: 2.05 * k + 0.14 * w, rootY: -1 * k, hdX: 3 * w - 3 * k, hdY: P.hdY - (goose ? 12 : 3) * k, hdRoll: 0.25 * w - 0.4 * k, wing: 0.55 * k, flap: 0.2 + 0.12 * sin(t * 5), tip: 0.2,
          y0: k * (4 + 2 * sin(t * 8)), y1: k * (4 + 2 * sin(t * 8 + 2)), dizzy: 1 - up > 0.4 ? 1 : 0, jaw: 0.5 * k, tongue: 0.5 * k });
      },
    };
  }

  /* The goose waddles, and runs with its wings out. The parrot waddles too, but takes off when the pointer gets fast. */
  const birdGait = (P, goose) => (phase, speed, vel, spin, t) => {
    const run = goose ? smooth(300, 520, speed) : 0, fly = goose ? 0 : smooth(150, 260, speed), trot = smooth(50, 220, speed);
    const stride = mix(mix(11, 19, trot), 30, run), lift = mix(mix(3.5, 5.5, trot), 9, run), duty = mix(0.6, 0.42, run), p = Object.assign({}, P);
    for (let i = 0; i < 2; i++) {
      let dx = vel[0] + spin * P['z' + i], dz = vel[1] - spin * P['x' + i];
      const m = hypot(dx, dz) || 1; dx /= m; dz /= m;
      let k = phase + i * 0.5; k -= Math.floor(k);
      const amt = k < duty ? 0.5 - k / duty : -0.5 + smooth(0, 1, (k - duty) / (1 - duty));
      p['x' + i] = mix(P['x' + i] * 0.8 + dx * amt * stride * 0.6, P['x' + i], fly);
      p['z' + i] = mix(P['z' + i] + dz * amt * stride, -12, fly);
      p['y' + i] = mix(k < duty ? 0 : lift * sin(PI * (k - duty) / (1 - duty)), 11, fly);
    }
    const a = phase * TAU, sway = sin(a) * (1 - fly), w = beat(t, mix(goose ? 4.2 : 5.2, 6, smooth(400, 1200, speed)));
    p.rootRoll = -0.13 * sway * (1 - 0.4 * run); p.bX = -1.8 * sway; p.hdX = 1.2 * sway;
    p.rootY = abs(sin(a)) * mix(1.2, 3, run) * (1 - fly) + fly * (17 + 3 * w.lift);
    p.hdZ += (1.8 * sin(a * 2) * (1 - run) + 9 * run) * (1 - fly) + 9 * fly; p.hdY -= 13 * run + 11 * fly; p.neck = mix(P.neck, -1, run);
    p.bPitch = mix(mix(P.bPitch, 0.02, run), 0.02, fly); p.hdPitch = -0.08 * run;
    p.wing = max(0.8 * run, fly); p.flap = w.flap * p.wing * (goose ? 0.7 : 1); p.tip = w.tip * p.wing;
    p.tailSide = 0.35 * sin(a) * (1 - run) * (1 - fly); p.tailUp = mix(P.tailUp, 0.05, max(run, fly)); p.jaw = 0.55 * run; p.tongue = 0;
    return { p, rate: 1 / (stride / duty) };
  };

  const bird = (name, P, o) => Object.assign({ stand: P, keys: Object.keys(P), skeleton: birdSkeleton(SIZES[name]), shader: FRAG_BIRD, shape: birdShape(SIZES[name]), bones: birdBones, feathers: true,
    moves: birdMoves(P, name === 'goose'), length: LENGTH, gait: birdGait(P, name === 'goose'), act: ['hdY', 'hdZ', 'hdPitch'] }, o);
  const PETS = {
    dog: {
      stand: STAND, keys: KEYS, skeleton, shader: FRAG_DOG, moves: MOVES, length: LENGTH, gait,
      act: ['chY', 'chZ', 'hdY', 'hdZ', 'hdPitch', 'ear'], // what a bark or a nudge adds while running
      nose: 45, noseY: 41, mouth: [0, -8.5, 20], says: 'WOOF!', scroll: 'dirt', // nose: distance from the body centre, noseY: height above the ground
      shape(v3, sk, p, yaw) {
        v3('body', [...sk.hip, ...sk.chest]);
        v3('leg', sk.legs.flatMap(l => [...l.hip, ...l.knee, ...l.paw, ...l.toe]));
        v3('tail', sk.tail.flat()); v3('ear', sk.ears.flat(2));
        const neckEnd = add(add(sk.head, sk.ax[1], -6), sk.ax[2], -2);
        const n = unit(sub(neckEnd, sk.chest)), nc = lerp3(sk.chest, neckEnd, 0.62);
        const B = rotor(yaw, p.rootPitch, p.rootRoll), fwd = B(V(0, 0, 1)), tagDir = unit(add(fwd, n, -dot(fwd, n)));
        v3('neckC', nc); v3('neckN', n); v3('tag', add(add(nc, tagDir, 12), n, -3));
        v3('bx', B(V(1, 0, 0))); v3('by', B(V(0, 1, 0))); v3('bz', fwd);
      },
      bones: sk => [
        ...sk.legs.map((l, i) => [[i < 2 ? sk.chest : sk.hip, l.hip, l.knee, l.paw, l.toe], i % 2 ? '#d6336c' : '#1971c2']),
        [[sk.hip, ...sk.tail], '#7048e8'], [[sk.hip, sk.chest, sk.head, sk.headPt([0, -5, 24])], '#111'],
        ...sk.ears.map(e => [[sk.head, ...e.map(sk.headPt)], '#0b7285']),
      ],
    },
    goose: bird('goose', GOOSE, { nose: 34, noseY: 62, mouth: [0, -4, 16], says: 'HONK!', scroll: 'grass' }),
    parrot: bird('parrot', PARROT, { nose: 25, noseY: 39, mouth: [0, -6, 17], says: 'HELLO!', scroll: 'note' }),
  };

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
    const chirp = (t, points, type, v, q) => { // a tone that slides through [time, pitch] points, with a little formant colour
      const o = ac.createOscillator(), g = ac.createGain(), end = points[points.length - 1][0]; o.type = type;
      points.forEach(([dt, f], i) => (i ? o.frequency.exponentialRampToValueAtTime(f, t + dt) : o.frequency.setValueAtTime(f, t)));
      env(g.gain, t, 0.012, end, v);
      if (q) for (const [f, k, w] of q) { const b = ac.createBiquadFilter(), m = ac.createGain(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = k; m.gain.value = w; o.connect(b).connect(m).connect(g); } else o.connect(g);
      g.connect(out); o.start(t); o.stop(t + end + 0.05);
    };
    const HONK = [[850, 5, 1], [1500, 6, 0.8], [2600, 6, 0.35]], CAW = [[1500, 3, 1], [2700, 4, 0.8], [4000, 5, 0.3]];
    const honk = (t, f) => { chirp(t, [[0, f * 0.8], [0.04, f], [0.13, f * 1.02], [0.17, f * 0.72], [0.27, f * 0.62]], 'sawtooth', 0.95, HONK); noise(t, 0.06, 1200, 1, 0.12); };
    const flap = (t, n) => { for (let i = 0; i < n; i++) noise(t + i * 0.12, 0.08, 420, 0.8, 0.3); };
    const S = {
      'goose bark': t => { honk(t, 400); honk(t + 0.32, 370); },
      'goose jump': t => flap(t + 0.08, 4), 'parrot jump': t => flap(t + 0.05, 6),
      'goose dig': t => noise(t, 0.06, 3200, 1.4, 0.16),
      'parrot bark': t => { chirp(t, [[0, 700], [0.05, 1250], [0.16, 1150], [0.24, 600]], 'sawtooth', 0.7, CAW); noise(t, 0.2, 2600, 1.2, 0.16); chirp(t + 0.34, [[0, 900], [0.06, 1500], [0.2, 800]], 'sawtooth', 0.7, CAW); noise(t + 0.34, 0.16, 2900, 1.2, 0.14); },
      'parrot dig': t => { const f = [1175, 1319, 1568, 1760][Math.floor(Math.random() * 4)]; chirp(t, [[0, f], [0.03, f * 1.12], [0.13, f]], 'sine', 0.2); },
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
      play(n, pet) { 
        const own = (PETS[pet] && PETS[pet].sounds || {})[n], f = own ? t => own(t, { chirp, noise }) : S[pet + ' ' + n] || S[n];
        if (f && ready() && ac.state !== 'closed') f(ac.currentTime + 0.01);
      },
      set on(v) { on = v; }, get on() { return on; },
      close() { if (ac) ac.close(); },
    };
  }

  /* ---------- 5. Control ---------- */
  const REST = { sit: 3.5, sleep: 9 };

  let shared = null;
  const renderer = () => shared || (shared = createRenderer());

  function start(options) {
    const opt = Object.assign({ coat: 'golden', scale: 1.12, sound: true, toys: false, bones: false, hideCursor: true, zIndex: 2147483000,
      external: false, offset: [0, 0], side: 0, barkText: '' }, options);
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
    function fit(o, sk) {
      const S = opt.scale;
      let x0 = o.x - 130 * S, x1 = o.x + 130 * S, y0 = o.y - 160 * S, y1 = o.y + 70 * S;
      const add = (x, y, r) => { x0 = min(x0, x - r); x1 = max(x1, x + r); y0 = min(y0, y - r); y1 = max(y1, y + r); };
      for (const list of [bits, holes, toys]) for (const b of list) add(b.x, b.y, 32);
      if (mouse.seen && !opt.external) add(mouse.x, mouse.y, 6);
      if (bubble.t > 0) { const b = bubbleBox(sk, o); add(b.x - b.rx, b.y, 28); add(b.x + b.rx, b.y, 28); }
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
    const bubble = { t: 0, life: 0.8, text: '' };
    let coat = COATS[opt.coat] || COATS.golden, pet = PETS[coat.pet || 'dog'];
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
      if (move === name && !pet.length[name]) return;
      if (shown) { fade = shown; fadeT = 0; }
      move = name; mt = 0; still_t = pet.length[name] ? 0 : still_t;
      if (name === 'dizzy' || name === 'chase') hold = null;
      if (pet.length[name]) sound.play(name, coat.pet);
      if (name === 'bark') say(opt.barkText || pet.says, 0.8);
      emit(name);
    }
    const say = (text, life) => { if (bubble.t <= 0 || bubble.life <= life) Object.assign(bubble, { t: life, life, text }); };
    const busy = () => move === 'dizzy' || move === 'shake' || move === 'jump';

    function trigger(name) {
      if (name === 'dig') { digUntil = clock + 1.6; if (!busy()) go('dig'); }
      else if (name === 'chase') { api.setLoading(true); setTimeout(() => api.setLoading(false), 2600); }
      else if (name === 'sit' || name === 'sleep') want = name; // sit or lie down once the dog has arrived
      else if (pet.moves[name] && move !== 'dizzy') go(name);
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
      clock += dt; mt += dt; bubble.t = max(0, bubble.t - dt);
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
        turn = clamp(across / pet.nose * 1.5 + (along < 0 ? lastSide * min(9, -along / pet.nose * 1.6) : 0), -13, 13);
      } else if (!pinned && still_t > 0.45 && move !== 'dig' && move !== 'sleep') {
        const face = 0.62 * (opt.side || (wrap(yaw) >= 0 ? 1 : -1)), d = wrap(face - yaw);
        turn = clamp(d * 5, -3.4, 3.4); if (abs(d) < 0.03) turn = 0;
      }
      if (move === 'chase') turn = 8.2;
      spin += (turn - spin) * (1 - exp(-dt / (pinned ? 0.12 : 0.045)));
      const oldYaw = yaw;
      yaw = wrap(yaw + spin * dt);
      if (pinned) { // keep the body centre still instead of turning around the nose
        offX += pet.nose * (sin(yaw) - sin(oldYaw)); offZ += pet.nose * (cos(yaw) - cos(oldYaw));
      } else { const e = exp(-dt / 0.12); offX *= e; offZ *= e; }

      still_t += dt;
      const walkSpeed = max(speed, abs(spin) * 16);
      const was = moving;
      moving = walkSpeed > (moving ? 9 : 16);
      if (moving && (move === 'sit' || move === 'sleep') && speed > 9) go('idle');
      if (pet.length[move] && mt >= pet.length[move]) go(loading ? 'chase' : 'idle');
      if (move === 'dig' && clock > digUntil) go('idle');
      if (loading && (move === 'idle' || move === 'sit' || move === 'sleep')) go('chase');
      if (!loading && move === 'chase') go('idle');
      if (move === 'idle' && still_t > REST.sit && !moving && !carry) go('sit');
      if (move === 'sit' && still_t > REST.sleep) go('sleep');

      if (want && move === 'idle' && !moving) { still_t = REST[want]; go(want); want = null; }

      let p;
      if (moving && (move === 'idle' || move === 'nudge' || move === 'bark')) {
        const c = cos(yaw), s = sin(yaw), w = pet.gait(phase, walkSpeed, [vx * c - vz * s, vx * s + vz * c], spin, clock);
        phase = (phase + dt * min(5.2, max(1.2, walkSpeed * w.rate))) % 1; p = w.p;
        if (move !== 'idle') { // acting while running: add the move's head and chest to the gait
          const a = pet.moves[move](mt, pet.length[move]);
          for (const n of pet.act) p[n] += a[n] - pet.stand[n];
          p.jaw = max(p.jaw, a.jaw); p.happy = a.happy;
        }
      } else p = pet.moves[move](mt, pet.length[move]);
      if (was !== moving && shown && !fade) { fade = shown; fadeT = 0; }

      // The head leads into turns, and the jaw closes around whatever it carries.
      if (move === 'idle') { p.hdYaw += clamp(spin * 0.07, -0.55, 0.55); p.hdRoll -= clamp(spin * 0.02, -0.15, 0.15); p.lookX += clamp(spin * 0.2, -1, 1); }
      if (carry) { p.jaw = 0.3; p.tongue = 0; p.hdPitch -= 0.08; if (!moving) p.hdRoll += 0.28 * sin(clock * 15) * smooth(0.7, 0.9, sin(clock * 1.6)); }

      if (fade) { // changing moves: blend from the pose on screen to the new one
        fadeT += dt; const T = move === 'sit' || move === 'sleep' ? 0.45 : 0.13, a = smooth(0, T, fadeT);
        for (const n of pet.keys) if (n !== 'dizzy' && n !== 'happy') p[n] = mix(fade[n], p[n], a);
        if (a >= 1) fade = null;
      }

      // Floppy ears are springs: when the head drops, the ears fly up.
      const hy = p.hdY + p.rootY, vy = clamp((hy - ear.py) / dt, -260, 260); ear.py = hy;
      ear.v += ((-vy * 0.006 - ear.x) * 420 - ear.v * 17) * dt; ear.x = clamp(ear.x + ear.v * dt, -0.6, 1);
      shown = Object.assign({}, p); p.ear += ear.x; 

      // Particles
      const o = origin(), sk0 = () => pet.skeleton(p, yaw);
      if (move === 'dig' && pet.scroll !== 'dirt' && Math.random() < dt * ({ note: 5, heart: 2.5 }[pet.scroll] || 16)) {
        const h = project(sk0().headPt(pet.mouth)), x = o.x + h.x * S, y = o.y + h.y * S;
        if (pet.scroll === 'note') spawn('note', x + (Math.random() - 0.5) * 30, y - 34 * S, (Math.random() - 0.5) * 50, -48, 1.3);
        else if (pet.scroll === 'heart') spawn('heart', x + (Math.random() - 0.5) * 40, y - 30 * S, (Math.random() - 0.5) * 20, -36, 1.2);
        else spawn('grass', x, y, (Math.random() - 0.5) * 170, -110 - Math.random() * 90, 0.6);
        if (Math.random() < (pet.scroll === 'note' ? 0.8 : 0.35)) sound.play('dig', coat.pet);
      }
      if (move === 'dig' && pet.scroll === 'dirt' && Math.random() < dt * 42) {
        const b = [o.x + sin(yaw) * 24 * S, o.y + cos(yaw) * 24 * SE * S], back = [o.x - sin(yaw) * 26 * S, o.y - cos(yaw) * 26 * SE * S];
        const a = yaw + PI + (Math.random() - 0.5) * 0.9, q = 90 + Math.random() * 90;
        spawn('dirt', back[0], back[1], sin(a) * q, cos(a) * q * SE - 130 - Math.random() * 90, 0.75);
        const h = holes[holes.length - 1];
        if (h && hypot(h.x - b[0], h.y - b[1]) < 26) { h.r = min(20, h.r + 0.5); h.t = 0; } else holes.push({ x: b[0], y: b[1], r: 6, t: 0 });
        if (Math.random() < 0.3) sound.play('dig', coat.pet);
      }
      if (move === 'shake' && mt > 0.1 && mt < 1 && Math.random() < dt * (pet.feathers ? 14 : 60)) {
        const a = Math.random() * TAU; spawn(pet.feathers ? 'feather' : 'drop', o.x + cos(a) * 42 * S, o.y - (32 - sin(a) * 34) * S, cos(a) * (pet.feathers ? 60 : 170), sin(a) * 90 - 90, pet.feathers ? 1.4 : 0.5);
      }
      if (move === 'shake' && mt - dt < 1.1 && mt >= 1.1) for (let i = 0; i < 3; i++) spawn('heart', o.x + (i - 1) * 18, o.y - 62 * S, (i - 1) * 12, -34 - i * 6, 1.1);
      if (move === 'sleep' && mt > 0.6 && Math.floor(mt / 1.1) !== Math.floor((mt - dt) / 1.1)) spawn('zzz', o.x + 22 * S, o.y - 34 * S, 11, -20, 2.2);
      if (move === 'nudge' && mt - dt < 0.12 && mt >= 0.12) spawn('hit', nose.x, nose.y, 0, 0, 0.25);
      for (let i = bits.length; i--;) {
        const b = bits[i]; b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.kind === 'dirt' || b.kind === 'grass') b.vy += 620 * dt; if (b.kind === 'feather') { b.vy += (34 - b.vy) * 4 * dt; b.vx += (sin(b.t * 5 + b.s * 6) * 50 - b.vx) * 4 * dt; } if (b.kind === 'drop') b.vy += 420 * dt;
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
      return { x: nose.x + (offX - sin(yaw) * pet.nose) * S, y: nose.y + ((offZ - cos(yaw) * pet.nose) * SE + pet.noseY * CE) * S };
    }

    function drawToy(t, sk, o) {
      g.save(); g.lineJoin = g.lineCap = 'round';
      let half = 13;
      if (t === carry) {
        const m = project(sk.headPt(pet.mouth)), r = sk.ax[0];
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
        if (b.kind === 'grass') { g.strokeStyle = b.s > 0.5 ? '#5f9540' : '#86bd5a'; g.lineWidth = 2.6; g.rotate(b.t * 9 * (b.s - 0.5)); g.beginPath(); g.moveTo(-4, 0); g.quadraticCurveTo(0, -3, 5, -1); g.stroke(); }
        if (b.kind === 'feather') { g.rotate(sin(b.t * 5 + b.s * 6) * 0.7 + 0.5); g.beginPath(); g.ellipse(0, 0, 7, 2.8, 0, 0, TAU); g.strokeStyle = '#fff'; g.lineWidth = 3.5; g.stroke(); g.fillStyle = coat.kind ? (b.s > 0.6 ? coat.ear : b.s > 0.3 ? coat.tip : coat.fur) : '#f1efe6'; g.fill(); g.strokeStyle = coat.line; g.lineWidth = 1; g.stroke(); g.beginPath(); g.moveTo(-9, 0); g.lineTo(5, 0); g.stroke(); }
        if (b.kind === 'note') { const s = 1 + 0.2 * sin(b.t * 9); g.scale(s, s); g.rotate(0.15 * sin(b.t * 7 + b.s * 6)); for (const [w, c] of [[6, '#fff'], [0, ['#e8434f', '#2b6fd6', '#2f9e55'][Math.floor(b.s * 3)]]]) { g.strokeStyle = g.fillStyle = c; g.lineWidth = 2.2 + w; g.beginPath(); g.moveTo(3.4, 4); g.lineTo(3.4, -9); g.quadraticCurveTo(5, -5, 9, -4); g.stroke(); g.beginPath(); g.ellipse(0, 4.5, 4.2, 3.2, -0.3, 0, TAU); g.fill(); if (w) g.stroke(); } }
        if (b.kind === 'drop') { g.strokeStyle = '#fff'; g.lineWidth = 5.5; const l = hypot(b.vx, b.vy) || 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(-b.vx / l * 7, -b.vy / l * 7); g.stroke(); g.strokeStyle = '#3aa0e0'; g.lineWidth = 3; g.stroke(); }
        if (b.kind === 'heart') { const s = 5 * smooth(0, 0.2, k); g.scale(s, s); g.beginPath(); g.moveTo(0, 1.1); g.bezierCurveTo(-2.2, -0.4, -1, -1.7, 0, -0.6); g.bezierCurveTo(1, -1.7, 2.2, -0.4, 0, 1.1); g.strokeStyle = '#fff'; g.lineWidth = 0.9; g.stroke(); g.fillStyle = '#e8434f'; g.fill(); }
        if (b.kind === 'zzz') { const s = 3 + 4.5 * k; g.translate(sin(b.t * 3) * 3, 0); g.beginPath(); g.moveTo(-s, -s); g.lineTo(s, -s); g.lineTo(-s, s); g.lineTo(s, s); g.strokeStyle = '#fff'; g.lineWidth = 6; g.stroke(); g.strokeStyle = '#23402a'; g.lineWidth = 2.4; g.stroke(); }
        if (b.kind === 'hit') for (const w of [[6, '#fff'], [2.6, '#23402a']]) { g.strokeStyle = w[1]; g.lineWidth = w[0]; g.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3, r = 15 + k * 12; g.moveTo(cos(a) * r, sin(a) * r); g.lineTo(cos(a) * (r + 6), sin(a) * (r + 6)); } g.stroke(); }
        g.restore();
      }
    }

    const BUBBLE_FONT = '800 18px "Baloo 2",system-ui,sans-serif';
    function bubbleBox(sk, o) {
      const S = opt.scale, h = project(sk.head); g.font = BUBBLE_FONT;
      const rx = min(W / 2 - 8, max(39, g.measureText(bubble.text).width / 2 + 16));
      return { rx, x: clamp(o.x + h.x * S, rx + 9, W - rx - 9), y: max(26, o.y + (h.y - 44) * S) };
    }
    function drawBubble(sk, o) {
      if (bubble.t <= 0) return;
      const { x, y, rx } = bubbleBox(sk, o), k = smooth(0, 0.12, bubble.life - bubble.t) * smooth(0, 0.12, bubble.t), wide = rx > 48;
      g.save(); g.translate(x, y); g.scale(k, k); if (!wide) g.rotate(-0.06);
      g.beginPath(); g.moveTo(-6, 12); g.lineTo(2, 27); g.lineTo(10, 11); g.closePath(); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = '#23402a'; g.lineWidth = 2.5; g.stroke();
      g.beginPath(); if (wide) g.roundRect(-rx, -17, rx * 2, 34, 17); else g.ellipse(0, 0, rx, 17, 0, 0, TAU); g.fill(); g.stroke();
      g.fillRect(-4, 9, 12, 5); g.fillStyle = '#23402a'; g.font = BUBBLE_FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(bubble.text, 0, 1, rx * 2 - 16);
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
      for (const [pts, c] of pet.bones(sk)) line(pts, c);
    }

    function render(p) {
      const S = opt.scale, o = origin(), sk = pet.skeleton(p, yaw);
      fit(o, sk);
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
      setCoat(c) {
        if (!COATS[c] || COATS[c] === coat) return;
        coat = COATS[c]; const next = PETS[coat.pet || 'dog'];
        if (next !== pet) { pet = next; shown = fade = null; move = 'idle'; mt = offX = offZ = 0; bubble.t = 0; emit('idle'); } // another skeleton: start from a fresh pose
      }, setSound(v) { sound.on = !!v; }, setBones(v) { opt.bones = !!v; },
      setLoading(v) { loading = !!v; }, setScale(v) { if (v > 0) opt.scale = v; }, setToys, setBark(v) { opt.barkText = v; },
      remind(text) { wake(); if (!busy()) go('bark'); still_t = 0; bubble.t = 0; say(text, 8); }, // a longer message in the bubble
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
    const pet = PETS[COATS[coat].pet || 'dog'];
    const p = move === 'walk' || move === 'run' ? pet.gait(t, move === 'run' ? 700 : 120, [0, 1], 0, t).p : pet.moves[move](t, pet.length[move]);
    const w = canvas.width, h = canvas.height, s = Math.round(min(w, h) * 1.5 * zoom), c = canvas.getContext('2d');
    c.clearRect(0, 0, w, h);
    c.drawImage(gfx.draw(pet.skeleton(p, yaw), p, yaw, COATS[coat], s, 0), (w - s) / 2, (h - s) / 2 + (o && o.dy || 0) * h);
    return true;
  }

  /* Add another kind of pet. make gets the building blocks used above and returns an entry like those in PETS. */
  function addPet(name, coats, make) {
    PETS[name] = make({ dog: PETS.dog, rotor, add, sub, unit, lerp3, V, clamp, mix, smooth, wag, blink, rgb, TAIL });
    for (const k in coats) COATS[k] = Object.assign({ pet: name }, coats[k]);
  }

  root.DogCursor = { start, portrait, addPet, coats: COATS, moves: Object.keys(MOVES) };
})(typeof window !== 'undefined' ? window : globalThis);
