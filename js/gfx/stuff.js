// Small things laid over the baked rooms: signs, wet handprints, contact shadows, dust, splashes.
import * as THREE from 'three';
import { baked, shadowMat, U, COMMON } from './material.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export function canvasTex(w, h, draw, mips = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.premultiplyAlpha = false; t.anisotropy = 8; if (mips) { t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; } return t; }

// a printed sheet, painted arrow or stain on a surface. lit by the same probes as everything that moves
export class Decals {
  constructor(scene) { this.scene = scene; this.list = []; }
  clear() { for (const m of this.list) { m.removeFromParent(); m.geometry.dispose(); m.material.uniforms.tA.value?.dispose?.(); m.material.dispose(); } this.list = []; }
  // p: centre, n: out of the surface, up: which way is up on the sheet
  add(level, w, h, tex, p, n, up = V(0, 1, 0), o = {}) {
    const g = new THREE.PlaneGeometry(w, h, o.seg || 1, 1), k = g.getAttribute('position').count; const uv = g.getAttribute('uv'); for (let i = 0; i < k; i++) uv.setY(i, uv.getY(i) - 1);           // shader flips v
    if (o.curl) { const P = g.getAttribute('position'); for (let i = 0; i < k; i++) { const a = (P.getX(i) / w + .5); P.setZ(i, o.curl * a * a * a); } g.computeVertexNormals(); }
    g.setAttribute('tan', new THREE.BufferAttribute(Float32Array.from({ length: k * 4 }, (_, i) => i % 4 ? 0 : 1), 4)); g.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(k * 4).fill(1), 4));
    const M = baked({ dyn: 1, blend: 1, albedo: tex, spec: o.spec ?? .15, roughMul: 0, roughAdd: o.rough ?? .8, opacity: o.opacity ?? 1, side: o.side }); const m = new THREE.Mesh(g, M); const z = V().copy(n).normalize(), x = V().crossVectors(up, z).normalize(), y = V().crossVectors(z, x); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); m.position.copy(p).addScaledVector(z, o.lift ?? .003); m.renderOrder = 1; level?.ambient(V().copy(p).addScaledVector(z, .12), M.uniforms.uAmb.value, 1); m.userData.p = V().copy(p).addScaledVector(z, .12); this.scene.add(m); this.list.push(m); return m; }
}

// one gorilla hand, pressed flat. drawn once, stamped everywhere
export function handTex() { return canvasTex(256, 256, g => {
  g.clearRect(0, 0, 256, 256); const blob = (x, y, rx, ry, a, n = 26) => { for (let i = 0; i < n; i++) { const q = Math.random() * 6.28, r = Math.sqrt(Math.random()); g.globalAlpha = .10 + .10 * Math.random(); g.beginPath(); g.ellipse(x + Math.cos(q) * rx * r * .35, y + Math.sin(q) * ry * r * .35, rx * (.62 + .3 * Math.random()), ry * (.62 + .3 * Math.random()), a, 0, 6.3); g.fill(); } };
  g.fillStyle = '#fff'; blob(128, 166, 62, 50, 0, 40); blob(104, 186, 36, 38, .3); blob(158, 180, 32, 40, -.3); [[66, 78, 19, 40, -.24], [106, 54, 20, 46, -.07], [148, 56, 20, 45, .08], [186, 84, 18, 38, .26]].forEach(q => { blob(q[0], q[1], q[2], q[3], q[4]); blob(q[0] + q[4] * -30, q[1] + 52, q[2] * .9, 20, q[4], 14); }); blob(212, 158, 30, 17, -.75);
  g.globalCompositeOperation = 'destination-out'; g.lineCap = 'round'; for (let i = 0; i < 9; i++) { g.globalAlpha = .35; g.lineWidth = 1.2 + Math.random() * 2; g.beginPath(); const y = 130 + i * 10; g.moveTo(70 + Math.random() * 20, y); g.quadraticCurveTo(128, y - 20 + Math.random() * 30, 186 - Math.random() * 20, y + Math.random() * 14); g.stroke(); } }); }

