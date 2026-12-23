// The gorilla: big hands, long arms, a plain face, and nothing below the belly. One mesh each, built from rings when the page opens.
// Arms are solved from hand poses, the body hangs from the head and swings along behind. The same arms are used for your own.
import * as THREE from 'three';
import { U, COMMON } from './material.js';
import { Shape, grain } from './shape.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), M4 = () => new THREE.Matrix4(), { clamp, lerp, smoothstep } = THREE.MathUtils;
// ---------------------------------------------------------------- drawing anything with bones
export const SKIN_V = n => /* glsl */`
in vec4 bi, bw, col, msk; uniform vec4 uB[${n * 3}]; out vec3 vP, vN, vR; out vec4 vC, vM; out vec2 vUv;
void main(){
  ivec4 b = ivec4(bi + .5) * 3; vec4 k = bw / dot(bw, vec4(1.)), p = vec4(position, 1.);       // byte weights never add up to exactly one
  vec4 r0 = uB[b.x] * k.x + uB[b.y] * k.y + uB[b.z] * k.z + uB[b.w] * k.w, r1 = uB[b.x + 1] * k.x + uB[b.y + 1] * k.y + uB[b.z + 1] * k.z + uB[b.w + 1] * k.w, r2 = uB[b.x + 2] * k.x + uB[b.y + 2] * k.y + uB[b.z + 2] * k.z + uB[b.w + 2] * k.w;
  vec3 n = normal.xyz; vP = (modelMatrix * vec4(dot(r0, p), dot(r1, p), dot(r2, p), 1.)).xyz; vN = mat3(modelMatrix) * vec3(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n)); vR = position; vC = col; vM = msk; vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
export const AMB = /* glsl */`uniform vec3 uAmb[6]; vec3 amb(vec3 n){ vec3 q = n * n; return q.x * uAmb[n.x > 0. ? 0 : 1] + q.y * uAmb[n.y > 0. ? 2 : 3] + q.z * uAmb[n.z > 0. ? 4 : 5]; }`;
// the light on the camera
export const LAMP = /* glsl */`vec3 lampOn(vec3 P, vec3 N){ vec3 l = uLampP - P; float d2 = dot(l, l); l /= sqrt(d2); return uLampC * (smoothstep(uLampA.x, uLampA.y, dot(-l, uLampD)) + .05) / (d2 + .35) * max(dot(N, l), 0.); }`;
const FRAG = /* glsl */`
${COMMON}
${AMB}
${LAMP}
in vec3 vP, vN, vR; in vec4 vC, vM; in vec2 vUv; out vec4 o; uniform sampler2D tGrain; uniform float uHot, uLid; uniform vec2 uGaze; uniform vec3 uFurC, uSkinC, uHotC;
// drawn on squared paper: up close you see the squares, from further off only what they show
vec3 face(vec2 p, vec3 sk, float ao, bool eyes){
  float cell = .0036, fw = max(length(fwidth(p)) * .7, 1e-5), far = smoothstep(.30, .75, fw / cell), w = max(fw, .0007); vec2 q = mix((floor(p / cell) + .5) * cell, p, far); float s = q.x < 0. ? -1. : 1.; vec3 c = sk;
  vec2 e = vec2(abs(q.x) - .0465, q.y - .0125) / vec2(.0236, .0256); float r = length(e), k = w / .0235, lid = mix(.60, -.95, uLid);
  if (eyes && r < 1.5) {
    vec2 g = vec2(uGaze.x * s, uGaze.y) * .95; float in1 = 1. - smoothstep(1. - k, 1. + k, r), pu = 1. - smoothstep(.74 - k, .74 + k, length((e - g) * vec2(1., 1.04))), gl = 1. - smoothstep(.17 - k * .6, .17 + k * .6, length(e - g - vec2(-.21 * s, .27))), up = smoothstep(lid - k, lid + k, e.y);
    vec3 ey = mix(vec3(.50, .48, .43), vec3(.020, .015, .013), pu) * (.55 + .45 * ao); ey = mix(ey, vec3(.95), gl * .9); ey = mix(ey, sk * .80, up); float ring = smoothstep(1. - 2.2 * k - .12, 1., r) * in1; ey = mix(ey, sk * .30, ring * .8); c = mix(c, ey, in1); }
  vec2 n = vec2(abs(q.x) - .0165, q.y + .0315) / vec2(.0072, .0056); c *= mix(1., .28, 1. - smoothstep(1. - w / .006, 1. + w / .006, length(n)));
  return c; }
