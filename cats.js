/* Cats for the demo page. They are not part of the desktop app. Load this after app/dog-cursor.js.
 * SPDX-License-Identifier: MIT
 */
DogCursor.addPet('cat', {
  // build: extra body width, folded ears, fluff, how flat the face is
  tabby: { name: 'Ginger tabby', fur: '#f0a04b', light: '#fff1dc', ear: '#c96a1e', eye: '#8fc05a', line: '#7d3f12', build: [0, 0, 0, 0], kind: 0 },
  calico: { name: 'Calico', fur: '#fffaf0', light: '#ffffff', ear: '#ee9440', dark: '#3a3331', eye: '#e2b33c', line: '#85735f', build: [0, 0, 0, 0], kind: 1 },
  siamese: { name: 'Siamese', fur: '#f6e8d2', light: '#fbf2e2', ear: '#5a4034', eye: '#4aa8ea', line: '#6a4c3c', build: [-1.4, 0, 0, 0], kind: 2 },
  british: { name: 'British Shorthair', fur: '#8d9bab', light: '#a5b1bf', ear: '#788696', eye: '#f0a52a', line: '#414c59', build: [2.2, 0, 0.15, 0.4], kind: 3 },
  fold: { name: 'Scottish Fold', fur: '#cfc6ba', light: '#fbf6ee', ear: '#8c8177', eye: '#e9b23a', line: '#5f554c', build: [1.4, 1, 0.1, 0.3], kind: 0 },
  persian: { name: 'Persian', fur: '#fdeed6', light: '#fffaf0', ear: '#efcf9f', eye: '#5fb0e8', line: '#97734a', build: [2.6, 0, 1, 1], kind: 3 },
}, ({ dog, V, add, lerp3, clamp, mix, smooth, wag, blink, rgb, TAIL }) => {
  const { sin, cos, abs, max, PI } = Math;
  const shader = `
uniform vec3 body[2], leg[16], tail[${TAIL}], ear[4], neckC, neckN, tag;
uniform vec3 cEye, cDark;
uniform vec4 build; // width, folded ears, fluff, flat face

float dTrunk(vec3 p){
  float w = build.x + build.z * 1.6;
  float d = cone(p, body[0], body[1], 11.2 + w, 11. + w);
  d = smin(d, cone(p, body[1], hc - hy * 6. - hz * 3., 10. + w, 9. + w * .5), 6.);
  if (build.z > .5) d = smin(d, length(p - mix(body[1], hc, .42) - bz * 5.) - 12.5, 5.);
  return d;
}
float dLegs(vec3 p){
  float d = 1e3;
  for (int i = 0; i < 4; i++) {
    vec3 a = leg[i*4], b = leg[i*4+1], c = leg[i*4+2], t = leg[i*4+3];
    float w = build.x * .35 + build.z * .8, l = smin(cone(p, a, b, (i < 2 ? 5.6 : 8.2) + w, 4.7 + w), cone(p, b, c, 4.7 + w, 4. + w), 2.);
    d = min(d, smin(l, cone(p, c, t, 4.3 + w * .6, 4.4 + w * .6), 1.5));
  }
  return d;
}
float dTailC(vec3 p, out float at){
  float d = 1e3; at = 0.;
  for (int i = 0; i < ${TAIL - 1}; i++) {
    vec3 a = tail[i], b = tail[i+1], v = b - a;
    float k = clamp(dot(p - a, v) / dot(v, v), 0., 1.), t = (float(i) + k) / ${TAIL - 1}.;
    float e = length(p - a - v * k) - 3.1 - build.x * .25 - build.z * (2. + 3. * sin(t * 2.8));
    if (e < d) { d = e; at = t; }
  }
  return d;
}
float dSkullC(vec3 q){
  float f = build.w;
  float d = ell(q, vec3(17. + build.x * .5, 14.8 + build.x * .3, 14.4));
  if (build.z > .5) d = smin(d, length(vec3(abs(q.x) - 11.5, q.y + 6., q.z - 1.)) - 7., 5.);
  d = smin(d, length((vec3(abs(q.x), q.yz) - vec3(3.1, -6.4, 12.6 - f * 1.4)) * vec3(1., 1.12, 1.)) - 4.7, 2.4);
  return smin(d, length(q - vec3(0., -9.6 - look.z * 3.6, 11. - f - look.z)) - 3.7, 1.6);
}
float dEarC(vec3 q, float grow){ // a flattened triangle; grow < 0 gives the pink inside
  float d = 1e3;
  for (int i = 0; i < 2; i++) {
    vec3 a = ear[i*2], b = ear[i*2+1], p = q - a, u = b - a;
    vec3 n = normalize(cross(u, vec3(0., 1., 0.)) + vec3(0., 0., .001)); n = build.y > .5 ? vec3(0., .8, .6) : vec3(0., 0., 1.);
    p += n * dot(p, n) * .7;
    d = min(d, cone(p, vec3(0.), u + n * dot(u, n) * .7, 6.6 + grow, 1.3 + grow * .3) / 1.7);
  }
  return d;
}
float dNoseC(vec3 q){ return ell(q - vec3(0., -3.6, 16.9 - build.w * 1.6), vec3(2.3, 1.6, 1.5)); }
float dCollarC(vec3 p){
  if (build.z > .5) return 1e3;
  p -= neckC; float h = dot(p, neckN);
  return length(vec2(length(p - neckN * h) - 10. - build.x * .75, h)) - 1.7;
}
float dBell(vec3 p){ return build.z > .5 ? 1e3 : length(p - tag) - 2.6; }
float map(vec3 p){
  float at, d = smin(smin(dTrunk(p), dLegs(p), 3.2), dTailC(p, at), 2.);
  d = min(d, min(dCollarC(p), dBell(p)));
  float far = length(p - hc) - 34.;
  if (far > 9.) return min(d, far);
  vec3 q = toHead(p);
  return min(d, min(smin(dSkullC(q), dEarC(q, 0.), 1.5), dNoseC(q)));
}

float blob(vec3 q, vec3 c, float r){ return smoothstep(r + .7, r - .7, length(q - c)); }
float band(float v, float w){ return smoothstep(w + .35, w - .35, abs(mod(v, 1.) - .5) * 2.); }

vec3 catEyes(vec3 q, vec3 col, vec3 ink){
  vec3 r = vec3(17. + build.x * .5, 14.8 + build.x * .3, 14.4); vec2 at = vec2(7.9, .9);
  float open = face.x * (1. - face.y);
  if (face.z > .5 || open <= .22 || q.z < 1.) return faceInk(q, col, ink, r, at, 1.);
  vec3 u = normalize(q / r); vec2 g = vec2(atan(u.x, u.z), asin(clamp(u.y, -1., 1.))) * (r.y + .2);
  float s = g.x < 0. ? -1. : 1., aa = px * .9 + .12;
  vec2 e = vec2((abs(g.x) - at.x) * s, g.y - at.y), l = vec2(look.x, look.y) * .8;
  float tilt = e.y - .16 * e.x * s; // the outer corners sit a little higher
  float d = (length(vec2(e.x, tilt) / vec2(4.3, 4.1 * open)) - 1.) * 4. * min(1., open);
  col = mix(col, ink, smoothstep(aa, -aa, d));
  col = mix(col, mix(cEye, cEye * .72, smoothstep(0., 3.5, tilt)), smoothstep(aa, -aa, d + .85));
  vec2 k = vec2(e.x, tilt) - l;
  col = mix(col, ink * .5, smoothstep(aa, -aa, (length(k / vec2(1.9, 3. * open)) - 1.) * 1.9));
  return mix(col, vec3(1.), smoothstep(aa, -aa, length(k - vec2(-1.1, 1.3 * open)) - 1.));
}

vec3 paint(vec3 p){
  vec3 q = toHead(p), ink = mix(cLine * .35, vec3(.09, .06, .07), .7), pink = vec3(.95, .6, .6);
  float at, dl = dTailC(p, at), dn = dNoseC(q), dc = dCollarC(p), dg = dBell(p), ds = dSkullC(q), de = dEarC(q, 0.), db = smin(dTrunk(p), dLegs(p), 3.2);
  float m = min(min(min(dn, dc), min(dg, ds)), min(de, min(db, dl))) + .02;
  bool tabby = kind < .5;
  if (dn < m) return kind > 1.5 && kind < 2.5 ? cEar * .6 : pink * .92;
  if (dg < m) return mix(vec3(1., .8, .2), vec3(.5, .33, .05), smoothstep(.7, .3, abs(dot(p - tag, neckN) + .6)) * step(0., dot(p - tag, bz)));
  if (dc < m) return kind > .5 && kind < 1.5 ? vec3(.2, .55, .5) : kind > 2.5 ? vec3(.78, .24, .3) : vec3(.18, .45, .72);
  if (de < m && de < ds - .2) {
    vec3 c = tabby ? cFur : kind < 1.5 ? (q.x > 0. ? cEar : cDark) : cEar;
    return build.y > .5 ? c : mix(c, pink, smoothstep(.3, -.3, dEarC(q - vec3(0., -.6, 1.4), -2.6)) * step(0., q.z + 1.5));
  }
  if (ds < m) {
    vec3 col = cFur;
    float pad = smoothstep(.7, -.7, length((vec3(abs(q.x), q.yz) - vec3(3.2, -7., 12.)) * vec3(.9, .95, .6)) - 5.6) * step(0., q.z);
    if (tabby) {
      float top_ = smoothstep(4.6, 6.2, q.y) * smoothstep(-8., -5., q.z), x = abs(q.x);
      float marks = smoothstep(1.25, .75, abs(x - 4.6)) * top_ + smoothstep(1.3, .8, x) * top_;
      marks += smoothstep(1., .55, abs(q.y + 2.2 + (x - 13.) * .2)) * smoothstep(12.2, 13.2, x) + smoothstep(1., .55, abs(q.y + 6.4 - (x - 13.) * .1)) * smoothstep(11.4, 12.4, x);
      col = mix(mix(col, cLight, pad), cEar, clamp(marks, 0., 1.) * .9);
    } else if (kind < 1.5) {
      col = mix(col, cEar, blob(q, vec3(11., 9., 6.), 10.5)); col = mix(col, cDark, blob(q, vec3(-12., 9., 3.), 11.));
    } else if (kind < 2.5) col = mix(col, cEar, smoothstep(11.5, 6.5, length((q - vec3(0., -4., 15.)) * vec3(.86, .92, .6))) * .92);
    else col = mix(col, cLight, pad);
    if (look.z > .12 && q.z > 6. && abs(q.y + 9.4 + look.z * 1.6) < look.z * 2.3 && abs(q.x) < 3.6) return vec3(.5, .12, .16);
    if (q.z > 10.) {
      float l = max(abs(q.x) - .34, max(-7.4 - q.y, q.y + 4.4)), w = max(abs(q.y + 7.3 + abs(sin(clamp(abs(q.x), 0., 4.8) * .65)) * .9) - .36, abs(q.x) - 4.8);
      col = mix(col, ink, smoothstep(.3, -.2, min(l, w)) * .9);
    }
    if (q.z > 0.) { // whiskers, drawn on the cheeks
      float x = abs(q.x) - 9., k = min(abs(q.y + 5.2 - x * .16), abs(q.y + 7.6 + x * .06));
      col = mix(col, kind > 1.5 && kind < 2.5 ? cLight : ink, .6 * smoothstep(.34, .12, k) * smoothstep(0., .6, x) * smoothstep(6.8, 5.8, x));
    }
    return catEyes(q, col, ink);
  }
  if (dl < db) {
    if (tabby) return mix(cFur, cEar, max(band(at * 5.5, .42), smoothstep(.86, .9, at)));
    if (kind < 1.5) return mix(cDark, cEar, smoothstep(.48, .54, at));
    return kind < 2.5 ? mix(cFur, cEar, smoothstep(0., .35, at)) : cFur;
  }
  vec3 o = p - body[1], b = vec3(dot(o, bx), dot(o, by), dot(o, bz)), col = cFur;
  float paw = 1e3;
  for (int i = 0; i < 4; i++) paw = min(paw, min(length(p - leg[i*4+2]), length(p - leg[i*4+3])));
  float bib = smoothstep(1., -1., length((b - vec3(0., -1., 11.)) * vec3(1., .72, 1.)) - 8.4);
  if (tabby) {
    col = mix(col, cEar, band(b.z * .155 + abs(b.x) * .02, .36) * smoothstep(-5., -1., b.y + 1.5) * smoothstep(7., 3., b.z) * .9);
    return mix(col, cLight, max(bib, smoothstep(6.6, 5.4, paw)));
  }
  if (kind < 1.5) {
    col = mix(col, cEar, blob(b, vec3(8., 7., -4.), 9.)); col = mix(col, cDark, blob(b, vec3(-8., 8., -13.), 10.));
    return mix(col, cEar, blob(b, vec3(9., 2., -25.), 8.));
  }
  if (kind < 2.5) return mix(col, cEar, smoothstep(12., 6.5, paw) * .95);
  return mix(col, cLight, bib);
}`;

  /* The dog's skeleton with pointed ears and a longer tail. */
  const skeleton = (p, yaw) => {
    const sk = dog.skeleton(p, yaw), t = sk.tail;
    sk.tail = t.map(q => lerp3(t[0], q, 1.16));
    const back = clamp(p.ear, 0, 1);
    sk.ears = [1, -1].map(s => { const e = clamp(back + 0.5 * s * p.earSide, -0.2, 1); return [V(s * 9.6, 8.4, 0), lerp3(V(s * 13.4, 22.5, -0.5), V(s * 21, 13.5, -5), e)]; });
    sk.folded = [1, -1].map(s => [V(s * 9.4, 10.6, 2), V(s * 11.6, 10.4 + 3 * back, 10)]);
    return sk;
  };

  const M = dog.moves, LAZY = { tongue: 0, jaw: 0, tailUp: 1.75, tailCurl: -1.7 };
  const stand = Object.assign({}, dog.stand, { tailUp: 1.75, tailCurl: -1.7 });
  const as = (move, more) => (t, d) => { const p = Object.assign(move(t, d), LAZY); return Object.assign(p, more && more(t, d, p)); };
  const sway = (t, a = 0.5) => a * sin(t * 1.9) + 0.12 * sin(t * 4.3);
  const moves = {
    idle: as(M.idle, t => ({ hipX: 0, tailSide: sway(t), hdYaw: 0.22 * sin(t * 0.8), eye: blink(t) })),
    sit: as(M.sit, t => ({ hipY: 12.5, chY: 27, hdY: 48.5 + 0.7 * sin(t * 2.4), x0: 4, x1: -4, z0: 9, z1: 9, tailUp: -0.1, tailCurl: 0.5, tailSide: 0.75 + 0.12 * sin(t * 2.2), eye: blink(t) })),
    sleep: t => { // a loaf: paws tucked in, tail around the side
      const b = sin(t * 1.5);
      return Object.assign({}, stand, { hipY: 12.5 + 0.7 * b, hipZ: -9, chY: 13 + 0.8 * b, chZ: 7, hdY: 23 + 0.8 * b, hdZ: 17, hdPitch: 0.18, hdRoll: 0.08,
        x0: 5, x1: -5, z0: 13, z1: 13, x2: 9, x3: -9, z2: -4, z3: -4, tailUp: 0, tailCurl: 0.3, tailSide: 0.9, eye: 0, ear: 0.25 * smooth(0.96, 1, sin(t * 0.9)) });
    },
    nudge: as(M.nudge, (t, d, p) => { const k = sin(PI * clamp(t / d, 0, 1)); return { hdRoll: 0.45 * k, hdX: 3 * k, hdYaw: -0.25 * k, tailSide: 0.4 * sin(t * 9), ear: 0.2 * k, happy: k > 0.35 ? 1 : 0 }; }),
    bark: (t, d) => { // one long meow
      const k = t / d, on = smooth(0, 0.2, k) * (1 - smooth(0.62, 0.95, k));
      return Object.assign({}, stand, { hdY: 45 + 3 * on, hdZ: 18 + 2 * on, hdPitch: -0.32 * on, chY: 24 + on, jaw: on, eye: 1 - 0.45 * on, tailSide: 0.3 * sin(t * 7) });
    },
    jump: as(M.jump, (t, d, p) => ({ jaw: 0, tailUp: 0.7, tailSide: 0.3 * sin(t * 8) })),
    dig: t => { // kneading with both front paws
      const a = t * PI * 2 * 1.5, l = max(0, sin(a)), r = max(0, -sin(a));
      return Object.assign({}, stand, { chY: 21, chZ: 9, hdY: 38 + 0.8 * sin(a * 2), hdZ: 20, hdPitch: 0.24, chX: 0.9 * sin(a), hdX: 0.6 * sin(a), hipY: 21,
        x0: 6, x1: -6, z0: 20 + 1.5 * l, z1: 20 + 1.5 * r, y0: 6 * l, y1: 6 * r, happy: 1, tailSide: sway(t, 0.6) });
    },
    chase: as(M.chase, () => ({ tailUp: 0.4, tailCurl: 0.3, tailSide: 1, ear: 0.2 })),
    shake: as(M.shake, (t, d, p) => ({ tailSide: 0.8 * p.earSide })),
    dizzy: as(M.dizzy, (t, d, p) => ({ jaw: 0.3 * (p.dizzy ? 1 : 0), tailSide: 0.4 * sin(t * 4) })),
  };
  const gait = (phase, speed, vel, spin, t) => {
    const g = dog.gait(phase, speed, vel, spin, t), run = smooth(330, 560, speed), p = g.p;
    Object.assign(p, { tongue: 0, jaw: 0, ear: 0.55 * run, tailUp: mix(1.7, 0.35, run), tailCurl: mix(-1.6, 0.5, run), tailSide: sway(t, 0.35) });
    for (let i = 0; i < 4; i++) p['x' + i] *= mix(0.62, 0.85, run); // cats set their paws almost in one line
    return g;
  };

  const VOWEL = [[900, 3, 1], [1700, 4, 0.7], [3000, 5, 0.25]];
  return Object.assign({}, dog, {
    stand, skeleton, shader, moves, gait, length: Object.assign({}, dog.length, { bark: 0.85 }), nose: 36, noseY: 41, mouth: [0, -8, 14], says: 'MEOW!', scroll: 'heart',
    sounds: {
      bark: (t, { chirp }) => chirp(t, [[0, 520], [0.1, 820], [0.3, 760], [0.62, 430]], 'sawtooth', 0.75, VOWEL),
      dig: (t, { noise }) => { for (let i = 0; i < 9; i++) noise(t + i * 0.042, 0.035, 170, 1.5, 0.35); }, // purring
      nudge: (t, { chirp }) => chirp(t + 0.04, [[0, 480], [0.07, 640], [0.16, 700]], 'triangle', 0.2),
    },
    shape(v3, sk, p, yaw, coat, v4) {
      dog.shape((n, a) => { if (n !== 'ear') v3(n, a); }, sk, p, yaw);
      v3('ear', (coat.build[1] ? sk.folded : sk.ears.map(([a, b]) => [a, lerp3(a, b, 1 - 0.32 * coat.build[3])])).flat(2)); // flat-faced breeds have short ears v3('cEye', rgb(coat.eye)); v3('cDark', rgb(coat.dark || coat.ear)); v4('build', coat.build);
    },
  });
});
