// The gorilla. Arms are solved from hand poses, the body from the head, the legs find their own footing.
// The same rig draws your own arms and everybody else.
import * as THREE from 'three';
import { U, COMMON } from './material.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), M4 = () => new THREE.Matrix4();
const dec = (s, T) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < a.length; i++) a[i] = b.charCodeAt(i); return new T(a.buffer); };
// rest pose: the lips meet along MOUTH, and everything below it hangs from a hinge under the ears
const JAW = /* glsl */`
uniform float uJaw;
float lipY(float x){ return .7205 + 1.9 * x * x; }
vec3 swing(vec3 p, float w){ float a = uJaw * w, s = sin(a), c = cos(a); vec2 q = p.yz - vec2(.735, -.100); return vec3(p.x, .735 + q.x * c + q.y * s, -.100 - q.x * s + q.y * c); }
float jawW(vec3 p){ float y = lipY(p.x); return smoothstep(y, y - .012, p.y) * smoothstep(-.135, -.190, p.z) * smoothstep(.618, .690, p.y); }`;
const VERT = n => /* glsl */`${JAW}
in vec4 bi, bw, comb, msk; in float shell; uniform vec4 uB[${n * 3}]; uniform float uMir, uFur, uUnder; uniform vec3 uWind;
out vec3 vP, vN, vH; out vec2 vUv; out vec4 vM; out float vS;
void main(){
  ivec4 b = ivec4(bi + .5) * 3; vec4 k = bw / dot(bw, vec4(1.));       // byte weights never add up to exactly one
  vec4 r0 = uB[b.x] * k.x + uB[b.y] * k.y + uB[b.z] * k.z + uB[b.w] * k.w, r1 = uB[b.x + 1] * k.x + uB[b.y + 1] * k.y + uB[b.z + 1] * k.z + uB[b.w + 1] * k.w, r2 = uB[b.x + 2] * k.x + uB[b.y + 2] * k.y + uB[b.z + 2] * k.z + uB[b.w + 2] * k.w;
  vec3 mr = vec3(uMir, 1., 1.); vec4 p = vec4(position * mr, 1.); if (uJaw > 0.) p.xyz = swing(p.xyz, jawW(p.xyz)); vec3 n = normal.xyz * mr, c = comb.xyz * mr; mat3 R = mat3(r0.x, r1.x, r2.x, r0.y, r1.y, r2.y, r0.z, r1.z, r2.z);
  vec3 P = vec3(dot(r0, p), dot(r1, p), dot(r2, p)); n = normalize(R * n); c = normalize(R * c); float L = msk.x * .07 * uFur; vec3 d = n * shell * (.50 - .14 * shell) + (c + vec3(0., -.30, 0.) + uWind) * shell * (.22 + .78 * shell); vec3 at = (modelMatrix * vec4(P, 1.)).xyz; L *= mix(.16, 1., smoothstep(.20, .62, distance(at, cameraPosition))); P += d * L + n * (.0045 * smoothstep(.02, .12, msk.x) * (shell > 0. ? 1. : .8) + (shell > 0. ? 0. : L * uUnder));      // the fur sits on a simpler body than the skin: lift it clear. under it lies the undercoat
  mat3 M = mat3(modelMatrix); vP = (modelMatrix * vec4(P, 1.)).xyz; vN = M * n; vH = M * normalize(n * .5 + c * (.55 + 1.1 * shell) + vec3(0., -.35, 0.) * shell); vUv = uv; vM = msk; vS = shell; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
const FRAG = /* glsl */`
${COMMON}
in vec3 vP, vN, vH; in vec2 vUv; in vec4 vM; in float vS; out vec4 o; uniform sampler2D tSkin, tHair; uniform vec3 uAmb[6]; uniform float uGhost, uHot, uBare; uniform vec3 uFurC, uSkinC, uHotC;
// it: fur lit from inside like a failing sign, with a picture that will not hold still
vec3 hot(vec3 N, vec3 Vw, float s, float occ){ float t = floor(uTime * 24.); vec2 g = floor(vUv * vec2(150., 190.)); float n = hash(g + t * 7.3), b = smoothstep(.75, 1., sin(vP.y * 9. - uTime * 5.)) * .8, e = pow(1. - max(dot(N, Vw), 0.), 1.6); return uHotC * uHot * ((.16 + .84 * s) * (.42 + .75 * n * n + b) * mix(.5, 1., occ) + e * 1.25); }
vec3 amb(vec3 n){ vec3 q = n * n; return q.x * uAmb[n.x > 0. ? 0 : 1] + q.y * uAmb[n.y > 0. ? 2 : 3] + q.z * uAmb[n.z > 0. ? 4 : 5]; }
// light on hair. tint: one strand against the next, s: how far up it, T: which way it lies
vec3 coat(float tint, float s, vec3 T, vec3 N, vec3 Vw, vec3 domL, vec3 domC, float occ){
  float tl = dot(T, domL), tv = dot(T, Vw), g = sqrt(max(1. - tl * tl, 0.)) * sqrt(max(1. - tv * tv, 0.)) - tl * tv, sp = pow(max(g, 0.), 26.) * .55 + pow(max(g, 0.), 7.) * .22;
  vec3 base = uFurC * mix(vec3(1.), vec3(2.3, 1.55, 1.15), vM.w) * mix(.55, 1.6, tint) * mix(.35, 1.3, s); float so = mix(.24, 1., smoothstep(0., .8, s)) * mix(.5, 1., occ); vec3 E = amb(normalize(N + vec3(0., .25, 0.)));
  vec3 c = base * E * so + domC * sp * vec3(.085, .078, .072) * so * smoothstep(-.4, .5, dot(N, domL)); float rim = pow(1. - max(dot(N, Vw), 0.), 3.); c += amb(-Vw) * rim * .020 * so;
  c += (base * 1.1 + .012) * glowAt(vP, N, .35) * so; if (uHot > 0.) c = c * (1. - .75 * min(uHot, 1.)) + hot(N, Vw, s, so);
  if (uLampC.r > 0.) { vec3 l = uLampP - vP; float d2 = dot(l, l); l /= sqrt(d2); float cone = smoothstep(uLampA.x, uLampA.y, dot(-l, uLampD)) + .05, st = sqrt(max(1. - pow(dot(T, l), 2.), 0.)); c += uLampC * cone / (d2 + .35) * (base * st * .8 + .018 * pow(st, 20.)) * so * smoothstep(-.3, .4, dot(N, l)); }
  return c; }
