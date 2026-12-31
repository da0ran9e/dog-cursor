/* The black cat for the demo page. It is not part of the desktop app. Load this after app/dog-cursor.js.
 * One soft black shape with golden eyes. The mouth shows only when it meows.
 * SPDX-License-Identifier: MIT
 */
DogCursor.addPet('blackcat', {
  blackcat: { name: 'Black cat', fur: '#141216', light: '#37303c', ear: '#4a3c47', eye: '#ecb540', line: '#3b3541', kind: 0 },
}, ({ dog, V, add, rotor, lerp3, clamp, mix, smooth, blink, rgb, TAIL }) => {
  const { sin, cos, abs, max, PI } = Math;

  const shader = `
uniform vec3 body[2], leg[16], tail[${TAIL}], ear[4], cEye;
const vec3 SKULL = vec3(17.2, 16.2, 16.6);

float dEarC(vec3 q){
  float d = 1e3;
  for (int i = 0; i < 2; i++) {
    vec3 p = q - ear[i*2], u = ear[i*2+1] - ear[i*2];
    p.z *= 1.55; u.z *= 1.55;
    d = min(d, cone(p, vec3(0.), u, 8., 2.2) / 1.5);
  }
  return d;
}
float dHead(vec3 q){
  float d = smin(ell(q, SKULL), length((q - vec3(0., -5.5, 12.)) * vec3(.85, 1.1, 1.)) - 4.6, 5.); // a hint of a muzzle
  return smin(d, dEarC(q), 7.);
}
float dBody(vec3 p){ // wide at the hips, narrow at the shoulders, running straight up into the head
  float d = smin(cone(p, body[0], body[1], 13.2, 10.8), cone(p, body[1], hc - hy * 5. - hz * 2., 10.8, 12.4), 7.);
  float l = 1e3;
  for (int i = 0; i < 4; i++)
    l = min(l, smin(cone(p, leg[i*4], leg[i*4+2], i < 2 ? 5. : 7.6, 4.3), cone(p, leg[i*4+2], leg[i*4+3], 4.3, 4.2), 1.5));
  d = smin(d, l, 5.5);
  float t = 1e3;
  for (int i = 0; i < ${TAIL - 1}; i++) t = min(t, cone(p, tail[i], tail[i+1], 3.7 - float(i) * .26, 3.44 - float(i) * .26));
  return smin(d, t, 4.);
}
float map(vec3 p){
  float d = dBody(p), far = length(p - hc) - 40.;
  return far > 9. ? min(d, far) : smin(d, dHead(toHead(p)), 5.);
}
float oval(vec2 e, vec2 r){ return (length(e / r) - 1.) * min(r.x, r.y); }

vec3 catEyes(vec3 q, vec3 col){
  if (q.z < 0.) return col;
  vec3 u = normalize(q / SKULL); vec2 g = vec2(atan(u.x, u.z), asin(clamp(u.y, -1., 1.))) * 16.4;
  float s = g.x < 0. ? -1. : 1., aa = px * .9 + .12, x = abs(g.x), open = face.x * (1. - face.y);
  if (look.z > .12) {
    float o = oval(g - vec2(0., -7.4 - look.z * 1.2), vec2(2.9, .8 + 2.5 * look.z));
    col = mix(col, mix(vec3(.62, .16, .2), vec3(.97, .55, .57), smoothstep(-8., -9.4, g.y)), smoothstep(aa, -aa, o));
  }
  vec2 e = vec2(x - 7.6, g.y + 1.2);
  if (face.z > .5) {
    float l = length(e), an = atan(e.y, e.x * s) + face.w;
    return mix(col, cEye, smoothstep(aa, -aa, max(abs(mod(l - an * .32 + 1., 2.) - 1.) - .46, l - 4.4)));
  }
  if (open <= .22) {
    float bow = face.y > .5 ? -1. : 1.;
    return mix(col, cEye, smoothstep(aa, -aa, max(abs(e.y - bow * (e.x * e.x * .12 - 1.1)) - .62, abs(e.x) - 3.7)));
  }
  e.x *= s;
  col += cEye * .2 * smoothstep(9., 3.5, length(e)); // the eyes glow a little on the fur
  col = mix(col, cEye * mix(.82, 1.05, smoothstep(-4., 4., e.y)), smoothstep(aa, -aa, oval(e, vec2(4.4, 4.7 * open))));
  vec2 k = e - look.xy * .55;
  col = mix(col, vec3(.045, .035, .05), smoothstep(aa, -aa, oval(k, vec2(3.15, 3.45 * open))));
  return mix(col, vec3(1.), smoothstep(aa, -aa, length(k - vec2(-1.1, 1.3 * open)) - .95 * open));
}
vec3 paint(vec3 p){
  vec3 q = toHead(p), col = cFur;
  float dh = dHead(q), db = dBody(p);
  if (dh > db + 1.) return mix(col, cLight, .3 * smoothstep(6., 30., p.y));
  col = mix(col, cLight, .55 * smoothstep(2., 15., q.y));
  for (int i = 0; i < 2; i++) { // a soft mauve inside the ears
    vec3 a = ear[i*2], b = ear[i*2+1]; vec2 u = normalize(b.xy - a.xy), k = q.xy - mix(a.xy, b.xy, .5); k = vec2(dot(k, vec2(u.y, -u.x)), dot(k, u));
    col = mix(col, cEar, .85 * smoothstep(1.4, -1.6, oval(k, vec2(3.4 - k.y * .24, 6.4))) * step(a.z - .5, q.z));
  }
  return catEyes(q, col);
}`;

  const STAND = Object.assign({}, dog.stand, {
    hipY: 17.5, hipZ: -9, chY: 18.5, chZ: 7, hdY: 41.5, hdZ: 11,
    x0: 5.6, x1: -5.6, x2: 5.8, x3: -5.8, z0: 9, z1: 9, z2: -11, z3: -11,
    tailUp: 1.35, tailCurl: 0.7,
  });
  const at = o => Object.assign({}, STAND, o);
  const blend = (a, b, k) => { const p = {}; for (const n in a) p[n] = mix(a[n], b[n], k); return p; };

  const skeleton = (p, yaw) => {
    const R = rotor(yaw, p.rootPitch, p.rootRoll), PIV = 14;
    const put = v => { const q = R([v[0], v[1] - PIV, v[2]]); return [q[0], q[1] + PIV + p.rootY, q[2]]; };
    const hip = V(p.hipX, p.hipY, p.hipZ), chest = V(p.chX, p.chY, p.chZ);
    const legs = [0, 1, 2, 3].map(i => {
      const front = i < 2, s = i % 2 ? -1 : 1, top = add(front ? chest : hip, V(s * (front ? 5.4 : 5.6), -1.5, front ? 1 : -1));
      const foot = V(p['x' + i], p['y' + i] + 4.2, p['z' + i]), up = clamp(p['y' + i] / 12, 0, 1);
      return { hip: put(top), knee: put(lerp3(top, foot, 0.5)), paw: put(foot), toe: put(add(foot, lerp3(V(0, -0.2, 2), V(s * 0.6, 1.2, 0.6), up))) };
    });
    const tail = [];
    let q = add(hip, V(0, 3, -9)), a = p.tailUp;
    for (let i = 0; i < TAIL; i++) {
      tail.push(put(q));
      const side = p.tailSide * (0.35 + i * 0.22);
      q = add(q, V(sin(side) * 6.8, sin(a) * 6.8 * cos(side), -cos(a) * 6.8 * cos(side)));
      a += p.tailCurl / TAIL;
    }
    // From the side the head turns a little towards the viewer, so both eyes stay in sight.
    const H = rotor(p.hdYaw - 0.75 * sin(yaw), p.hdPitch - 0.1, p.hdRoll), ax = [V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)].map(v => R(H(v))), hc = put(V(p.hdX, p.hdY, p.hdZ));
    const ears = [1, -1].map(s => {
      const e = clamp(p.ear + s * p.earSide, -0.2, 1);
      return [V(s * 8.6, 9, -0.5), lerp3(V(s * 12, 27.5, -1), V(s * 20, 17, -7), e)];
    });
    return { hip: put(hip), chest: put(chest), head: hc, ax, legs, tail, ears, headPt: v => add(add(add(hc, ax[0], v[0]), ax[1], v[1]), ax[2], v[2]) };
  };

  const sway = (t, a) => a * sin(t * 1.9) + 0.1 * sin(t * 4.3);
  const SIT = at({ hipY: 11.5, hipZ: -6, chY: 21.5, chZ: 2.5, hdY: 44.5, hdZ: 6, x0: 4.2, x1: -4.2, z0: 5.5, z1: 5.5, x2: 8, x3: -8, z2: 1.5, z3: 1.5, tailUp: -0.6, tailCurl: 1.15, tailSide: 0.7 });
  const LOAF = at({ hipY: 11.5, hipZ: -6, chY: 13, chZ: 3, hdY: 26.5, hdZ: 6, x0: 4, x1: -4, z0: 7, z1: 7, x2: 6, x3: -6, z2: -2, z3: -2, tailUp: -0.45, tailCurl: 0.9, tailSide: 1.25 });
  const REAR = at({ hipY: 15.5, hipZ: -4, chY: 29, chZ: -1, hdY: 52, hdZ: 3.5, z2: 0, z3: 0, x2: 6.4, x3: -6.4, x0: 11, x1: -11, y0: 22, y1: 22, z0: 8, z1: 8, tailUp: 0.5, tailCurl: 1.2 });

  const moves = {
    idle: t => at({ chY: 18.5 + 0.4 * sin(t * 3), hdY: 41.5 + 0.7 * sin(t * 3 - 0.5), hdYaw: 0.2 * sin(t * 0.8), tailSide: 0.15 + sway(t, 0.3), eye: blink(t) }),
    sit: t => Object.assign({}, SIT, { hdY: SIT.hdY + 0.6 * sin(t * 2.4), hdRoll: 0.2 * smooth(1.2, 1.5, t % 6) * (1 - smooth(3.4, 3.7, t % 6)), tailSide: 0.7 + 0.1 * sin(t * 2.2), eye: blink(t) }),
    sleep: t => {
      const b = sin(t * 1.5);
      return Object.assign({}, LOAF, { hipY: 11.5 + 0.6 * b, chY: 11.5 + 0.7 * b, hdY: 19.5 + 0.7 * b, hdZ: 13, hdX: 2, hdRoll: 0.14, hdPitch: 0.16, eye: 0, ear: 0.25 * smooth(0.96, 1, sin(t * 0.9)) });
    },
    nudge: (t, d) => { // up on the hind legs, one quick swat across
      const k = clamp(t / d, 0, 1), up = smooth(0, 0.22, k) * (1 - smooth(0.72, 1, k)), hit = smooth(0.2, 0.48, k);
      const p = blend(STAND, REAR, 0.75 * up);
      return Object.assign(p, { x0: mix(p.x0, mix(15, -5, hit), up), y0: mix(p.y0, mix(27, 13, hit), up), z0: mix(p.z0, 9 + 9 * sin(PI * hit), up), y1: 8 * up, x1: mix(p.x1, -5, up), hdYaw: -0.3 * up * hit, hdRoll: -0.15 * up, tailSide: 0.5 * up });
    },
    bark: (t, d) => { // one long meow
      const k = t / d, on = smooth(0, 0.2, k) * (1 - smooth(0.62, 0.95, k));
      return at({ hdY: 41.5 + 2.5 * on, hdZ: 11 + 1.5 * on, hdPitch: -0.32 * on, chY: 18.5 + on, jaw: on, happy: on > 0.3 ? 1 : 0, tailSide: 0.25 * sin(t * 7) });
    },
    jump: (t, d) => { // a hop with both arms in the air
      const k = clamp(t / d, 0, 1), dip = smooth(0, 0.14, k) * (1 - smooth(0.14, 0.26, k)) + 0.7 * smooth(0.8, 0.86, k) * (1 - smooth(0.88, 1, k));
      const up = smooth(0.12, 0.32, k) * (1 - smooth(0.72, 0.92, k)), a = clamp((k - 0.2) / 0.58, 0, 1), hop = 4 * a * (1 - a), p = blend(STAND, REAR, up), w = sin(t * 26) * up;
      return Object.assign(p, { rootY: 13 * hop, hipY: p.hipY - 4 * dip, chY: p.chY - 5 * dip, hdY: p.hdY - 6 * dip, x0: mix(5.6, 20, up), x1: mix(-5.6, -20, up), y0: (31 + 2 * w) * up, y1: (31 - 2 * w) * up, z0: mix(9, 3, up), z1: mix(9, 3, up), tailSide: 0.4 * sin(t * 9) });
    },
    dig: t => { // a round loaf that rocks from side to side
      const a = sin(t * 7), b = abs(cos(t * 7));
      return Object.assign({}, LOAF, { rootRoll: 0.11 * a, hdX: 1.2 * a, hdY: 26.5 + 0.9 * b, hdRoll: 0.08 * a, hdYaw: 0.35 * sin(t * 1.7), eye: blink(t) });
    },
    chase: t => {
      const a = t * PI * 2 * 3.2, f = s => sin(a + s);
      return at({ rootRoll: -0.1, hipX: 2, chX: 2, hdX: 9, hdZ: 7, hdY: 37, hdYaw: 0.95, hdPitch: 0.15, z0: 9 + 4 * f(0), z1: 9 - 4 * f(0), z2: -11 - 4 * f(0), z3: -11 + 4 * f(0),
        y0: 3 * max(0, cos(a)), y3: 3 * max(0, cos(a)), y1: 3 * max(0, -cos(a)), y2: 3 * max(0, -cos(a)), tailUp: 0.4, tailCurl: 0.3, tailSide: 1, ear: 0.2, lookX: 0.7 });
    },
    shake: (t, d) => { // sitting up tall with a happy shiver
      const e = smooth(0, 0.18, t) * (1 - smooth(d - 0.3, d, t)), a = t * PI * 2 * 8, p = blend(STAND, REAR, 0.6 * e);
      return Object.assign(p, { x0: mix(5.6, 4.6, e), x1: mix(-5.6, -4.6, e), y0: 9 * e, y1: 9 * e, z0: mix(9, 8, e), z1: mix(9, 8, e), hipX: 0.8 * e * sin(a), chX: 1.3 * e * sin(a - 0.8), hdX: 1.8 * e * sin(a - 1.4), hdRoll: 0.14 * e * sin(a - 1), earSide: 0.3 * e * sin(a), happy: e > 0.3 ? 1 : 0, tailSide: 0.4 * e * sin(a * 0.5) });
    },
    dizzy: (t, d) => { // flat on its back with all four paws in the air
      const fall = smooth(0.15, 0.55, t), up = smooth(d - 0.5, d - 0.05, t), k = fall * (1 - up), w = sin(t * 9) * (1 - fall), y = i => k * (3 + 1.6 * sin(t * 7 + i * 1.7));
      return at({ rootRoll: 2.05 * k + 0.12 * w, rootY: 9 * k, hdX: 2 * w, hdYaw: 0.25 * k, hdY: 41.5 - 5 * k, hdRoll: 0.2 * w - 0.3 * k, y0: y(0), y1: y(1), y2: y(2), y3: y(3), tailUp: mix(1.35, 0.3, k), tailSide: 0.3 * sin(t * 4), dizzy: 1 - up > 0.4 ? 1 : 0, ear: 0.2 * k });
    },
  };

  /* The dog's gait, resized for shorter legs. Cats set their paws almost in one line. */
  const gait = (phase, speed, vel, spin, t) => {
    const g = dog.gait(phase, speed, vel, spin, t), run = smooth(330, 560, speed), p = g.p;
    for (let i = 0; i < 4; i++) { p['x' + i] *= mix(0.55, 0.7, run); p['y' + i] *= 0.8; p['z' + i] *= 0.78; }
    Object.assign(p, { hipX: p.hipX * 0.7, hipY: p.hipY * 0.76, hipZ: p.hipZ * 0.75, chY: p.chY * 0.77, chZ: p.chZ * 0.7, hdY: 41.5 + (p.hdY - 45) * 0.85, hdZ: 11 + (p.hdZ - 18) * 0.75,
      tongue: 0, jaw: 0, ear: 0.45 * run, tailUp: mix(1.35, 0.3, run), tailCurl: mix(0.7, 0.5, run), tailSide: sway(t, 0.3) });
    g.rate /= 0.78; // shorter steps
    return g;
  };

  const VOWEL = [[900, 3, 1], [1700, 4, 0.7], [3000, 5, 0.25]];
  return Object.assign({}, dog, {
    stand: STAND, skeleton, shader, moves, gait, length: Object.assign({}, dog.length, { nudge: 0.5, bark: 0.85, jump: 0.85 }), nose: 30, noseY: 40, mouth: [0, -6, 18], says: 'MEOW!', scroll: 'heart',
    sounds: {
      bark: (t, { chirp }) => chirp(t, [[0, 500], [0.1, 780], [0.3, 730], [0.62, 410]], 'sawtooth', 0.75, VOWEL),
      dig: (t, { noise }) => { for (let i = 0; i < 9; i++) noise(t + i * 0.042, 0.035, 170, 1.5, 0.35); }, // purring
      nudge: (t, { noise }) => noise(t + 0.1, 0.12, 1500, 0.8, 0.5), // a swish
    },
    shape(v3, sk, p, yaw, coat) {
      dog.shape((n, a) => { if (n !== 'ear') v3(n, a); }, sk, p, yaw);
      v3('ear', sk.ears.flat(2)); v3('cEye', rgb(coat.eye));
    },
  });
});