// wet prints: a pool of quads in one draw call, each darkening the floor and catching the light, drying slowly
export class Prints {
  constructor(scene, max = 72) {
    this.max = max; this.i = 0; const g = this.g = new THREE.InstancedBufferGeometry(); const q = new THREE.PlaneGeometry(1, 1); g.setIndex(q.index); g.setAttribute('position', q.getAttribute('position')); g.setAttribute('uv', q.getAttribute('uv')); const at = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }; this.P = at('ip', 3); this.X = at('ix', 4); this.Y = at('iy', 4); this.L = at('il', 4); g.instanceCount = max;
    this.m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -3, uniforms: { ...U, tH: { value: handTex() } },
      vertexShader: `in vec3 ip; in vec4 ix, iy, il; out vec2 q; out vec3 vP; flat out vec4 vL; flat out vec3 vN; flat out float vR; void main(){ q = uv; vec3 p = ip + ix.xyz * position.x + iy.xyz * position.y; vP = p; vL = il; vN = normalize(cross(ix.xyz, iy.xyz)); vR = ix.w; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader: `${COMMON} in vec2 q; in vec3 vP; flat in vec4 vL; flat in vec3 vN; flat in float vR; out vec4 o; uniform sampler2D tH;
        void main(){ float age = uTime - vL.w; if (age < 0. || age > vR) discard; float dry = clamp(age / vR, 0., 1.); vec2 u = vec2(q.x, 1. - q.y); float a = texture(tH, u).a; float e = smoothstep(dry * .9, dry * .9 + .28, a); if (e < .02) discard; vec3 V = normalize(cameraPosition - vP); float ax = texture(tH, u + vec2(.012, 0.)).a, ay = texture(tH, u + vec2(0., .012)).a; vec3 N = normalize(vN + .5 * vec3(a - ax, 0., a - ay)); float F = .03 + .97 * pow(1. - max(dot(N, V), 0.), 5.); vec3 c = vL.rgb * F * 1.6; o = finish(fogIt(c, vP, cameraPosition)); o.a = e * mix(.42, .9, clamp(F * 2., 0., 1.)) * (1. - dry * dry); }` });
    this.mesh = new THREE.Mesh(g, this.m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; scene.add(this.mesh); for (let i = 0; i < max; i++) this.L.setW(i, 1e6); this.amb = Array.from({ length: 6 }, V); }
  // f: fingers, side: -1 left, 1 right
  stamp(level, p, n, f, side, life = 26, size = .27) { const i = this.i++ % this.max, y = _a.copy(f).addScaledVector(n, -f.dot(n)).normalize(), x = _b.crossVectors(y, n).normalize(); level.ambient(p, this.amb, 1); this.P.setXYZ(i, p.x + n.x * .004, p.y + n.y * .004, p.z + n.z * .004); this.X.setXYZW(i, x.x * size * side, x.y * size * side, x.z * size * side, life); this.Y.setXYZW(i, y.x * size, y.y * size, y.z * size, 0); const k = this.amb[2]; this.L.setXYZW(i, k.x, k.y, k.z, U.uTime.value); if (side < 0) { this.Y.setW(i, 1); } for (const a of [this.P, this.X, this.Y, this.L]) a.needsUpdate = true; }
  clear() { for (let i = 0; i < this.max; i++) this.L.setW(i, 1e6); this.L.needsUpdate = true; }
}

// blob shadows: cheap, soft, and the reason things look like they touch the floor
export class Shadows {
  constructor(scene, max = 28) { this.max = max; const g = new THREE.PlaneGeometry(1, 1); this.a = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); g.setAttribute('ia', this.a); this.m = new THREE.InstancedMesh(g, shadowMat(), max); this.m.frustumCulled = false; this.m.renderOrder = 1; scene.add(this.m); this.n = 0; }
  begin() { this.n = 0; }
  put(W, p, r, k = .55, h = 1.3) { if (this.n >= this.max) return; const c = W.ray(p, DOWN, h); if (!c || c.n.y < .4) return; const t = c.t / h, s = r * (1 + t * 1.1) * 2; _q.setFromUnitVectors(Z, c.n); _m.compose(_a.copy(c.p).addScaledVector(c.n, .006), _q, _b.set(s, s, 1)); this.m.setMatrixAt(this.n, _m); this.a.array[this.n++] = k * (1 - t) * (1 - t); }
  end() { this.m.count = this.n; this.m.instanceMatrix.needsUpdate = true; this.a.needsUpdate = true; }
}

// dust hanging in the light, and drops of water when something breaks the surface
export class Motes {
  constructor(scene, n = 260) {
    const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), s = new Float32Array(n * 2); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) p[i * 3 + k] = Math.random(); s[i * 2] = Math.random(); s[i * 2 + 1] = Math.random(); } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('sd', new THREE.BufferAttribute(s, 2));
    this.u = { ...U, uBox: { value: 5 }, uK: { value: .5 }, uL: { value: V(.5, .5, .5) }, uPx: { value: 900 }, uWet: { value: 0 } };
    this.m = new THREE.Points(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.u,
      vertexShader: `uniform float uTime, uBox, uPx, uWet; in vec2 sd; out float a; out vec3 vP; void main(){ vec3 d = position * uBox + vec3(sin(uTime * .11 + sd.x * 40.), uTime * (.012 + .05 * uWet) * (sd.y - .3 + uWet), cos(uTime * .09 + sd.y * 50.)) * .35; vec3 p = mod(d - cameraPosition, uBox) - uBox * .5; vP = p + cameraPosition; float L = length(p); a = smoothstep(uBox * .5, uBox * .3, L) * smoothstep(.12, .5, L) * (.35 + .65 * sd.x); vec4 e = viewMatrix * vec4(vP, 1.); gl_Position = projectionMatrix * e; gl_PointSize = clamp(uPx * (.0011 + .0022 * sd.y) / max(-e.z, .05), 1., 5.); }`,
      fragmentShader: `${COMMON} in float a; in vec3 vP; out vec4 o; uniform float uK; uniform vec3 uL; void main(){ vec2 q = gl_PointCoord * 2. - 1.; float r = dot(q, q); if (r > 1.) discard; vec3 c = uL; if (uLampC.r > 0.) { vec3 l = vP - uLampP; float d2 = dot(l, l); c += uLampC * smoothstep(uLampA.x, uLampA.y, dot(l / sqrt(d2), uLampD)) / (d2 + .35) * .5; } o = vec4(c * uK * a * (1. - r) * (uOut == 0 ? 1. : uExp) * .11, 1.); }` })); this.m.frustumCulled = false; this.m.renderOrder = 5; scene.add(this.m); }
}
export class Drops {
  constructor(scene, n = 220) { this.n = n; this.i = 0; const g = this.g = new THREE.BufferGeometry(); this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.t = new Float32Array(n).fill(-99); this.A = new THREE.BufferAttribute(this.p, 3); this.B = new THREE.BufferAttribute(this.v, 3); this.C = new THREE.BufferAttribute(this.t, 1); g.setAttribute('position', this.A); g.setAttribute('vel', this.B); g.setAttribute('t0', this.C); this.L = { value: V(.5, .5, .5) }; this.px = { value: 900 };
    this.m = new THREE.Points(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, uniforms: { ...U, uL: this.L, uPx: this.px }, vertexShader: `uniform float uTime, uPx; in vec3 vel; in float t0; out float a; void main(){ float t = uTime - t0; vec3 p = position + vel * t - vec3(0., 4.9 * t * t, 0.); a = t < 0. || t > .95 ? 0. : 1. - t / .95; vec4 e = viewMatrix * vec4(p, 1.); gl_Position = a > 0. ? projectionMatrix * e : vec4(2., 2., 2., 1.); gl_PointSize = clamp(uPx * .013 / max(-e.z, .1), 1., 14.); }`, fragmentShader: `${COMMON} in float a; out vec4 o; uniform vec3 uL; void main(){ vec2 q = gl_PointCoord * 2. - 1.; float r = dot(q, q); if (r > 1.) discard; o = finish(uL * (.55 + .8 * step(.3, -q.y + q.x * .4)) + .02); o.a = a * .55 * (1. - r * r); }` })); this.m.frustumCulled = false; this.m.renderOrder = 6; scene.add(this.m); }
  burst(p, y, v, n = 30) { for (let k = 0; k < n; k++) { const i = this.i++ % this.n, a = Math.random() * 6.283, s = (.25 + .75 * Math.random()) * v; this.p.set([p.x + Math.cos(a) * .12, y + .01, p.z + Math.sin(a) * .12], i * 3); this.v.set([Math.cos(a) * s * .42, s * (.7 + .5 * Math.random()), Math.sin(a) * s * .42], i * 3); this.t[i] = U.uTime.value - Math.random() * .03; } this.A.needsUpdate = this.B.needsUpdate = this.C.needsUpdate = true; }
}
const DOWN = V(0, -1, 0), Z = V(0, 0, 1), _a = V(), _b = V(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
