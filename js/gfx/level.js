// Loads a baked level: quantised geometry, lightmaps, probes and the collision mesh.
import * as THREE from 'three';
import { baked, emissive } from './material.js';

const texCache = new Map(); let maxAniso = 4;
export const setAniso = n => { maxAniso = Math.min(8, n); };
const early = new Map(), grab = async u => { for (let k = 0; ; k++) try { const r = await fetch(u); if (!r.ok) throw new Error(`${u}: ${r.status}`); return await r.blob(); } catch (e) { if (k > 1) throw e; await new Promise(r => setTimeout(r, 500 * (k + 1))); } };
const get = u => { const p = early.get(u) || grab(u); early.delete(u); return p; };
// fetch the next map while this one is still being played. one that did not arrive is forgotten, so it is asked for again when it is needed
export function prefetch(name, dir = 1, g = '') { for (const u of [`${name}.json`, `${name}_lm.jpg`, dir && `${name}_dir.jpg`, g && `${name}_lm_${g}.jpg`]) if (u && !early.has(`assets/levels/${u}`)) { const k = `assets/levels/${u}`, p = grab(k); early.set(k, p); p.catch(() => { if (early.get(k) === p) early.delete(k); }); } }
async function bitmap(url, on) { const b = await get(url); on?.(b.size); return createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); }
export function tex(name, srgb, on, ext = 'jpg') {
  if (!texCache.has(name)) { const p = bitmap(`assets/tex/${name}.${ext}`, on).then(bm => {
    const t = new THREE.Texture(bm); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxAniso; t.minFilter = THREE.LinearMipmapLinearFilter; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }); texCache.set(name, p); p.catch(() => texCache.delete(name)); }
  return texCache.get(name);
}
async function lmTex(url, on) { const t = new THREE.Texture(await bitmap(url, on)); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }
function bytes(s) { const b = atob(s), n = b.length, a = new Uint8Array(n); for (let i = 0; i < n; i++) a[i] = b.charCodeAt(i); return a; }
const half = h => { const s = h >> 15 ? -1 : 1, e = (h >> 10) & 31, f = h & 1023; return e ? s * 2 ** (e - 15) * (1 + f / 1024) : s * 2 ** -14 * f / 1024; };
function halves(s) { const a = new Uint16Array(bytes(s).buffer), o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) o[i] = half(a[i]); return o; }

// how each named surface is shaded. normalScale, roughness remap, reflection strength
export const LOOK = {
  wallpaper: { normalScale: 1.0, spec: .8 }, carpet: { normalScale: 1.15, spec: .35 }, ceiltile: { normalScale: 1, spec: .25 }, paint: { normalScale: .6, spec: 1 },
  pooltile: { normalScale: .55, env: 1, spec: .5 }, concrete: { spec: .5 }, rock: { spec: .4, side: THREE.DoubleSide }, vinyl: { env: 1, normalScale: .5 }, terrazzo: { env: 1, normalScale: .4 }, foam: { spec: .5 }, wood: { spec: .7 }, hotel: { normalScale: 1.1, spec: .3 }, mulch: { normalScale: 1.2, spec: .2 }, forest: { normalScale: 1.2, spec: .3 }, bark: { normalScale: 1.2, spec: .3 }, mural: { normalScale: .5, spec: .5 }, leaves: { leaf: 1, spec: .25 },
};

