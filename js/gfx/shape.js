// Chunky shapes for things that move: rings of corners joined into tubes, plates and lumps, with bones to bend them.
// Everything that walks about in here is drawn with these, so nothing has to be downloaded for it.
import * as THREE from 'three';
const sgn = Math.sign, { abs, cos, sin, PI } = Math, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix3 = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

export class Shape {
  constructor() { this.P = []; this.B = []; this.F = []; }
  // a corner, and the bones it hangs on: [[bone, weight], ...] or just a bone
  v(p, b) { this.P.push(p); this.B.push(typeof b === 'number' ? [[b, 1]] : b); return this.P.length - 1; }
  // a face. a: what it is made of { m: 0 fur 1 skin, c: colour, t: tone, o: shade, g: gloss, k: special, crease: degrees }
  f(i, a) { this.F.push({ i, a }); return this; }
  // one ring of corners. c centre, u and w two axes as long as the ring is wide, w2 for the other half, e how square
  ring(r, n, turn = .5) { const { c, u, w, w2 = r.w, u2 = r.u, e = 2, b = 0 } = r, o = []; for (let i = 0; i < n; i++) { const t = 2 * PI * (i + turn) / n, C = cos(t), S = sin(t), x = sgn(C) * abs(C) ** (2 / e), y = sgn(S) * abs(S) ** (2 / e), U = x < 0 ? u2 : u, W = y < 0 ? w2 : w; let p = [0, 1, 2].map(k => c[k] + U[k] * x + W[k] * y); if (r.fix) p = r.fix(p, i, t) || p; o.push(this.v(p, b)); } return o; }
  // a tube through rings. cap 1: close the start, 2: close the end, 3: both
  tube(R, n, a, { cap = 3, turn = .5, wrap = 0 } = {}) {
    const A = typeof a === 'function' ? a : () => a, L = R.map(r => this.ring(r, n, turn)), P = this.P, m = Math.max(0, Math.floor(L.length / 2) - 1);
    // whichever way round it was built, it faces outwards
    const q0 = [L[m][0], L[m][1], L[m + 1][1], L[m + 1][0]], N = cross(sub(P[q0[1]], P[q0[0]]), sub(P[q0[3]], P[q0[0]])), mid = mix3(R[m].c, R[m + 1].c, .5), out = dot(N, sub(mix3(P[q0[0]], P[q0[2]], .5), mid)) >= 0, quad = (q, k, i) => { let f = A(k, i, q); if (wrap && !f.uv && k >= 0 && k + 1 < L.length) { const l = i / n * wrap, r = (i + 1) / n * wrap; f = { ...f, uvs: [[l, far[k]], [r, far[k]], [r, far[k + 1]], [l, far[k + 1]]] }; if (!out) f.uvs.reverse(); } this.f(out ? q : q.reverse(), f); };
    // wrap: how many times the pattern goes round before it meets itself. it runs along the tube
    const far = [0]; for (let k = 1; k < R.length; k++) far.push(far[k - 1] + Math.hypot(...sub(R[k].c, R[k - 1].c), Math.hypot(...R[k].u) - Math.hypot(...R[k - 1].u)) * 1.84);
    for (let k = 0; k + 1 < L.length; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; quad([L[k][i], L[k][j], L[k + 1][j], L[k + 1][i]], k, i); }
    if (cap & 1) quad([...L[0]].reverse(), -1, 0); if (cap & 2) quad([...L[L.length - 1]], L.length, 0); return L; }
  // a ball or an egg: r the three half widths, q which way it is turned
  egg(c, r, b, a, { n = 10, m = 6, axis = 1, from = 0, to = 1, turn = .5, bend } = {}) { const R = [], ax = [0, 0, 0]; ax[axis] = 1; const [i1, i2] = [(axis + 2) % 3, (axis + 1) % 3]; for (let k = 0; k <= m; k++) { const t = PI * (from + (to - from) * k / m), s = Math.max(.02, sin(t)), h = -cos(t), u = [0, 0, 0], w = [0, 0, 0], C = [...c]; u[i1] = r[i1] * s; w[i2] = r[i2] * s; C[axis] += r[axis] * h; R.push({ c: C, u, w, b: typeof b === 'function' ? b(C) : b, fix: bend }); } return this.tube(R, n, a, { turn }); }
  // turn the last corners from i0 on by a matrix or function
  move(i0, fn) { for (let i = i0; i < this.P.length; i++) this.P[i] = fn(this.P[i]); return this; }
  // the same again on the other side
  mirror(i0, f0, map = b => b, x = 0) { const n = this.P.length, m = this.F.length, at = {}; for (let i = i0; i < n; i++) at[i] = this.v([2 * x - this.P[i][0], this.P[i][1], this.P[i][2]], this.B[i].map(([b, w]) => [map(b), w])); for (let k = f0; k < m; k++) this.f([...this.F[k].i].reverse().map(i => at[i]), this.F[k].a); return this; }
  // corners that touch the same corner share its light unless the edge between them is sharp. texels are the same size everywhere: the pattern is laid on from whichever side a face looks to
  build({ crease = 40, grain = 118, shade = null } = {}) {
    const P = this.P, near = new Map(), key = p => `${Math.round(p[0] * 2e4)},${Math.round(p[1] * 2e4)},${Math.round(p[2] * 2e4)}`, id = P.map(p => { const k = key(p); if (!near.has(k)) near.set(k, near.size); return near.get(k); });
    const T = []; for (const f of this.F) { const keep = f.i.map((v, i) => id[v] !== id[f.i[(i + 1) % f.i.length]]), q = f.i.filter((_, i) => keep[i]), t = f.a.uvs?.filter((_, i) => keep[i]); if (q.length < 3) continue; let N = [0, 0, 0]; for (let i = 0; i < q.length; i++) { const a = P[q[i]], b = P[q[(i + 1) % q.length]]; N[0] += (a[1] - b[1]) * (a[2] + b[2]); N[1] += (a[2] - b[2]) * (a[0] + b[0]); N[2] += (a[0] - b[0]) * (a[1] + b[1]); } const ar = Math.hypot(...N); if (ar < 1e-9) continue; T.push({ q, t, n: norm(N), ar, a: f.a, c: q.reduce((s, v) => s.map((x, k) => x + P[v][k] / q.length), [0, 0, 0]) }); }
    const at = new Map(); T.forEach((t, i) => { for (const v of t.q) (at.get(id[v]) || at.set(id[v], []).get(id[v])).push(i); });
    const pos = [], nor = [], bi = [], bw = [], col = [], msk = [], uv = [], idx = [];
    for (const [ti, t] of T.entries()) {
      const a = t.a, lim = cos((a.crease ?? crease) * PI / 180), n = t.n, ax = [0, 1, 2].sort((i, j) => abs(n[j]) - abs(n[i]))[0], base = pos.length / 3; for (const [vi, v] of t.q.entries()) {
        const p = P[v]; let N = [0, 0, 0]; for (const j of at.get(id[v])) if (j === ti || dot(T[j].n, n) > lim && (T[j].a.s ?? 0) === (a.s ?? 0)) N = N.map((x, k) => x + T[j].n[k] * Math.sqrt(T[j].ar)); N = norm(N); pos.push(...p); nor.push(...N.map(x => Math.round(x * 127)), 0);
        const B = [...this.B[v]].sort((x, y) => y[1] - x[1]).slice(0, 4), s = B.reduce((x, y) => x + y[1], 0); for (let k = 0; k < 4; k++) { bi.push(B[k]?.[0] ?? 0); bw.push(Math.round((B[k]?.[1] ?? 0) / s * 255)); }
        const c = typeof a.c === 'function' ? a.c(p, N) : a.c || [1, 1, 1], tn = typeof a.t === 'function' ? a.t(p, N) : a.t ?? 1, o = (shade ? shade(p, N, a) : 1) * (typeof a.o === 'function' ? a.o(p, N) : a.o ?? 1); col.push(...c.map(x => Math.round(255 * Math.min(1, Math.sqrt(Math.max(0, x * tn * .5))))), Math.round(255 * (a.g ?? 0))); msk.push(Math.round(255 * (a.m ?? 0)), Math.round(255 * Math.min(1, Math.max(0, o))), Math.round(255 * (a.k ?? 0)), Math.round(255 * (a.x ?? 0)));
        if (t.t) uv.push(...t.t[vi]); else if (a.uv) uv.push(...a.uv(p, N)); else uv.push(...(ax === 0 ? [p[2], p[1]] : ax === 1 ? [p[0], p[2]] : [p[0], p[1]]).map(x => x * grain / 64)); }
      for (let k = 1; k + 1 < t.q.length; k++) idx.push(base, base + k, base + k + 1); }
    const g = new THREE.BufferGeometry(), set = (n, T, a, s, m) => g.setAttribute(n, new THREE.BufferAttribute(new T(a), s, !!m)); set('position', Float32Array, pos, 3); set('normal', Int8Array, nor, 4, 1); set('bi', Uint8Array, bi, 4); set('bw', Uint8Array, bw, 4, 1); set('col', Uint8Array, col, 4, 1); set('msk', Uint8Array, msk, 4, 1); set('uv', Float32Array, uv, 2); g.setIndex(pos.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(idx), 1) : new THREE.BufferAttribute(new Uint16Array(idx), 1)); return g; }
}
// a small square of noise with hard edges, like fur drawn on squared paper. r: hairs, g: patches, b: specks
let GR; export function grain() {
  if (GR) return GR; const N = 64, D = new Uint8Array(N * N * 4); let s = 7; const R = () => (s = Math.imul(s ^ s >>> 15, 2246822519) + 1013904223 >>> 0) / 4294967296, H = Array.from({ length: N * N }, R), at = (x, y) => H[(y & 63) * N + (x & 63)];
  const soft = (x, y, k) => { const X = x / k, Y = y / k, i = Math.floor(X), j = Math.floor(Y), f = X - i, g = Y - j, w = 64 / k, h = (a, b) => H[(((b % w + w) % w) * 131 + ((a % w + w) % w) * 17 + k * 7) % (N * N)]; return (h(i, j) * (1 - f) + h(i + 1, j) * f) * (1 - g) + (h(i, j + 1) * (1 - f) + h(i + 1, j + 1) * f) * g; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const len = 2 + Math.floor(at(x, 0) * 3), off = Math.floor(at(x, 9) * 7), st = at(x, Math.floor((y + off) / len) * 3 + 1), i = (y * N + x) * 4; D[i] = 255 * (.62 * st + .38 * at(x + 5, y)); D[i + 1] = 255 * (.6 * soft(x, y, 16) + .4 * soft(x, y, 8)); D[i + 2] = 255 * at(x + 31, y + 17); D[i + 3] = 255; }
  GR = new THREE.DataTexture(D, N, N, THREE.RGBAFormat); GR.wrapS = GR.wrapT = THREE.RepeatWrapping; GR.magFilter = THREE.NearestFilter; GR.minFilter = THREE.LinearMipmapLinearFilter; GR.generateMipmaps = true; GR.anisotropy = 4; GR.needsUpdate = true; return GR; }