void main(){
  float close = distance(cameraPosition, vP); if (close < .19 && hash(gl_FragCoord.xy) > smoothstep(.08, .19, close)) discard;      // right in front of your eyes it would only be in the way
  vec3 N = normalize(vN), Vw = normalize(cameraPosition - vP); vec4 g = texture(tGrain, vUv); float skin = vM.x, ao = vM.y; vec3 tone = vC.rgb * vC.rgb * 2.;
  vec3 fur = uFurC * mix(.60, 1.40, g.r) * mix(.88, 1.14, g.g), sk = uSkinC * mix(.90, 1.10, g.g) * mix(.955, 1.045, g.b), alb = tone * mix(fur, sk, skin);
  if (vM.z > .5) alb = face(vUv, alb, ao, vM.z > .85);
  float nv = max(dot(N, Vw), 0.), rim = (1. - nv) * (1. - nv); rim *= rim; vec3 c = alb * amb(N) * ao + amb(-Vw) * rim * mix(.05, .035, skin) * ao + amb(reflect(-Vw, N)) * (.012 + .05 * rim) * skin * ao;
  c += (alb + .012) * glowAt(vP, N, .30) * ao;
  // it: lit from inside like a failing sign, by a picture that will not hold still
  if (uHot > 0.) { float t = floor(uTime * 12.); vec2 sq = floor(vUv * 64.); float n = hash(sq + t * 7.3), b = smoothstep(.70, 1., sin(vP.y * 11. - uTime * 5.)), crust = smoothstep(.42, .60, g.r * .55 + g.g * .45), h = (.30 + .95 * crust + .45 * n * n + .55 * b) * mix(1., .34, skin) * mix(.55, 1., ao) + rim * 1.3; if (vM.z > .5) h *= .5; c = c * (1. - .72 * min(uHot, 1.)) + mix(uHotC, uHotC * vec3(1.05, 3.2, 1.6), crust * .55 + b * .3) * uHot * h; }
  if (uLampC.r > 0.) c += lampOn(vP, N) * alb * ao;
  o = finish(fogIt(c, vP, cameraPosition)); }`;

// ---------------------------------------------------------------- modelling
const J = (y, z = 0) => [0, y, z], HS = 1.13, EYES = [0, .7935, -.185], grow = p => p.map((v, i) => EYES[i] + (v - EYES[i]) * HS), flatly = p => [p[0] / HS, (p[1] - EYES[1]) / HS];
export const BODY = [['pelvis', -1, J(.10, .012)], ['spine', 0, J(.25)], ['chest', 1, J(.42)], ['neck', 2, J(.585, .03)], ['head', 3, J(.66, .02)], ['jaw', 4, grow([0, .738, -.085])]];
const AY = .55, X0 = .30, XE = .655, XH = 1.01, FZ = [-.0505, 0, .0505], F0 = 1.150, F1 = 1.206;
// right arm, stretched out sideways. three thick fingers and a thumb
export const ARM = { bones: [['upper', -1, [X0, AY, 0]], ['fore', 0, [XE, AY, 0]], ['hand', 1, [XH, AY, 0]], ['f0a', 2, [F0, AY - .004, FZ[0]]], ['f0b', 3, [F1, AY - .004, FZ[0] - .002]], ['f1a', 2, [F0, AY - .004, FZ[1]]], ['f1b', 5, [F1 + .008, AY - .004, FZ[1]]], ['f2a', 2, [F0, AY - .004, FZ[2]]], ['f2b', 7, [F1, AY - .004, FZ[2] + .002]], ['ta', 2, [1.050, AY - .013, -.058]], ['tb', 9, [1.077, AY - .019, -.094]]],
  // which bones, which finger it listens to, how far each joint bends
  fingers: [[[3, 4], [0], [1.30, 1.60]], [[5, 6], [1], [1.35, 1.65]], [[7, 8], [2, 3], [1.35, 1.60]], [[9, 10], [4], [.45, .80], 1]] };
const step = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, two = (a, b, k) => k <= 0 ? [[a, 1]] : k >= 1 ? [[b, 1]] : [[a, 1 - k], [b, k]];
function modelBody(S) {
  const skin = { m: 1 }, dark = (t, o = {}) => ({ m: 1, t, ...o });
  // trunk: a barrel that ends in a stub
  const T = [[.000, .048, .040, .044, .012, 0], [.026, .100, .084, .090, .012, 0], [.085, .134, .108, .118, .010, 0], [.165, .155, .120, .134, .006, .5], [.245, .176, .130, .146, .002, 1], [.312, .197, .140, .157, 0, 1.4], [.345, .214, .166, .161, 0, 1.6], [.425, .242, .186, .170, 0, 2], [.505, .252, .184, .175, .004, 2], [.575, .226, .150, .164, .012, 2], [.632, .168, .108, .132, .022, 2.3], [.672, .110, .074, .092, .026, 3], [.700, .070, .05, .06, .028, 3]];
  const at = T.map(([y, x, f, b, z, k]) => ({ c: [0, y, z], u: [x, 0, 0], w: [0, 0, -f], w2: [0, 0, -b], e: 2.25, b: two(Math.floor(k), Math.floor(k) + 1, k % 1), fix: p => { if (p[2] < -.05 && y > .33 && y < .56) { const q = Math.abs(p[0]); p[2] += q < .01 ? .020 : q < .17 ? -.012 : 0; } return p; } }));
  const bare = (k, i) => { const y0 = T[k]?.[0], a = i === 2 || i === 3, b = i === 1 || i === 4; return y0 > .33 && y0 < .55 && (a || b) || a && y0 > .16 && y0 < .33; };
  S.tube(at, 12, (k, i) => bare(k, i) ? { m: 1, t: k < 5 ? .86 : 1.04, o: k === 5 ? .62 : 1, s: k < 6 ? 11 : 12 } : { m: 0, t: p => lerp(.74, 1.08, step(.0, .55, p[1])) + .30 * step(.06, .14, p[2]) * step(.22, .40, p[1]), o: p => lerp(.62, 1, step(.0, .20, p[1])) * lerp(1, .50, step(.60, .70, p[1])) }, { turn: 0, wrap: 2 });
  // head: a hood of fur, with a face set into it
  const h0 = S.P.length;
  const H = [[.618, .072, .062, .072, .012], [.655, .112, .098, .104, -.016], [.705, .138, .126, .128, -.036], [.770, .151, .137, .141, -.044], [.840, .152, .137, .146, -.045], [.895, .134, .122, .131, -.041], [.934, .096, .090, .098, -.035], [.952, .046, .044, .048, -.030]];
  S.tube(H.map(([y, x, f, b, z], i) => ({ c: [0, y, z], u: [x, 0, 0], w: [0, 0, -f], w2: [0, 0, -b], e: 2.5, b: i ? 4 : [[3, .6], [4, .4]] })), 12, { m: 0, t: p => lerp(.88, 1.08, step(.66, .93, p[1])), o: p => lerp(.55, 1, step(.63, .76, p[1])) }, { turn: 0, wrap: 2 });
  // the plate the face is drawn on: brow, two shallow hollows for the eyes, cheeks
  const R = [[.888, .064, -.178], [.872, .092, -.191], [.851, .105, -.203], [.834, .109, -.196], [.780, .112, -.193], [.752, .109, -.200], [.712, .099, -.194], [.682, .076, -.178]], C = [-1, -.72, -.36, 0, .36, .72, 1], g = R.map(([y, w, z], r) => C.map(c => { const u = Math.abs(c), hol = (r === 3 || r === 4) && u > .3 && u < .9 ? .004 : 0; return S.v([c * w, y - (r < 3 ? u * u * .012 : 0) + (r === 2 || r === 3 ? .004 * (1 - u) : 0), z + .034 * u * u * u + hol], 4); }));
  const F = r => ({ m: 1, t: r < 2 ? .92 : r === 2 ? .74 : 1, o: r === 2 ? .85 : 1, k: r > 2 && r < 6 ? 1 : 0, uv: flatly, s: r < 2 ? 2 : 3, crease: r < 3 ? 60 : 34 });
  for (let r = 0; r + 1 < R.length; r++) for (let i = 0; i + 1 < C.length; i++) S.f([g[r][i], g[r][i + 1], g[r + 1][i + 1], g[r + 1][i]], F(r, i));
  { const rim = [...g[0], ...g.slice(1).map(r => r[6]), ...[...g[7]].reverse().slice(1), ...g.slice(1, 7).map(r => r[0]).reverse()], back = rim.map(i => S.v([S.P[i][0] * .96, .7935 + (S.P[i][1] - .7935) * .97, -.120], 4)); for (let i = 0; i < rim.length; i++) { const j = (i + 1) % rim.length; S.f([rim[j], rim[i], back[i], back[j]], { m: 1, t: .70, s: 4 }); } }
  // muzzle: the top half sits still, the bottom half is the jaw, and what is between them is the mouth
  const MU = [[-.165, .082, .030, .755], [-.212, .078, .029, .755], [-.238, .066, .026, .754], [-.248, .048, .017, .753]], lip = .7225;
  S.tube(MU.map(([z, x, h, y]) => ({ c: [0, y, z], u: [x, 0, 0], w: [0, h, 0], w2: [0, y - lip, 0], e: 2.9, b: 4 })), 10, (k, i) => i >= 5 && i <= 9 && k < 3 && (i === 7 || i === 6 || i === 8) ? { m: 1, t: .16, c: [1, .32, .28], s: 6 } : { m: 1, t: 1.10, k: .7, uv: flatly, s: 5, crease: 50 }, { turn: 0, cap: 2 });
  const CH = [[-.120, .070, .012, .028], [-.205, .068, .010, .028], [-.232, .056, .009, .024], [-.243, .040, .006, .015]];
  S.tube(CH.map(([z, x, up, dn]) => ({ c: [0, lip - .0125, z], u: [x, 0, 0], w: [0, up, 0], w2: [0, dn, 0], e: 2.9, b: 5 })), 10, (k, i) => i >= 1 && i <= 3 && k < 3 ? { m: 1, t: .20, c: [1, .32, .28], s: 6 } : { m: 1, t: 1.04, o: p => lerp(.62, 1, step(.680, .712, p[1])), s: 7, crease: 50 }, { turn: 0, cap: 2 });
  { const y0 = lip - .026, y1 = lip + .012, z = -.176, w = .056, q = [[-w, y0, z], [w, y0, z], [w, y1, z], [-w, y1, z]].map(p => S.v(p, 4)); S.f(q.reverse(), { m: 1, t: .10, c: [1, .25, .22], s: 6 }); }
  // ears
  const i0 = S.P.length, f0 = S.F.length; S.tube([[.128, .028], [.156, .043], [.166, .034]].map(([x, r], i) => ({ c: [x, .812 + i * .002, -.012 + i * .004], u: [0, r * 1.06, 0], w: [0, 0, r * .92], b: 4 })), 8, (k) => k > 2 ? { m: 1, t: .62, s: 9 } : { m: 1, t: .95, s: 8 }, { cap: 2 }); S.mirror(i0, f0); S.move(h0, grow); }
function modelArm(S, o, side) {
  const i0 = S.P.length, f0 = S.F.length, B = (a, b, k) => two(a + o, b + o, k);
  const A = [[.204, .040, 0], [.226, .080, 0], [.268, .107, 0], [.330, .112, 0], [.405, .101, 0], [.490, .092, 0], [.570, .086, 0], [.625, .082, .22], [.655, .081, .5], [.688, .085, .78], [.750, .096, 1], [.835, .098, 1], [.920, .091, 1], [.966, .092, 1], [.994, .084, 1], [1.003, .056, 1]];
  S.tube(A.map(([x, r, k]) => ({ c: [x, AY - (x > .70 ? .004 : 0), 0], u: [0, r * (x < .4 ? 1.04 : .98), 0], w: [0, 0, r], e: 2.3, b: B(0, 1, k) })), 9, () => ({ m: 0, t: p => lerp(1.06, .90, step(.45, 1, p[0])), o: p => (p[0] > .999 ? .4 : 1) * lerp(.72, 1, step(.20, .34, p[0])) }), { turn: .25, wrap: 1 });
  // palm and fingers
  const P = [[.984, .034, .044], [1.014, .038, .062], [1.060, .041, .075], [1.116, .040, .080], [1.148, .035, .078], [1.156, .025, .070]];
  S.tube(P.map(([x, h, z], i) => ({ c: [x, AY - .004, 0], u: [0, h, 0], w: [0, 0, z], e: 3.3, b: i ? 2 + o : B(1, 2, .5) })), 10, (k, i) => ({ m: 1, t: i > 2 && i < 7 ? 1.10 : .98, o: p => lerp(.5, 1, step(.99, 1.03, p[0])), crease: 48 }), { turn: .5 });
  FZ.forEach((z, f) => { const a = 3 + f * 2 + o, b = a + 1, lx = f === 1 ? .009 : 0, r = f === 1 ? .0252 : .0245, sp = (f - 1) * .0040, R = [[1.134, .92, 0], [1.164, 1, 0], [1.194 + lx, .98, .15], [1.206 + lx, .97, .5], [1.218 + lx, .98, .85], [1.244 + lx, .94, 1], [1.261 + lx, .74, 1], [1.268 + lx, .44, 1]];
    S.tube(R.map(([x, k, w]) => ({ c: [x, AY - .004, z + sp * (x - 1.13) * 12], u: [0, r * 1.06 * k, 0], w: [0, 0, r * k], e: 2.7, b: two(a, b, w) })), 8, () => ({ m: 1, t: p => lerp(.98, 1.06, step(1.2, 1.25, p[0])), o: p => lerp(.55, 1, step(1.142, 1.176, p[0])), crease: 50, s: 20 + f }), { turn: .5 }); });
  { const a = 9 + o, b = 10 + o, p0 = [1.044, AY - .012, -.048], d = [.585, -.12, -.802], n = Math.hypot(...d), D = d.map(v => v / n), W = [D[2], 0, -D[0]].map(v => v / Math.hypot(D[2], D[0])), Y = [D[1] * W[2] - D[2] * W[1], D[2] * W[0] - D[0] * W[2], D[0] * W[1] - D[1] * W[0]], r = .0262, R = [[-.012, .95, 0], [.020, 1.04, 0], [.046, 1, .15], [.057, .98, .5], [.068, .99, .85], [.092, .92, 1], [.107, .70, 1], [.113, .40, 1]];
    S.tube(R.map(([x, k, w]) => ({ c: p0.map((v, i) => v + D[i] * x), u: Y.map(v => v * r * 1.04 * k), w: W.map(v => v * r * k), e: 2.6, b: two(a, b, w) })), 8, () => ({ m: 1, t: 1, o: p => lerp(.62, 1, step(-.058, -.085, p[2])), crease: 50, s: 30 }), { turn: .5 }); }
  if (side < 0) { const n = S.P.length; for (let i = i0; i < n; i++) S.P[i][0] *= -1; for (let k = f0; k < S.F.length; k++) S.F[k].i.reverse(); } }
const NB = BODY.length, NA = ARM.bones.length;
export const kit = { ready: null, async load() { return kit.ready ||= (async () => {
  const w = new Shape(); modelBody(w); modelArm(w, NB, -1); modelArm(w, NB + NA, 1); kit.whole = w.build({ crease: 42 }); const h = new Shape(); modelArm(h, 0, -1); modelArm(h, NA, 1); kit.hands = h.build({ crease: 42 }); return kit; })(); } };

const HOT = U.uGlowC.value;
export const FUR0 = [.062, .050, .043], SKIN0 = [.21, .165, .14];
// bare skin goes with the fur, but always stands out from it
export const skinFor = (c, out) => { const l = c[0] * .3 + c[1] * .55 + c[2] * .15, k = smoothstep(l, .12, .34); return out.set(lerp(.205 + c[0] * .30, .100 + c[0] * .10, k), lerp(.160 + c[1] * .30, .080 + c[1] * .10, k), lerp(.135 + c[2] * .30, .070 + c[2] * .10, k)); };

// ---------------------------------------------------------------- bones
const _s = V(), _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _x = V(), _y = V(), _z = V(), _m = M4(), _q = Q(), _q2 = Q(), _p = V(), _w = V();
export const basis = (x, y, z, q) => q.setFromRotationMatrix(_m.makeBasis(x, y, z));
export class Bones {
  constructor(list) { this.o = list.map(b => V(...b[2])); this.up = list.map(b => b[1]); this.W = list.map(M4); this.B = new Float32Array(list.length * 12); this.p = list.map(() => V()); this.q = list.map(Q); }
  // put a bone somewhere: s how thick, l how long along its own x (an arm that has to reach)
  set(i, pos, q, s = 1, l = 1) { const m = this.W[i], o = this.o[i]; m.compose(pos, q, _s.set(l, s, s)); const e = m.elements; e[12] -= e[0] * o.x + e[4] * o.y + e[8] * o.z; e[13] -= e[1] * o.x + e[5] * o.y + e[9] * o.z; e[14] -= e[2] * o.x + e[6] * o.y + e[10] * o.z; const B = this.B, k = i * 12; for (let r = 0; r < 3; r++) { B[k + r * 4] = e[r]; B[k + r * 4 + 1] = e[r + 4]; B[k + r * 4 + 2] = e[r + 8]; B[k + r * 4 + 3] = e[r + 12]; } this.p[i].copy(pos); if (q !== this.q[i]) this.q[i].copy(q); }
}
export const armBones = (side, up = -1, D = ARM) => D.bones.map(([n, p, o], i) => [n, p < 0 ? up : p, [o[0] * side, o[1], o[2]]]);
// one arm, solved from where the hand is
export class Limb {
  constructor(bones, at, side, D = ARM) { this.b = bones; this.at = at; this.side = side; this.D = D; this.curl = [0, 0, 0, 0, 0]; const o = i => bones.o[at + i]; this.L1 = o(0).distanceTo(o(1)); this.L2 = o(1).distanceTo(o(2));
    this.fl = D.fingers.map(([b, , , thumb]) => { const d = o(b[1]).clone().sub(o(b[0])).normalize(); return d.cross(thumb ? V(side * .25, -.62, .74) : V(0, -1, 0)).normalize(); }); }
  // S shoulder, H wrist, hq hand frame (x fingers for right, y back of hand, -z thumb), pole: where the elbow wants to go. s how big the hands are
  pose(S, H, hq, pole, s = 1) {
    const sd = this.side, K = this.b, A = this.at, d = _a.copy(H).sub(S); let D = d.length(); const L = (this.L1 + this.L2) * s, k = Math.max(1, D / (L * .998)), L1 = this.L1 * s * k, L2 = this.L2 * s * k; d.multiplyScalar(1 / Math.max(D, 1e-5)); const ca = clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * Math.max(D, 1e-4)), -1, 1), sa = Math.sqrt(1 - ca * ca);
    const pl = _b.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(), E = _c.copy(S).addScaledVector(d, ca * L1).addScaledVector(pl, sa * L1), h = _d.set(0, 1, 0).applyQuaternion(hq), th = s * Math.max(.72, 1 - (k - 1) * .5);
    // upper arm: +-x along the bone, back side toward the elbow pole
    const ux = _x.copy(E).sub(S).normalize(), up = _z.copy(pl).multiplyScalar(-1).addScaledVector(ux, pl.dot(ux)); if (up.lengthSq() < 1e-6) up.set(0, 1, 0); up.normalize(); const X = _e.copy(ux).multiplyScalar(sd), Y = _y.copy(up).negate(), Z = _z.crossVectors(X, Y).normalize(); Y.crossVectors(Z, X).normalize(); K.set(A, S, basis(X, Y, Z, K.q[A]), th, s * k);
    const fx = _x.copy(H).sub(E).normalize(); X.copy(fx).multiplyScalar(sd); Y.set(0, 1, 0).applyQuaternion(K.q[A]).multiplyScalar(.35).addScaledVector(h, .65); Y.addScaledVector(X, -Y.dot(X)).normalize(); Z.crossVectors(X, Y).normalize(); K.set(A + 1, E, basis(X, Y, Z, K.q[A + 1]), th, s * k); K.set(A + 2, H, hq, s, s);
    this.D.fingers.forEach(([b, c, a], f) => { const cu = c.length > 1 ? Math.max(this.curl[c[0]], this.curl[c[1]]) : this.curl[c[0]]; b.forEach((i, j) => { const n = A + i, p = j ? A + b[j - 1] : A + 2; K.set(n, _w.copy(K.o[n]).sub(K.o[p]).multiplyScalar(s).applyQuaternion(K.q[p]).add(K.p[p]), K.q[n].copy(K.q[p]).multiply(_q.setFromAxisAngle(this.fl[f], cu * a[j])), s, s); }); }); }
}
export const skinMat = (n, u, frag = FRAG, o = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: SKIN_V(n), fragmentShader: frag, uniforms: { ...U, tGrain: { value: grain() }, ...u }, ...o });
export const still = m => { m.matrixAutoUpdate = false; m.frustumCulled = false; return m; };
// wrist pose + frame from the point the palm/knuckles touch
export const PALM = V(.095, -.012, 0);

// your own two arms, nothing else
export class Arms {
  constructor(o) { this.b = new Bones([...armBones(-1), ...armBones(1)]); this.L = new Limb(this.b, 0, -1); this.R = new Limb(this.b, NA, 1); this.mesh = still(new THREE.Mesh(kit.hands, skinMat(NA * 2, { uB: { value: this.b.B }, uAmb: { value: o.amb }, uHot: o.hot, uHotC: { value: HOT }, uFurC: o.furC, uSkinC: o.skinC, uLid: { value: 0 }, uGaze: { value: new THREE.Vector2() } }))); }
}
export class Ape {                 // whole animal from head + hands
  constructor() {
    this.amb = Array.from({ length: 6 }, () => V(.4, .4, .4)); this.hot = { value: 0 }; this.furC = { value: V(...FUR0) }; this.skinC = { value: V(...SKIN0) }; this.jaw = { value: 0 }; this.lid = { value: 0 }; this.gaze = { value: new THREE.Vector2() };
    const b = this.b = new Bones([...BODY, ...armBones(-1, 2), ...armBones(1, 2)]); this.W = b.W; this.L = new Limb(b, NB, -1); this.R = new Limb(b, NB + NA, 1); this.mesh = still(new THREE.Mesh(kit.whole, skinMat(NB + NA * 2, { uB: { value: b.B }, uAmb: { value: this.amb }, uHot: this.hot, uHotC: { value: HOT }, uFurC: this.furC, uSkinC: this.skinC, uLid: this.lid, uGaze: this.gaze }))); this.meshes = [this.mesh]; this.group = new THREE.Group(); this.group.add(this.mesh);
    this.trunk = V(0, 1, 0); this.tv = V(); this.ph = V(); this.pv = V(); this.yq = Q(); this.tq = Q(); this.nq = Q(); this.jq = Q(); this.wet = this.swim = this.tm = this.air = 0; this.init = false; }
  color(c) { this.furC.value.set(...c); skinFor(c, this.skinC.value); }
  // pose: {hp, hq, lp, lq, rp, rq, lc, rc} head position is between the eyes
  pose(P, dt = .016, ground = null) {
    const f = _x.set(0, 0, -1).applyQuaternion(P.hq); if (Math.abs(f.y) > .93) f.set(0, f.y > 0 ? -1 : 1, 0).applyQuaternion(P.hq); f.y = 0; f.normalize(); const yq = this.yq; _q.setFromAxisAngle(_y.set(0, 1, 0), Math.atan2(-f.x, -f.z)); if (!this.init) yq.copy(_q); else yq.slerp(_q, 1 - Math.exp(-dt * 7));
    const gy = ground ? ground(P.hp, 1.7) : 0, h = gy === null ? 9 : P.hp.y - gy; this.air += ((h > 1.25 ? 1 : 0) - this.air) * (1 - Math.exp(-dt * 6)); this.tm += dt;
    // how it is moving: the stub trails behind, swings when it stops, and in water everything lies flat
    if (this.init) { _x.copy(P.hp).sub(this.ph).multiplyScalar(1 / dt); if (_x.length() < 26) this.pv.lerp(_x, 1 - Math.exp(-dt * 12)); } else this.pv.set(0, 0, 0); this.ph.copy(P.hp); const v = this.pv, sp = Math.hypot(v.x, v.z), go = clamp(sp / 6.5, 0, 1); this.swim += (this.wet - this.swim) * (1 - Math.exp(-dt * 4)); const sw = this.swim, flat = clamp(sp / 1.3, 0, 1);
    // on the ground it leans just enough to clear the floor
    const low = Math.asin(clamp((h - .27) / .60, .30, .985)), el = lerp(lerp(Math.min(low, 1.32 - .18 * go), 1.42, this.air), 1.15 - .85 * flat, sw), back = _y.set(0, 0, 1).applyQuaternion(yq), T = _z.copy(back).multiplyScalar(-Math.cos(el)); T.y = Math.sin(el); if (this.air > .02) { T.addScaledVector(v, .058 * this.air * (1 - sw)); T.normalize(); if (T.y < .12) { T.y = .12; T.normalize(); } }
    if (!this.init) { this.trunk.copy(T); this.tv.set(0, 0, 0); } else { const n = Math.max(1, Math.ceil(dt / .02)), s = dt / n; for (let k = 0; k < n; k++) { this.tv.addScaledVector(_a.copy(T).sub(this.trunk), 95 * s).multiplyScalar(Math.exp(-11 * s)); this.trunk.addScaledVector(this.tv, s); } if (this.trunk.lengthSq() < .1) this.trunk.copy(T); this.trunk.normalize(); }
    const b = this.b, B = b.o, up = this.trunk, tq = this.tq, right = _a.set(1, 0, 0).applyQuaternion(yq), zz = _b.crossVectors(right, up).normalize(); basis(_a.crossVectors(up, zz).normalize(), up, zz, tq);
    // rest head faces -z with the eyes at (0, .7935, -.185)
    b.set(4, _c.copy(B[4]).sub(_d.set(0, .7935, -.185)).applyQuaternion(P.hq).add(P.hp), P.hq); b.set(5, _c.copy(B[5]).sub(B[4]).applyQuaternion(P.hq).add(b.p[4]), this.jq.copy(P.hq).multiply(_q.setFromAxisAngle(_x.set(1, 0, 0), -this.jaw.value)));
    const nq = this.nq.copy(tq).slerp(P.hq, .5); b.set(3, _c.copy(B[3]).sub(B[4]).applyQuaternion(nq).add(b.p[4]), nq); for (let i = 2; i >= 0; i--) b.set(i, _c.copy(B[i]).sub(B[i + 1]).applyQuaternion(i === 2 ? nq : tq).add(b.p[i + 1]), tq);
    for (const [arm, sd, hp, hq, c] of [[this.L, -1, P.lp, P.lq, P.lc], [this.R, 1, P.rp, P.rq, P.rc]]) { const sh = _p.set(sd * X0, AY, 0).sub(B[2]).applyQuaternion(tq).add(b.p[2]), u = typeof c === 'number' || !c ? 0 : smoothstep(hp.y - sh.y, -.35, .20), pole = _w.set(sd * (.75 - .30 * u), -.25 - 1. * u, .62 - .50 * u).applyQuaternion(yq); if (c !== undefined) for (let i = 0; i < 5; i++) arm.curl[i] = typeof c === 'number' ? c : c[i]; _sh.copy(sh); _po.copy(pole); arm.pose(_sh, hp, hq, _po); }
    this.init = true; }
}
const _sh = V(), _po = V();