export class Level {
  constructor(name) { this.name = name; this.group = new THREE.Group(); this.meshes = []; this.dyn = {}; this.mats = []; this.own = []; }
  async load(on = () => {}) {
    const N = this.name, base = `assets/levels/${N}`; const file = await get(`${base}.json`); on(file.size); const txt = await file.text(); const J = this.J = JSON.parse(txt); const buf = bytes(J.data).buffer; J.data = null; this.marks = J.marks; this.meta = J.meta; this.refl = J.refl;
    const g = J.groups[0]; const names = [...new Set(J.meshes.map(m => m.mat))]; const T = {};
    const [lm, dir, grp] = await Promise.all([lmTex(`${base}_lm.jpg`, on), J.dir ? lmTex(`${base}_dir.jpg`, on) : null, g ? lmTex(`${base}_lm_${g.name}.jpg`, on) : null,
      ...names.map(async n => { T[n] = n === 'diffuser' ? { a: await tex('diffuser_a', true, on) } : n === 'leaves' ? { a: await tex('leaves_a', true, on, 'png') } : { a: await tex(n + '_a', true, on), n: await tex(n + '_n', false, on) }; })]);
    this.own.push(lm, dir, grp); const cache = new Map();
    const matFor = m => {
      const glow = m.tag.startsWith('em') || m.tag.startsWith('sky'); const k = [m.mat, m.lit, m.probe, glow ? m.tag : ''].join('|'); if (cache.has(k)) return cache.get(k);
      const L = LOOK[m.mat] || {}; let M;
      if (glow) M = emissive(T[m.mat].a, m.tag.startsWith('em_'));
      else M = baked({ ...L, side: J.meta.two?.includes(m.mat) ? THREE.DoubleSide : L.side, env: null, albedo: T[m.mat].a, normal: T[m.mat].n, lm: m.lit === 'l' ? lm : null, dir: m.lit === 'l' ? dir : null, grp: m.lit === 'l' ? grp : null, range: J.range, rangeG: g?.range, rangeV: J.vrange, box: J.refl[m.probe], caus: !!J.meta.water && (m.mat === 'pooltile' || J.meta.caustics) });
      M.userData = { glossy: !!L.env, probe: m.probe }; cache.set(k, M); this.mats.push(M); return M; };
    for (const m of J.meshes) {
      if (m.tag === 'dyncol') continue;                      // only there to be climbed
      const G = new THREE.BufferGeometry(), n = m.n, q = new Uint16Array(buf, m.p, n * 4), P = new Float32Array(n * 3), uq = new Uint16Array(buf, m.uv, n * 2), uv = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) P[i * 3 + k] = m.lo[k] + q[i * 4 + k] / 65535 * m.ex[k]; uv[i * 2] = m.uo[0] + uq[i * 2] / 65535 * m.us[0]; uv[i * 2 + 1] = m.uo[1] + uq[i * 2 + 1] / 65535 * m.us[1]; }
      const at = (name, a, k, norm) => G.setAttribute(name, new THREE.BufferAttribute(a, k, norm));
      at('position', P, 3); at('uv', uv, 2); at('normal', new Int8Array(buf, m.nr, n * 4), 4, true); at('tan', new Int8Array(buf, m.t, n * 4), 4, true); at('tint', new Uint8Array(buf, m.c, n * 4), 4, true);
      if (m.lm !== undefined) at('lmuv', new Uint16Array(buf, m.lm, n * 2), 2, true); if (m.vl !== undefined) at('vl', new Uint8Array(buf, m.vl, n * 4), 4, true); if (m['vl_' + g?.name] !== undefined) at('vl1', new Uint8Array(buf, m['vl_' + g.name], n * 4), 4, true);
      G.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, m.i, m.ni), 1)); G.boundingSphere = new THREE.Sphere(new THREE.Vector3(m.lo[0] + m.ex[0] / 2, m.lo[1] + m.ex[1] / 2, m.lo[2] + m.ex[2] / 2), Math.hypot(...m.ex) / 2);
      const M = new THREE.Mesh(G, matFor(m)); M.matrixAutoUpdate = false; M.userData = m; this.meshes.push(M);
      if (m.tag.startsWith('dyn')) (this.dyn[m.tag] ||= []).push(M); this.group.add(M);
    }
    if (!this.name.startsWith('atrium')) this.merge(30);      // the hotel draws its floors over and over, piece by piece
    // you can see out of a window, not leave through it
    this.glass = J.meta.hf ? [] : J.meshes.filter(m => m.tag === 'sky').map(m => ({ lo: m.lo, hi: m.lo.map((x, i) => x + m.ex[i]) }));
    const c = J.col; this.col = { p: new Float32Array(buf, c.p, c.nv * 3), i: new Uint32Array(buf, c.i, c.nt * 3), s: new Uint8Array(buf, c.s, c.nt), names: c.surf };
    if (J.probes) { const p = J.probes; this.probe = { n: p.n, pos: new Float32Array(p.pos), amb: halves(p.amb), g: g ? halves(p[g.name]) : null }; this.probeHash(); }
    return this;
  }
  // hundreds of small pieces cost the headset more than a few big ones
  merge(cell) {
    const G = new Map(); for (const m of this.meshes) { if (m.userData.tag.startsWith('dyn')) continue; const c = m.geometry.boundingSphere.center, k = [m.material.uuid, Object.keys(m.geometry.attributes), Math.floor(c.x / cell), Math.floor(c.z / cell)].join(); (G.get(k) || G.set(k, []).get(k)).push(m); }
    for (const L of G.values()) { if (L.length < 2) continue; const g = new THREE.BufferGeometry(), A = L[0].geometry.attributes, nv = L.reduce((n, m) => n + m.geometry.attributes.position.count, 0), ni = L.reduce((n, m) => n + m.geometry.index.count, 0);
      for (const n of Object.keys(A)) { const a = A[n], o = new a.array.constructor(nv * a.itemSize); let k = 0; for (const m of L) { o.set(m.geometry.attributes[n].array, k); k += m.geometry.attributes[n].array.length; } g.setAttribute(n, new THREE.BufferAttribute(o, a.itemSize, a.normalized)); }
      const I = new Uint32Array(ni); let i = 0, v = 0; for (const m of L) { const x = m.geometry.index.array; for (let k = 0; k < x.length; k++) I[i++] = x[k] + v; v += m.geometry.attributes.position.count; } g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); const M = new THREE.Mesh(g, L[0].material); M.matrixAutoUpdate = false; M.userData = L[0].userData; for (const m of L) { m.removeFromParent(); m.geometry.dispose(); } this.meshes = this.meshes.filter(m => !L.includes(m)); this.meshes.push(M); this.group.add(M); } }
  probeHash() { const h = this.ph = new Map(), p = this.probe.pos; for (let i = 0; i < this.probe.n; i++) { const k = `${Math.floor(p[i * 3] / 4)},${Math.floor(p[i * 3 + 2] / 4)}`; (h.get(k) || h.set(k, []).get(k)).push(i); } }
  // smooth ambient cube at a point: inverse-distance blend of nearby probes. out: 6 Vector3
  // a level whose floors repeat has light that repeats with them
  ambient(P, out, G = 1) {
    if (!this.probe) return; const H = this.repeat ?? this.meta.repeat ?? 0, p = this.probe.pos, a = this.probe.amb, g = this.probe.g, cx = Math.floor(P.x / 4), cz = Math.floor(P.z / 4); let W = 0; for (const o of out) o.set(0, 0, 0);
    for (let x = cx - 1; x <= cx + 1; x++) for (let z = cz - 1; z <= cz + 1; z++) for (const i of this.ph.get(`${x},${z}`) || []) {
      const dx = p[i * 3] - P.x, y0 = p[i * 3 + 1] - P.y, dy = (H ? y0 - H * Math.round(y0 / H) : y0) * 1.4, dz = p[i * 3 + 2] - P.z, d = dx * dx + dy * dy + dz * dz, w = 1 / (d * d + .15); W += w;
      for (let k = 0; k < 6; k++) { const j = i * 18 + k * 3, o = out[k]; o.x += a[j] * w; o.y += a[j + 1] * w; o.z += a[j + 2] * w; if (g && G) { o.x += g[j] * w * G; o.y += g[j + 1] * w * G; o.z += g[j + 2] * w * G; } } }
    if (W) for (const o of out) o.multiplyScalar(1 / W); return W; }
  // reflections are photographed from inside the finished level
  capture(renderer, scene, U) {
    const need = new Set(this.mats.filter(m => m.userData.glossy).map(m => m.userData.probe)); if (!need.size) return; const keep = [U.uOut.value, U.uExp.value, U.uGrain.value, U.uFogD.value]; U.uOut.value = 0; this.envs ||= [];
    for (const i of need) { const r = this.refl[i]; if (!r) continue; const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); const cam = new THREE.CubeCamera(.05, 200, rt); cam.position.set(...r.c); cam.updateMatrixWorld(true); cam.update(renderer, scene); this.envs[i] = rt; }
    for (const m of this.mats) if (m.userData.glossy && this.envs[m.userData.probe]) { m.uniforms.tEnv.value = this.envs[m.userData.probe].texture; m.defines.ENV = 1; m.needsUpdate = true; }
    [U.uOut.value, U.uExp.value, U.uGrain.value, U.uFogD.value] = keep; }
  dispose() { for (const m of this.meshes) m.geometry.dispose(); for (const m of this.mats) m.dispose(); for (const t of this.own) t?.dispose(); for (const e of this.envs || []) e?.dispose(); this.group.removeFromParent(); }
}
