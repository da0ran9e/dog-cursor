/* Cats for the demo page. They are not part of the desktop app. Load this after app/dog-cursor.js.
 * SPDX-License-Identifier: MIT
 */
DogCursor.addPet('cat', {
  // eye: the glow at the bottom of the eye. build: extra body width, folded ears, fluff, slim (long thin tail, tall ears, no collar)
  blackcat: { name: 'Black cat', fur: '#1f1b22', light: '#1f1b22', ear: '#1f1b22', eye: '#f2b93b', line: '#5a5261', build: [-0.8, 0, 0, 1], kind: 4 },
  tabby: { name: 'Ginger tabby', fur: '#f7b566', light: '#fff6e6', ear: '#dd7f2c', eye: '#8a5a1c', line: '#6e3413', build: [0, 0, 0, 0], kind: 0 },
  calico: { name: 'Calico', fur: '#fffaf2', light: '#ffffff', ear: '#f4a24e', dark: '#54484a', eye: '#4a7f5c', line: '#5a4038', build: [0, 0, 0, 0], kind: 1 },
  siamese: { name: 'Siamese', fur: '#fbf0df', light: '#fff8ec', ear: '#7a5a4c', eye: '#3f9be6', line: '#4f372d', build: [-0.6, 0, 0, 0], kind: 2 },
  british: { name: 'British Shorthair', fur: '#a3b1c2', light: '#c3cedb', ear: '#8c9bae', eye: '#c9822a', line: '#3c4757', build: [1.2, 0, 0, 0], kind: 3 },
  fold: { name: 'Scottish Fold', fur: '#d9d0c6', light: '#fffaf3', ear: '#a89b90', eye: '#8f6a2c', line: '#51463f', build: [0.8, 1, 0, 0], kind: 0 },
  persian: { name: 'Persian', fur: '#fffaf5', light: '#ffffff', ear: '#fdeee4', eye: '#3a5fae', line: '#5b3a3a', build: [1, 0, 1, 0], kind: 3 },
}, ({ dog, V, add, sub, unit, rotor, lerp3, clamp, mix, smooth, wag, blink, rgb, TAIL }) => {
  const { sin, cos, abs, max, PI } = Math;
  const shader = `
uniform vec3 body[2], leg[16], tail[${TAIL}], ear[4], neckC, neckN, tag;
uniform vec3 cEye, cDark;
uniform vec4 build; // width, folded ears, fluff, slim

float dTrunk(vec3 p){
  float w = build.x + build.z;
  return smin(cone(p, body[0], body[1], 10.4 + w, 9.2 + w), cone(p, body[1], hc - hy * 9. - hz * 2., 9. + w, 9. + w), 5.);
}
float dLegs(vec3 p){
  float d = 1e3;
  for (int i = 0; i < 4; i++) d = min(d, smin(cone(p, leg[i*4], leg[i*4+2], (i < 2 ? 4.6 : 6.) + build.z * .5, 4.5), cone(p, leg[i*4+2], leg[i*4+3], 4.5, 4.3), 1.5));
  return d;
}
float dTailC(vec3 p, out float at){ // short and plump, thickest near the tip
  float d = 1e3; at = 0.;
  for (int i = 0; i < ${TAIL - 1}; i++) {
    vec3 a = tail[i], b = tail[i+1], v = b - a;
    float k = clamp(dot(p - a, v) / dot(v, v), 0., 1.), t = (float(i) + k) / ${TAIL - 1}.;
    float e = length(p - a - v * k) - 3.2 - (2.6 + build.z * 1.8 - build.w * 3.) * smoothstep(0., .8, t);
    if (e < d) { d = e; at = t; }
  }
  return d;
}
float dSkullC(vec3 q){ // wide, low and flat in front, with full cheeks and no muzzle
  vec3 r = vec3(24. + build.x * .5, 18.4, 18.), u = abs(q) / r;
  float d = (pow(pow(u.x, 2.5) + pow(u.y, 2.5) + pow(u.z, 2.5), .4) - 1.) * 16.5;
  return smin(d, ell(vec3(abs(q.x) - 14., q.y + 6.5, q.z - 1.5), vec3(12. + build.z * 1.5, 10.8, 13.)), 5.);
}
float dEarC(vec3 q){ // small, wide-set, with round tips
  float d = 1e3;
  for (int i = 0; i < 2; i++) {
    vec3 a = ear[i*2], b = ear[i*2+1], p = q - a, u = b - a, n = build.y > .5 ? vec3(0., .75, .66) : vec3(0., 0., 1.);
    p += n * dot(p, n) * .6;
    d = min(d, cone(p, vec3(0.), u + n * dot(u, n) * .6, 8.4, 3.9) / 1.6);
  }
  return d;
}
float dCollarC(vec3 p){
  if (build.w > .5) return 1e3;
  p -= neckC; float h = dot(p, neckN);
  return length(vec2(length(p - neckN * h) - 9.8 - build.x - build.z, h)) - 1.7;
}
float dBell(vec3 p){ return build.w > .5 ? 1e3 : length(p - tag) - 2.7; }
float map(vec3 p){
  float at, d = smin(smin(dTrunk(p), dLegs(p), 2.4), dTailC(p, at), 2.);
  d = min(d, min(dCollarC(p), dBell(p)));
  float far = length(p - hc) - 40.;
  if (far > 9.) return min(d, far);
  vec3 q = toHead(p);
  return min(d, smin(dSkullC(q), dEarC(q), 4.));
}

float blob(vec3 q, vec3 c, float r){ return smoothstep(r + .7, r - .7, length(q - c)); }
float band(float v, float w){ return smoothstep(w + .35, w - .35, abs(mod(v, 1.) - .5) * 2.); }
float oval(vec2 e, vec2 r){ return (length(e / r) - 1.) * min(r.x, r.y); }

/* The face is drawn flat on the front of the head: low, wide-set eyes, blush and a small w for a mouth. */
vec3 catFace(vec3 q, vec3 col, vec3 ink, vec3 lip){
  if (q.z < 2.) return col;
  float s = q.x < 0. ? -1. : 1., aa = px * .9 + .12, x = abs(q.x);
  vec2 b = vec2(x - 16.6, q.y + 7.4);
  col = mix(col, vec3(1., .62, .52), (.62 - .34 * build.w) * smoothstep(1.2, -1.4, oval(b, vec2(5., 3.7))));
  float dash = 1e3;
  for (int i = -1; i < 2; i++) { vec2 k = b - vec2(float(i) * 2.5, 0.); dash = min(dash, max(abs(k.x + k.y * .25) - .42, abs(k.y) - 1.25)); }
  col = mix(col, vec3(.9, .36, .3), (.75 - .4 * build.w) * smoothstep(aa, -aa, dash));
  col = mix(col, vec3(.93, .5, .48), smoothstep(aa, -aa, oval(q.xy - vec2(0., -4.6), vec2(1.5, .95))));
  if (look.z > .12) {
    float o = oval(q.xy - vec2(0., -8. - look.z * 1.6), vec2(3., .8 + 2.8 * look.z));
    col = mix(col, lip, smoothstep(aa, -aa, o - .5));
    col = mix(col, mix(vec3(.72, .2, .24), vec3(.98, .58, .58), smoothstep(-8.6, -10.2, q.y)), smoothstep(aa, -aa, o + .4));
  } else col = mix(col, lip, smoothstep(aa, -aa, abs(length(vec2(x - 2.1, min(q.y + 7.4, 0.))) - 2.1) - .5 + max(0., q.y + 7.4) * 2.));
  vec2 e = vec2(x - 10., q.y + 2.6);
  if (face.z > .5) {
    float l = length(e), an = atan(e.y, e.x * s) + face.w;
    return mix(col, ink, smoothstep(aa, -aa, max(abs(mod(l - an * .32 + 1., 2.) - 1.) - .48, l - 4.4)));
  }
  float open = face.x * (1. - face.y);
  if (open <= .22) {
    float bow = face.y > .5 ? -1. : 1.;
    return mix(col, ink, smoothstep(aa, -aa, max(abs(e.y - bow * (e.x * e.x * .13 - 1.2)) - .75, abs(e.x) - 3.8)));
  }
  e = vec2(e.x * s, e.y) - look.xy * .7;
  float d = oval(e, vec2(4.1, 4.4 * open) + .4 * build.w);
  if (build.w > .5) { // golden eyes with wide pupils
    col = mix(col, mix(cEye, cEye * vec3(1., .82, .5), smoothstep(-1., 4., e.y)), smoothstep(aa, -aa, d));
    col = mix(col, vec3(.07, .05, .08), smoothstep(aa, -aa, oval(e - look.xy * .5, vec2(2.7, 3.2 * open))));
  } else col = mix(col, mix(ink, cEye, smoothstep(.2, -4.2, e.y) * smoothstep(-.3, -1.1, d)), smoothstep(aa, -aa, d));
  col = mix(col, vec3(1.), smoothstep(aa, -aa, length(e - vec2(-1.2, 1.9 * open)) - 1.3 * open));
  return mix(col, vec3(1.), .8 * smoothstep(aa, -aa, length(e - vec2(1.5, .3)) - .55));
}

vec3 paint(vec3 p){
  vec3 q = toHead(p), ink = mix(cLine * .3, vec3(.1, .08, .13), .75);
  float at, dl = dTailC(p, at), dc = dCollarC(p), dg = dBell(p), ds = dSkullC(q), de = dEarC(q), db = smin(dTrunk(p), dLegs(p), 2.4);
  float m = min(min(min(dc, dg), min(ds, de)), min(db, dl)) + .02;
  bool tabby = kind < .5, siam = kind > 1.5 && kind < 2.5;
  if (dg < m) return mix(vec3(1., .8, .2), vec3(.5, .33, .05), smoothstep(.7, .3, abs(dot(p - tag, neckN) + .6)) * step(0., dot(p - tag, bz)));
  if (dc < m) return kind > .5 && kind < 1.5 ? vec3(.25, .62, .56) : kind > 2.5 ? vec3(.86, .33, .37) : vec3(.27, .52, .8);
  if (min(ds, de) < m + .9 && min(ds, de) < min(db, dl)) {
    vec3 col = cFur; float x = abs(q.x);
    if (tabby) {
      float top_ = smoothstep(6.4, 8., q.y + x * .12) * smoothstep(-13., -9., q.z);
      float marks = (smoothstep(1.5, 1., abs(x - 5.2)) + smoothstep(1.6, 1.1, x)) * top_;
      marks += smoothstep(1.2, .7, abs(q.y - .6 + (x - 20.) * .15)) * smoothstep(18.6, 20., x) + smoothstep(1.2, .7, abs(q.y + 4.6)) * smoothstep(22.6, 23.6, x);
      col = mix(col, cLight, smoothstep(1., -1., oval(q.xy - vec2(0., -10.5), vec2(11.5, 7.5))) * step(0., q.z));
      col = mix(col, cEar, clamp(marks, 0., 1.) * .85);
    } else if (kind < 1.5) {
      col = mix(col, cEar, blob(q, vec3(18., 16., 3.), 14.5)); col = mix(col, cDark, blob(q, vec3(-19., 16., 1.), 14.));
    } else if (siam) {
      col = mix(col, cEar, .8 * smoothstep(1.25, .55, length((q.xy - vec2(0., -5.5)) / vec2(11.5, 9.))) * step(0., q.z));
      col = mix(col, cEar, smoothstep(13.5, 17.5, q.y + max(0., x - 12.) * .25));
    } else col = mix(col, cLight, smoothstep(1., -1., oval(q.xy - vec2(0., -10.5), vec2(11.5, 7.5))) * step(0., q.z));
    if (build.y < .5) for (int i = 0; i < 2; i++) { // peach inside the ears
      vec3 a = ear[i*2], b = ear[i*2+1]; vec2 u = normalize(b.xy - a.xy), k = q.xy - mix(a.xy, b.xy, .52); k = vec2(dot(k, vec2(u.y, -u.x)), dot(k, u));
      col = mix(col, vec3(1., .74, .64), smoothstep(.5, -.5, oval(k, vec2(4.3 - k.y * .28, 5.2))) * step(a.z - .5, q.z));
    } else if (de < ds - .4) col = mix(col, cEar, .4); // folded ears
    if (kind > 3.5) return catFace(q, col, cEye, vec3(.86, .56, .56));
    return catFace(q, col, ink, siam ? ink : mix(ink, vec3(.72, .25, .22), .6));
  }
  if (dl < db) {
    if (tabby) return mix(cFur, cEar, max(band(at * 4., .42), smoothstep(.86, .9, at)) * .9);
    if (kind < 1.5) return mix(cDark, cEar, smoothstep(.48, .54, at));
    return siam ? mix(cFur, cEar, smoothstep(0., .4, at)) : cFur;
  }
  vec3 o = p - body[1], b = vec3(dot(o, bx), dot(o, by), dot(o, bz)), col = cFur;
  float paw = 1e3;
  for (int i = 0; i < 4; i++) paw = min(paw, min(length(p - leg[i*4+2]), length(p - leg[i*4+3])));
  float bib = smoothstep(1., -1., length((b - vec3(0., -1., 9.)) * vec3(1., .72, 1.)) - 6.6);
  if (tabby) {
    col = mix(col, cEar, band(b.z * .19, .38) * smoothstep(-4., 0., b.y) * smoothstep(5., 1., b.z) * .85);
    return mix(col, cLight, max(bib, smoothstep(5.8, 4.8, paw)));
  }
  if (kind < 1.5) {
    col = mix(col, cEar, blob(b, vec3(8., 5., -3.), 7.)); col = mix(col, cDark, blob(b, vec3(-7., 5., -9.), 8.));
    return mix(col, cEar, blob(b, vec3(8., 0., -18.), 7.));
  }
  return siam ? mix(col, cEar, smoothstep(9., 5., paw) * .95) : mix(col, cLight, bib);
}`;

  /* Poses use the dog's numbers. This skeleton turns them into a cat with a big head, a small body and stubby legs. */
  const skeleton = (p, yaw) => {
    const R = rotor(yaw, p.rootPitch, p.rootRoll), PIV = 14;
    const put = v => { const q = R([v[0], v[1] - PIV, v[2]]); return [q[0], q[1] + PIV + p.rootY * 0.9, q[2]]; };
    const hip = V(p.hipX * 0.7, p.hipY * 0.56, p.hipZ * 0.55), chest = V(p.chX * 0.7, p.chY * 0.6, p.chZ * 0.55);
    const legs = [0, 1, 2, 3].map(i => {
      const front = i < 2, s = i % 2 ? -1 : 1, top = add(front ? chest : hip, V(s * 5.4, -2, front ? 2 : -1));
      const foot = V(p['x' + i] * 0.84, p['y' + i] * 0.7 + 4.4, p['z' + i] * 0.66);
      return { hip: put(top), knee: put(lerp3(top, foot, 0.5)), paw: put(foot), toe: put(add(foot, V(s * 0.3, -0.2, 2.2))) };
    });
    const tail = [];
    let q = add(hip, V(0, 2, -7)), a = p.tailUp;
    for (let i = 0; i < TAIL; i++) {
      tail.push(put(q));
      const side = p.tailSide * (0.35 + i * 0.22);
      q = add(q, V(sin(side) * 4.2, sin(a) * 4.2 * cos(side), -cos(a) * 4.2 * cos(side)));
      a += p.tailCurl / TAIL;
    }
    const H = rotor(p.hdYaw - 0.75 * sin(yaw), p.hdPitch - 0.22, p.hdRoll), ax = [V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)].map(v => R(H(v)));
    // The face is flat, so from the side the head turns towards the viewer to keep it in sight.
    const hc = put(V(p.hdX * 0.8, 38.5 + (p.hdY - 45) * 0.74, 6 + (p.hdZ - 18) * 0.6));
    const ears = [1, -1].map(s => {
      const e = clamp(p.ear + s * p.earSide, -0.2, 1);
      return [V(s * 14.5, 11.5, 0), lerp3(V(s * 18.5, 24, 0), V(s * 27, 15, -4), e)];
    });
    return { hip: put(hip), chest: put(chest), head: hc, ax, legs, tail, ears,
      folded: [1, -1].map(s => [V(s * 14, 13, 4), V(s * 17.5, 12.6 + 3 * clamp(p.ear, 0, 1), 12)]),
      headPt: v => add(add(add(hc, ax[0], v[0]), ax[1], v[1]), ax[2], v[2]) };
  };

  const M = dog.moves, LAZY = { tongue: 0, jaw: 0, tailUp: 0.75, tailCurl: 1.5 };
  const stand = Object.assign({}, dog.stand, { tailUp: 0.75, tailCurl: 1.5 });
  const as = (move, more) => (t, d) => { const p = Object.assign(move(t, d), LAZY); return Object.assign(p, more && more(t, d, p)); };
  const sway = (t, a = 0.5) => a * sin(t * 1.9) + 0.12 * sin(t * 4.3);
  const moves = {
    idle: as(M.idle, t => ({ hipX: 0, tailSide: 0.55 + sway(t, 0.35), hdYaw: 0.22 * sin(t * 0.8), eye: blink(t) })),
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
    dizzy: as(M.dizzy, (t, d, p) => ({ rootRoll: p.rootRoll * 0.78, rootY: p.rootRoll * 4, jaw: 0.3 * (p.dizzy ? 1 : 0), tailSide: 0.4 * sin(t * 4) })),
  };
  const gait = (phase, speed, vel, spin, t) => {
    const g = dog.gait(phase, speed, vel, spin, t), run = smooth(330, 560, speed), p = g.p;
    Object.assign(p, { tongue: 0, jaw: 0, ear: 0.55 * run, tailUp: mix(0.8, 0.35, run), tailCurl: mix(1.5, 0.5, run), tailSide: sway(t, 0.35) });
    for (let i = 0; i < 4; i++) p['x' + i] *= mix(0.62, 0.85, run); // cats set their paws almost in one line
    g.rate /= 0.66; // shorter steps
    return g;
  };

  const VOWEL = [[900, 3, 1], [1700, 4, 0.7], [3000, 5, 0.25]];
  return Object.assign({}, dog, {
    stand, skeleton, shader, moves, gait, length: Object.assign({}, dog.length, { bark: 0.85 }), nose: 25, noseY: 34, mouth: [0, -7, 17], says: 'MEOW!', scroll: 'heart',
    sounds: {
      bark: (t, { chirp }) => chirp(t, [[0, 520], [0.1, 820], [0.3, 760], [0.62, 430]], 'sawtooth', 0.75, VOWEL),
      dig: (t, { noise }) => { for (let i = 0; i < 9; i++) noise(t + i * 0.042, 0.035, 170, 1.5, 0.35); }, // purring
      nudge: (t, { chirp }) => chirp(t + 0.04, [[0, 480], [0.07, 640], [0.16, 700]], 'triangle', 0.2),
    },
    shape(v3, sk, p, yaw, coat, v4) {
      const own = { tail: 1, ear: 1, neckC: 1, neckN: 1, tag: 1 };
      dog.shape((n, a) => { if (!own[n]) v3(n, a); }, sk, p, yaw);
      const n = unit(sub(sk.head, sk.chest)), fwd = rotor(yaw, p.rootPitch, p.rootRoll)(V(0, 0, 1)), c = add(sk.chest, n, 5.5);
      const out = unit(add(fwd, n, -(fwd[0] * n[0] + fwd[1] * n[1] + fwd[2] * n[2])));
      v3('neckC', c); v3('neckN', n); v3('tag', add(add(c, out, 11 + coat.build[0] + coat.build[2]), n, -2.5));
      const slim = coat.build[3], t = sk.tail;
      v3('tail', t.map(q => lerp3(t[0], q, 1 + 0.45 * slim)).flat());
      v3('ear', (coat.build[1] ? sk.folded : sk.ears.map(([a, b]) => [a, lerp3(a, b, 1 + 0.28 * slim)])).flat(2));
      v3('cEye', rgb(coat.eye)); v3('cDark', rgb(coat.dark || coat.ear)); v4('build', coat.build);
    },
  });
});