void main(){
  float close = distance(cameraPosition, vP); if (close < .22 && hash(gl_FragCoord.xy) > smoothstep(.10, .22, close)) discard;      // right in front of your eyes it would only be in the way
  vec3 N = normalize(vN), Vw = normalize(cameraPosition - vP), c; float occ = vM.z; vec3 domL = normalize(vec3(dot(uAmb[0] - uAmb[1], vec3(.33)), dot(uAmb[2] - uAmb[3], vec3(.33)) + .02, dot(uAmb[4] - uAmb[5], vec3(.33)))); vec3 domC = amb(domL);
  float far = clamp(length(fwidth(vUv)) * 260. - .4, 0., 1.);      // 1: single hairs are finer than a pixel. what is left to see then are locks, and a soft edge
  if (vS > 0.) {
    vec4 h = texture(tHair, vUv * vec2(3.4, 4.6)); float cut = mix(h.r, h.r * 1.35 + (h.b - .5) * .9, far) * smoothstep(.0, .24, vM.x) - vS; cut -= max(1. - smoothstep(.36, .80, close), far) * smoothstep(.12, .50, abs(dot(N, Vw)));      // from close by and from far off, loose hairs only show along the edge
    if (cut < 0. || vM.x < .02) discard;
    c = coat(mix(h.g, .46, far * .8), mix(vS, .47 + (h.b - .5) * .30, far), normalize(vH), N, Vw, domL, domC, occ);
  } else {
    float fur = smoothstep(.03, .16, vM.x); c = vec3(0.);
    // the undercoat: strands that lie flat, wander a little and cover one another
    if (fur > 0.) { float w = texture(tHair, vUv * vec2(.41, .57)).b - .5; vec2 q = vUv * vec2(.60, 4.6) + vec2(0., w * .11); vec4 a = texture(tHair, q), b = texture(tHair, q * vec2(1.9, 2.3) + vec2(.37, .11)); float up = step(a.r, b.r), s = .10 + .72 * max(a.r, b.r), tint = mix(a.g, b.g, up), lock = a.b * .5 + b.b * .5 - .5; s = mix(s, .47 + lock * .70, far); tint = mix(tint, .46 + lock * .55, far); vec3 T = normalize(vH + cross(N, vH) * (tint - .5) * .9); c = coat(tint, s, T, N, Vw, domL, domC, occ) * uBare; }
    if (fur < 1.) { vec3 under = c; vec3 sk = texture(tSkin, vUv * vec2(7., 9.2)).rgb; vec3 T = normalize(vH - N * dot(vH, N)), B = cross(N, T); vec2 b = (sk.xy * 2. - 1.) * mix(.85, .12, vM.y); vec3 n = normalize(N + T * b.x + B * b.y); float nail = vM.y;
    vec3 alb = mix(uSkinC * mix(.45, 1.35, sk.z), vec3(.085, .066, .055), nail); vec3 E = amb(n) * mix(.28, 1., occ); vec3 H = normalize(domL + Vw); float a = mix(.34, .10, nail), nh = max(dot(n, H), 0.), d = nh * nh * (a * a - 1.) + 1.;
    float F = .045 + .5 * pow(1. - max(dot(n, Vw), 0.), 5.); c = alb * E + domC * occ * F * a * a / (d * d) * .10 * smoothstep(-.1, .4, dot(n, domL)) + amb(reflect(-Vw, n)) * F * occ * mix(.45, .9, nail);
    c += (alb + .02) * glowAt(vP, n, .2) * occ; if (uHot > 0.) c += hot(n, Vw, .25, occ) * mix(.45, .12, nail);
    if (uLampC.r > 0.) { vec3 l = uLampP - vP; float d2 = dot(l, l); l /= sqrt(d2); float cone = smoothstep(uLampA.x, uLampA.y, dot(-l, uLampD)) + .05; vec3 h2 = normalize(l + Vw); float nl = max(dot(n, l), 0.); c += uLampC * cone / (d2 + .35) * nl * (alb + .05 * pow(max(dot(n, h2), 0.), 18.)); }
    c = mix(c, under, fur); }
  }
  if (uGhost < 1. && hash(gl_FragCoord.xy + fract(uTime) * 37.) > uGhost) discard;
  o = finish(fogIt(c, vP, cameraPosition)); }`;

// the fur pattern goes once round the body and has to meet itself. triangles across the join get their own corners one turn further on, and where the body faces up (crown, shoulders) the pattern follows it outwards instead of stretching
function comb(k, P, UV, F) { const body = k === 'body', turn = body ? .9 : .22, whole = (body ? 4 : 1) / 4.6, n = P.length / 3, twin = [], at = new Map(), uv = []; for (let i = 0; i < n; i++) uv.push(body ? UV[i * 2] - .8 * Math.hypot(P[i * 3], P[i * 3 + 2]) : UV[i * 2], UV[i * 2 + 1] * whole / turn);
  for (let i = 0; i < F.length; i += 3) { const v = [0, 1, 2].map(j => UV[F[i + j] * 2 + 1]); if (Math.max(...v) - Math.min(...v) < turn * .5) continue; for (let j = 0; j < 3; j++) if (v[j] < 0) { const a = F[i + j]; if (!at.has(a)) { at.set(a, n + twin.length); twin.push(a); uv.push(uv[a * 2], uv[a * 2 + 1] + whole); } F[i + j] = at.get(a); } }
  return { twin, F, whole, uv: new Float32Array(uv) }; }
export const kit = { ready: null, async load() { return kit.ready ||= (async () => {
  const [J, sk, hr] = await Promise.all([fetch('assets/ape/ape.json').then(r => r.json()), ...['skin.jpg', 'hair.png'].map(async n => { const b = await createImageBitmap(await (await fetch('assets/tex/' + n)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); const t = new THREE.Texture(b); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t; })]);
  kit.skin = sk; kit.hair = hr; for (const k of ['arm', 'body']) { const g = J[k], h = comb(k, dec(g.P, Float32Array), dec(g.UV, Float32Array), dec(g.F, Uint16Array)), more = (a, n) => { if (!h.twin.length) return a; const o = new a.constructor(a.length + h.twin.length * n); o.set(a); h.twin.forEach((i, j) => { for (let c = 0; c < n; c++) o[a.length + j * n + c] = a[i * n + c]; }); return o; }; kit[k] = { bones: g.bones, attrs: { position: [more(dec(g.P, Float32Array), 3), 3], normal: [more(dec(g.N, Int8Array), 4), 4, true], bi: [more(dec(g.BI, Uint8Array), 4), 4], bw: [more(dec(g.BW, Uint8Array), 4), 4, true], comb: [more(dec(g.C, Int8Array), 4), 4, true], msk: [more(dec(g.M, Uint8Array), 4), 4, true], uv: [h.uv, 2] }, idx: h.F, nfur: g.nfur, whole: h.whole }; const a = kit[k]; a.ba = Object.fromEntries(Object.entries(a.attrs).map(([n, [d, s, m]]) => [n, new THREE.BufferAttribute(d, s, !!m)])); a.ib = new THREE.BufferAttribute(a.idx, 1); }
  return kit; })(); } };

const HOT = U.uGlowC.value;
export const FUR0 = [.040, .034, .031], SKIN0 = [.050, .043, .040];
// fewer triangles for anyone who is not right in front of you: vertices in the same small cube become one
// people look at faces and hands, so those stay finer than the rest
const CELL = { a: [0, .015, .036], b: [0, .030, .054] }, FINE = { a: [0, .0125, .020], b: [0, .0105, .017] }, GEO = new Map();
function simpler(part, coarse, fine) {
  const p = part.attrs.position[0], w = part.attrs.uv[0], n = p.length / 3, G = new Map(), rep = new Uint16Array(n), at = new Map(), who = [], map = new Uint16Array(n);
  // which small cube, and then which way round: corners of one cube share a place, but each side of the join keeps its own piece of the pattern
  for (let i = 0; i < n; i++) { const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], close = part === kit.arm ? x > .99 : y > .675 && y < .87 && z < -.115 && Math.abs(x) < .1, cell = close ? fine : coarse; const k = (close ? 1099511627776 : 0) + Math.round(p[i * 3] / cell + 200) * 1048576 + Math.round(p[i * 3 + 1] / cell + 200) * 1024 + Math.round(p[i * 3 + 2] / cell + 200); let r = G.get(k); if (r === undefined) G.set(k, r = i); rep[i] = r; const t = Math.round((w[i * 2 + 1] - w[r * 2 + 1]) / part.whole), id = r * 4 + t + 1; if (!at.has(id)) { at.set(id, who.length); who.push([r, t]); } map[i] = at.get(id); }
  const out = []; let nf = 0; for (let i = 0; i < part.idx.length; i += 3) { if (i === part.nfur) nf = out.length; const [a, b, c] = part.idx.subarray(i, i + 3); if (rep[a] !== rep[b] && rep[b] !== rep[c] && rep[a] !== rep[c]) out.push(map[a], map[b], map[c]); }
  const ba = Object.fromEntries(Object.entries(part.attrs).map(([k, [d, s, m]]) => { const o = new d.constructor(who.length * s); who.forEach(([r, t], i) => { for (let c = 0; c < s; c++) o[i * s + c] = d[r * s + c]; if (k === 'uv') o[i * 2 + 1] += t * part.whole; }); return [k, new THREE.BufferAttribute(o, s, !!m)]; })); return { ba, ib: new THREE.BufferAttribute(new Uint16Array(out), 1), nfur: part.nfur >= part.idx.length ? out.length : nf }; }
// one geometry per body part, level of detail and number of fur layers, shared by every gorilla
export function geo(part, lod, shells) {
  const w = part === kit.arm ? 'a' : 'b', k = `${w}${lod}_${shells}`; let g = GEO.get(k); if (g) return g; const L = part.lods ||= [{ ba: part.ba, ib: part.ib, nfur: part.nfur }], q = L[lod] ||= simpler(part, CELL[w][lod], FINE[w][lod]); g = shells ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry(); for (const [n, a] of Object.entries(q.ba)) g.setAttribute(n, a); g.setIndex(q.ib);
  if (shells) { g.setDrawRange(0, q.nfur); g.instanceCount = shells; g.setAttribute('shell', new THREE.InstancedBufferAttribute(Float32Array.from({ length: shells }, (_, i) => (i + 1) / shells), 1)); } else g.setAttribute('shell', kit.zero ||= new THREE.BufferAttribute(new Float32Array(Math.max(kit.arm.ba.position.count, kit.body.ba.position.count)), 1)); GEO.set(k, g); return g; }

const NOJAW = { value: 0 };
class Skin {                       // one skinned piece: solid skin + instanced fur shells
  constructor(part, mir, o) {
    const n = part.bones.length; this.part = part; this.n = n; this.mir = mir; this.W = part.bones.map(M4); this.B = new Float32Array(n * 12); this.o = part.bones.map(b => V(b.o[0] * mir, b.o[1], b.o[2]));
    const u = this.u = { ...U, uB: { value: this.B }, uMir: { value: mir }, uFur: { value: 1 }, uBare: { value: 1 }, uUnder: { value: .07 }, uWind: { value: V() }, tSkin: { value: kit.skin }, tHair: { value: kit.hair }, uAmb: { value: o.amb }, uGhost: o.ghost, uHot: o.hot, uHotC: { value: HOT }, uJaw: o.jaw || NOJAW, uFurC: o.furC, uSkinC: o.skinC };
    const mat = side => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT(n), fragmentShader: FRAG, uniforms: u, side }); this.skin = new THREE.Mesh(geo(part, 0, 0), mat(mir < 0 ? THREE.BackSide : THREE.FrontSide)); this.fur = new THREE.Mesh(this.skin.geometry, mat(THREE.DoubleSide)); this.meshes = [this.skin, this.fur]; for (const m of this.meshes) { m.matrixAutoUpdate = false; m.frustumCulled = false; } this.detail(o.lod || 0, o.furLod || 0, o.shells ?? 10); }
  detail(lod, fur, shells) { const k = lod * 1000 + fur * 100 + shells; if (k === this.dk) return; this.dk = k; this.u.uBare.value = lod > 1 ? .85 : 1; this.u.uUnder.value = shells ? .36 / shells : .20; this.skin.geometry = geo(this.part, lod, 0); this.fur.visible = shells > 0; if (shells) this.fur.geometry = geo(this.part, fur, shells); }
  set(i, pos, q, s = 1) { const m = this.W[i], o = this.o[i]; m.compose(pos, q, _s.set(s, s, s)); const e = m.elements; e[12] -= e[0] * o.x + e[4] * o.y + e[8] * o.z; e[13] -= e[1] * o.x + e[5] * o.y + e[9] * o.z; e[14] -= e[2] * o.x + e[6] * o.y + e[10] * o.z; const B = this.B, k = i * 12; for (let r = 0; r < 3; r++) { B[k + r * 4] = e[r]; B[k + r * 4 + 1] = e[r + 4]; B[k + r * 4 + 2] = e[r + 8]; B[k + r * 4 + 3] = e[r + 12]; } }
  at(i, out) { return out.copy(this.o[i]).applyMatrix4(this.W[i]); }
}
const _s = V(), _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _x = V(), _y = V(), _z = V(), _m = M4(), _q = Q(), _q2 = Q(), _p = V();
const basis = (x, y, z, q) => q.setFromRotationMatrix(_m.makeBasis(x, y, z));

export class Arm extends Skin {
  constructor(side, o) { super(kit.arm, side, o); this.side = side; this.curl = [0, 0, 0, 0, 0]; const b = kit.arm.bones; this.L1 = this.o[0].distanceTo(this.o[1]); this.L2 = this.o[1].distanceTo(this.o[2]);
    this.fl = b.map((c, i) => { if (i < 3) return null; const nx = i + 1 < b.length && b[i + 1].p === i ? this.o[i + 1] : null; const dir = (nx ? nx.clone().sub(this.o[i]) : this.o[i].clone().sub(this.o[c.p])).normalize(); const th = c.n.startsWith('thumb'); const to = th ? V(side * .25, -.62, .74) : V(0, -1, 0); return dir.cross(to).normalize(); }); this.lq = b.map(Q); this.wp = b.map(() => V()); this.wq = b.map(Q); }
  // S shoulder, H wrist target, hq hand frame (x fingers for right, y back of hand, -z thumb), pole = where the elbow wants to go
  pose(S, H, hq, pole) {
    const s = this.side, d = _a.copy(H).sub(S); let D = d.length(); const reach = (this.L1 + this.L2) * .998, k = Math.max(1, D / reach), L1 = this.L1 * k, L2 = this.L2 * k; d.multiplyScalar(1 / Math.max(D, 1e-5)); const ca = THREE.MathUtils.clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1), sa = Math.sqrt(1 - ca * ca);
    const pl = _b.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); const E = _c.copy(S).addScaledVector(d, ca * L1).addScaledVector(pl, sa * L1); const h = _d.set(0, 1, 0).applyQuaternion(hq);
    // upper arm: +-x along the bone, back side toward the elbow pole
    const ux = _x.copy(E).sub(S).normalize(); let up = _z.copy(pl).multiplyScalar(-1).addScaledVector(ux, pl.dot(ux)); if (up.lengthSq() < 1e-6) up.set(0, 1, 0); up.normalize(); const X = _e.copy(ux).multiplyScalar(s); const Y = _y.copy(up).negate(); const Z = _z.crossVectors(X, Y).normalize(); Y.crossVectors(Z, X).normalize(); basis(X, Y, Z, this.wq[0]); this.wp[0].copy(S); this.set(0, S, this.wq[0], k);
    const fx = _x.copy(H).sub(E).normalize(); X.copy(fx).multiplyScalar(s); Y.set(0, 1, 0).applyQuaternion(this.wq[0]).multiplyScalar(.35).addScaledVector(h, .65); Y.addScaledVector(X, -Y.dot(X)).normalize(); Z.crossVectors(X, Y).normalize(); basis(X, Y, Z, this.wq[1]); this.wp[1].copy(E); this.set(1, E, this.wq[1], k);
    this.wq[2].copy(hq); this.wp[2].copy(H); this.set(2, H, hq); const B = this.part.bones;
    for (let i = 3; i < B.length; i++) { const p = B[i].p, f = Math.floor((i - 3) / 3), j = (i - 3) % 3, c = this.curl[f], a = f === 4 ? c * [.35, .55, .6][j] : c * [1.35, 1.55, 1.0][j]; this.wp[i].copy(this.o[i]).sub(this.o[p]).applyQuaternion(this.wq[p]).add(this.wp[p]); this.wq[i].copy(this.wq[p]).multiply(_q.setFromAxisAngle(this.fl[i], a)); this.set(i, this.wp[i], this.wq[i]); }
  }
}
// ---------------------------------------------------------------- the face: two eyes and a mouth
const EYE_R = .0142, LIP = x => .7205 + 1.9 * x * x, LIPW = .040;
// lips follow the muzzle, so ask the muzzle where it is
function faceGeo() {
  if (kit.face) return kit.face; const B = kit.body, P = B.ba.position.array, I = B.idx, T = []; for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3; if ([a, b, c].every(k => Math.abs(P[k]) < .075 && P[k + 1] > .67 && P[k + 1] < .78 && P[k + 2] < -.14)) T.push([a, b, c]); }
  const z = (x, y) => { let m = 9; for (const [a, b, c] of T) { const d = (P[b + 1] - P[c + 1]) * (P[a] - P[c]) + (P[c] - P[b]) * (P[a + 1] - P[c + 1]); if (Math.abs(d) < 1e-12) continue; const u = ((P[b + 1] - P[c + 1]) * (x - P[c]) + (P[c] - P[b]) * (y - P[c + 1])) / d, v = ((P[c + 1] - P[a + 1]) * (x - P[c]) + (P[a] - P[c]) * (y - P[c + 1])) / d; if (u < -.01 || v < -.01 || u + v > 1.01) continue; m = Math.min(m, u * P[a + 2] + v * P[b + 2] + (1 - u - v) * P[c + 2]); } return m > 8 ? -.2 : m; };
  const pos = [], nor = [], low = [], uv = [], idx = [], NU = 24, NV = 6; const e = new THREE.SphereGeometry(EYE_R, 14, 10), ep = e.getAttribute('position'), en = e.getAttribute('normal');
  for (const s of [-1, 1]) { const o = pos.length / 3; for (let i = 0; i < ep.count; i++) { pos.push(ep.getX(i) + s * .0365, ep.getY(i) + .7935, ep.getZ(i) - .1935); nor.push(en.getX(i), en.getY(i), en.getZ(i)); low.push(s * .0365, .7935, -.1935); uv.push(0, -1); } for (const k of e.index.array) idx.push(k + o); } e.dispose();
  const o = pos.length / 3; for (let i = 0; i <= NU; i++) { const u = -1 + 2 * i / NU, x = u * LIPW, y = LIP(x), k = Math.sqrt(Math.max(0, 1 - u * u)), y1 = y - .013 * k, z0 = z(x, y), z1 = z(x, y1), n = V(x * 9, -.12, -1).normalize(); for (let j = 0; j <= NV; j++) { pos.push(x, y + .0007 * k, z0 - .0008); low.push(x, y1, z1 - .0008); nor.push(n.x, n.y, n.z); uv.push(u, j / NV); } }
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = o + i * (NV + 1) + j, b = a + NV + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = kit.face = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('low', new THREE.Float32BufferAttribute(low, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g; }
const FACE_V = /* glsl */`${JAW}
in vec3 low; out vec3 vP, vN, vL; out vec2 q; out float vH;
void main(){ q = uv; vec3 p = position; vL = (p - low) / .0142; vH = 0.;
  if (uv.y >= 0.) { float k = 1. - uv.x * uv.x, open = smoothstep(.0, .05, uJaw); vec3 l = mix(p - vec3(0., .0022 * k, 0.), low, open); l = swing(l, sqrt(k) * open); vH = distance(p, l); p = mix(p, l, uv.y); p.z -= .004 * sin(3.1416 * uv.y) * open * k; }
  vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(p, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
  // drawn as if a few millimetres nearer, so the muzzle never pokes through it
  if (uv.y >= 0.) { vec4 n = projectionMatrix * viewMatrix * vec4(vP + normalize(cameraPosition - vP) * .009, 1.); gl_Position.z = n.z / n.w * gl_Position.w; } }`;
const FACE_F = /* glsl */`${COMMON}
in vec3 vP, vN, vL; in vec2 q; in float vH; out vec4 o; uniform vec3 uAmb[6], uSkinC, uHotC; uniform float uHot, uLid, uJaw; uniform vec2 uGaze;
vec3 amb(vec3 n){ vec3 k = n * n; return k.x * uAmb[n.x > 0. ? 0 : 1] + k.y * uAmb[n.y > 0. ? 2 : 3] + k.z * uAmb[n.z > 0. ? 4 : 5]; }
void main(){
  float close = distance(cameraPosition, vP); if (close < .25 && hash(gl_FragCoord.xy) > smoothstep(.09, .25, close)) discard;      // right in front of your eyes it would only be in the way
  vec3 N = normalize(vN), Vw = normalize(cameraPosition - vP), c;
  if (q.y < -.5) {
    float r = length(vL.xy - uGaze), f = vL.z < 0. ? 1. : 0.; c = mix(vec3(.10, .055, .032), vec3(.006), smoothstep(.34, .28, r) * f); c = mix(c, vec3(.045, .032, .026), smoothstep(.66, .74, r)); c *= uAmb[2] * .7 + .3 * uAmb[5]; vec3 R = reflect(-Vw, N); c += uAmb[2] * smoothstep(.80, .97, R.y) * .55;
    if (uLampC.r > 0.) { vec3 l = normalize(uLampP - vP); c += uLampC * pow(max(dot(N, l), 0.), 40.) * .12 / (dot(uLampP - vP, uLampP - vP) + .5) * smoothstep(uLampA.x - .3, uLampA.y, dot(-l, uLampD)); } c += uHot * vec3(1., .75, .6) * 2.5 * smoothstep(.9, .2, r) * f;
    float lid = smoothstep(-.03, .03, vL.y - mix(.80, -.55, uLid)) + smoothstep(.03, -.03, vL.y - mix(-.92, -.50, uLid)); vec3 sk = uSkinC * 1.05 * amb(N) * .75 + uHotC * uHot * .12; c = mix(c, sk * mix(.45, 1., smoothstep(.0, .16, abs(vL.y - mix(.80, -.55, uLid)))), clamp(lid, 0., 1.));
  } else {
    // inside the mouth, in millimetres from the upper lip
    float mm = vH * 1000., y = q.y * mm, x = q.x * 40., wide = smoothstep(4., 12., mm), side = abs(q.x); vec3 L = amb(-Vw) * .55 + amb(vec3(0., 1., 0.)) * .25; float deep = smoothstep(0., .35, q.y) * smoothstep(1., .72, q.y);
    c = mix(vec3(.050, .020, .017), vec3(.012, .004, .004), deep) * L; float tongue = smoothstep(1., .55, length(vec2(x / 21., (y - mm * 1.02) / max(mm * .46, 1.)))) * wide; c = mix(c, vec3(.30, .085, .075) * L * (.35 + .65 * q.y), tongue * .85);
    float t = x / 5.6 + .5, id = floor(t), f = fract(t) - .5, eye = step(abs(abs(id) - 3.), .4) * step(1.5, abs(id - .0)), len = (6.2 + 4.2 * eye) * (1. - .18 * side) * wide, gap = 1. - smoothstep(.40, .50, abs(f)) * .85, up = smoothstep(len, len - .9, y + f * f * 6. * (1. + eye * 2.5)) * smoothstep(.93, .86, side) * smoothstep(.2, 1.2, y);
    vec3 iv = vec3(.74, .66, .50) * L * gap * mix(.35, 1., smoothstep(0., 3.5, y)) * (1. - .35 * side); c = mix(c, iv, up * wide); float lo = smoothstep(4.6 * wide, 4.6 * wide - .9, mm - y + f * f * 5.) * smoothstep(.78, .70, side) * smoothstep(11., 17., mm); c = mix(c, iv * .7, lo);
    c += uHotC * uHot * (1.1 * wide * (1. - up * .8) * (.4 + .9 * q.y) + .10); float rim = min(min(y, mm - y), (1. - side) * 30.); c = mix(uSkinC * .55 * amb(N) + uHotC * uHot * .10, c, smoothstep(.0, 1.3, rim) * max(wide, .0) + (1. - wide) * .0); if (wide < .5) c *= mix(.42, 1., wide * 2.);
  }
  o = finish(fogIt(c, vP, cameraPosition)); }`;
// wrist pose + frame from the point the palm/knuckles touch
export const PALM = V(.095, -.012, 0);

export class Ape {                 // whole animal from head + hands
  constructor(o = {}) {
    this.amb = Array.from({ length: 6 }, () => V(.4, .4, .4)); this.ghost = { value: 1 }; this.hot = { value: 0 }; this.furC = { value: V(...FUR0) }; this.skinC = { value: V(...SKIN0) }; const p = { shells: o.shells ?? 10, lod: o.lod, furLod: o.furLod, amb: this.amb, ghost: this.ghost, hot: this.hot, furC: this.furC, skinC: this.skinC }; this.jaw = { value: 0 }; this.lid = { value: 0 }; this.gaze = { value: new THREE.Vector2() };
    this.body = new Skin(kit.body, 1, { ...p, jaw: this.jaw }); this.L = new Arm(-1, p); this.R = new Arm(1, p); this.group = new THREE.Group(); this.group.add(...this.body.meshes, ...this.L.meshes, ...this.R.meshes); this.trunk = V(0, .64, -.76); this.feet = [V(), V()]; this.fv = [1, 1]; this.fs = [V(), V()]; this.ft = [V(), V()]; this.fr = [V(), V()]; this.fg = [1, 1]; this.ph = V(); this.pv = V(); this.wet = this.swim = this.tm = 0; this.init = false; this.air = 0;
    this.face = new THREE.Mesh(faceGeo(), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...U, uAmb: { value: this.amb }, uHot: this.hot, uHotC: { value: HOT }, uSkinC: this.skinC, uJaw: this.jaw, uLid: this.lid, uGaze: this.gaze }, vertexShader: FACE_V, fragmentShader: FACE_F })); this.face.frustumCulled = false; this.face.matrixAutoUpdate = false; this.group.add(this.face);
  }
  // how finely the skin is drawn, how finely the fur is, and how many layers of it
  detail(lod, fur, shells) { this.body.detail(lod, fur, shells); this.L.detail(lod, fur, shells); this.R.detail(lod, fur, shells); this.face.visible = true; }
  color(c) { this.furC.value.set(...c); this.skinC.value.set(SKIN0[0] + c[0] * .10, SKIN0[1] + c[1] * .10, SKIN0[2] + c[2] * .10); }
  wind(v, dt) { const w = this.body.u.uWind.value; _x.copy(v).multiplyScalar(-.06); if (_x.length() > .45) _x.setLength(.45); w.lerp(_x, 1 - Math.exp(-dt * 9)); this.L.u.uWind.value.copy(w); this.R.u.uWind.value.copy(w); }
  // pose: {hp, hq, lp, lq, rp, rq, lc, rc} head position is between the eyes
  pose(P, dt = .016, ground = null) {
    const f = _x.set(0, 0, -1).applyQuaternion(P.hq); f.y = 0; if (f.lengthSq() < .05) f.copy(this.trunk).setY(0); f.normalize(); const yaw = Math.atan2(-f.x, -f.z), yq = this.yq ||= Q(); _q.setFromAxisAngle(_y.set(0, 1, 0), yaw); if (!this.init) yq.copy(_q); else yq.slerp(_q, 1 - Math.exp(-dt * 7));
    const gy = ground ? ground(P.hp, 1.7) : 0, h = gy === null ? 9 : P.hp.y - gy; const air = h > 1.25 ? 1 : 0; this.air += (air - this.air) * (1 - Math.exp(-dt * 6)); this.tm += dt;
    // how it is moving: a leap stretches it out, a straight fall does not, and in water it lies flat
    if (this.init) { _x.copy(P.hp).sub(this.ph).multiplyScalar(1 / dt); if (_x.length() < 26) this.pv.lerp(_x, 1 - Math.exp(-dt * 12)); } else this.pv.set(0, 0, 0); this.ph.copy(P.hp); const go = THREE.MathUtils.clamp(Math.hypot(this.pv.x, this.pv.z) / 6.5, 0, 1); this.swim += (this.wet - this.swim) * (1 - Math.exp(-dt * 4)); const sw = this.swim, flat = THREE.MathUtils.clamp(Math.hypot(this.pv.x, this.pv.z) / 1.3, 0, 1);
    const el = THREE.MathUtils.lerp(THREE.MathUtils.lerp(THREE.MathUtils.clamp(.45 + (h - .75) * 1.15, .30, 1.25), 1.28 - .50 * go, this.air), .98 - .70 * flat, sw); const back = _y.set(0, 0, 1).applyQuaternion(yq); const T = _z.copy(back).multiplyScalar(-Math.cos(el)); T.y = Math.sin(el); if (!this.init) this.trunk.copy(T); else this.trunk.lerp(T, 1 - Math.exp(-dt * 8)).normalize();
    const S = this.body, B = S.o, tq = this.tq ||= Q(), up = this.trunk, right = _a.set(1, 0, 0).applyQuaternion(yq); const zz = _b.crossVectors(right, up).normalize(); basis(_a.crossVectors(up, zz).normalize(), up, zz, tq);
    // head frame: rest head faces -z with eyes at (0,.7935,-.2)
    const hb = _c.copy(B[4]).sub(_d.set(0, .7935, -.185)).applyQuaternion(P.hq).add(P.hp); S.set(4, hb, P.hq); const nq = _q2.copy(tq).slerp(P.hq, .5); const nb = this.nb ||= V(); nb.copy(B[3]).sub(B[4]).applyQuaternion(nq).add(hb); S.set(3, nb, nq); const cb = this.cb ||= V(); cb.copy(B[2]).sub(B[3]).applyQuaternion(tq).add(nb); S.set(2, cb, tq); const sb = this.sb ||= V(); sb.copy(B[1]).sub(B[2]).applyQuaternion(tq).add(cb); S.set(1, sb, tq); const pb = this.pb ||= V(); pb.copy(B[0]).sub(B[1]).applyQuaternion(tq).add(sb); S.set(0, pb, tq);
    for (const [arm, sd, hp, hq, c] of [[this.L, -1, P.lp, P.lq, P.lc], [this.R, 1, P.rp, P.rq, P.rc]]) { const sh = _p.set(sd * .285, .53, 0).sub(B[2]).applyQuaternion(tq).add(cb); const u = typeof c === 'number' || !c ? 0 : THREE.MathUtils.smoothstep(hp.y - sh.y, -.35, .20), pole = _e.set(sd * (.75 - .30 * u), -.25 - 1. * u, .62 - .50 * u).applyQuaternion(yq); if (c !== undefined) for (let i = 0; i < 5; i++) arm.curl[i] = typeof c === 'number' ? c : c[i]; arm.pose(sh.clone(), hp, hq, pole.clone()); }
    // legs
    for (let i = 0; i < 2; i++) { const o = i ? 8 : 5, sd = i ? 1 : -1; const hip = B[o].clone().sub(B[0]).applyQuaternion(tq).add(pb); const want = V(sd * .20, 0, .02).applyQuaternion(yq).add(hip); const g = ground ? ground(want, 1.4) : 0; const grounded = g !== null && hip.y - g < .82 && sw < .6; let toe = 0; if (grounded) want.y = g + .05;
      // in the air they push off behind, tuck, and reach for the landing. in water they kick
      else { const u = THREE.MathUtils.clamp(this.pv.y / 5, -1, 1), kick = Math.sin(this.tm * (3 + 5 * go) + i * Math.PI); want.set(sd * (.09 + .05 * Math.abs(u)), u > 0 ? -.34 - .16 * u : -.34 + .15 * u, .04 + (u > 0 ? .34 * u * (.3 + .7 * go) : .22 * u)); if (sw > .01) want.lerp(_e.set(sd * .14, -.10 - .36 * (1 - flat) + .12 * kick, .10 + .46 * flat), sw); toe = Math.max(sw, .3 + .7 * u); want.applyQuaternion(yq); }
      const F = this.feet[i]; if (!grounded) { const R = this.fr[i]; if (!this.init) R.copy(want); else if (this.fg[i]) R.copy(F).sub(hip); this.fg[i] = 0; R.lerp(want, 1 - Math.exp(-dt * 8)); if (R.length() > .66) R.setLength(.66); F.copy(hip).add(R); this.fv[i] = 1; } else { this.fg[i] = 1; if (!this.init) { F.copy(want); this.fv[i] = 1; } if (this.fv[i] >= 1 && F.distanceTo(want) > .26 && this.fv[1 - i] > .5) { this.fv[i] = 0; this.fs[i].copy(F); } if (this.fv[i] < 1) { this.fv[i] = Math.min(1, this.fv[i] + dt * 4.6); const t = this.fv[i], e = t * t * (3 - 2 * t); F.copy(this.fs[i]).lerp(want, e); F.y += Math.sin(Math.PI * t) * .10; } }
      const l1 = B[o].distanceTo(B[o + 1]), l2 = B[o + 1].distanceTo(B[o + 2]), d = F.clone().sub(hip); let D = d.length(); const k = Math.max(1, D / ((l1 + l2) * .995)); d.normalize(); const a = l1 * k, b = l2 * k, ca = THREE.MathUtils.clamp((a * a + D * D - b * b) / (2 * a * D), -1, 1), sa = Math.sqrt(1 - ca * ca); const kp = V(sd * .55, .15, -.85).applyQuaternion(yq); kp.addScaledVector(d, -kp.dot(d)).normalize(); const K = hip.clone().addScaledVector(d, ca * a).addScaledVector(kp, sa * a);
      const aim = (r0, r1, w0, w1, q) => { const r = r1.clone().sub(r0).normalize(), w = w1.clone().sub(w0).normalize(); return q.copy(yq).premultiply(_q.setFromUnitVectors(r.applyQuaternion(yq), w)); }; const q = Q(); S.set(o, hip, aim(B[o], B[o + 1], hip, K, q), k); S.set(o + 1, K, aim(B[o + 1], B[o + 2], K, F, q), k); S.set(o + 2, F, grounded ? yq : q.multiply(_q.setFromAxisAngle(_x.set(1, 0, 0), -.95 * Math.max(0, toe)))); }
    this.face.matrix.copy(S.W[4]); this.face.matrixWorldNeedsUpdate = true; this.init = true;
  }
}
