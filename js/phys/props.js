// Loose things: chairs, balls, suitcases. Small rigid bodies that collide with the baked world,
// get shoved by hands and shoulders, float, and can be carried and thrown.
import * as THREE from 'three';
import { baked } from '../gfx/material.js';
import { tex, LOOK } from '../gfx/level.js';
import { surfOf } from './world.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(); const { clamp } = THREE.MathUtils;
const dec = (s, T) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < a.length; i++) a[i] = b.charCodeAt(i); return new T(a.buffer); };
let lib = null;
export async function loadProps() { return lib ||= fetch('assets/loose.json').then(r => r.json()).then(async J => {
  for (const o of Object.values(J)) { const g = o.geo = new THREE.BufferGeometry(), at = (n, a, k, s) => g.setAttribute(n, new THREE.BufferAttribute(a, k, s)); at('position', dec(o.P, Float32Array), 3); at('normal', dec(o.N, Int8Array), 4, true); at('tan', dec(o.T, Int8Array), 4, true); at('uv', dec(o.U, Float32Array), 2); at('tint', dec(o.C, Uint8Array), 4, true); g.setIndex(new THREE.BufferAttribute(dec(o.F, Uint16Array), 1)); g.computeBoundingSphere(); for (const k of 'PNTUCF') delete o[k]; }
  return J; }); }
const BOUNCE = { beachball: .62, pitball: .55, boomer: .45, ring: .35, cube: .30, cyl: .30 }, SND = { chair: ['metal', .8], sign: ['hard', .9], beachball: ['foam', 1.6], ring: ['foam', 1.3], suitcase: ['wood', .8], suitcase2: ['wood', .95], pitball: ['hard', 1.5], cube: ['foam', .9], cyl: ['foam', 1], boomer: ['hard', .7], panel: ['wood', 1], card: ['carpet', 2] };

export class Props {
  constructor(world, scene) { this.W = world; this.scene = scene; this.list = []; this.still = []; this.ev = []; this.g = 9.8; this.level = null; }
  clear() { for (const o of [...this.list, ...this.still]) { o.mesh.removeFromParent(); o.mesh.material.dispose(); } this.list.length = this.still.length = 0; }
  // a mesh lit by the level's probes; tint multiplies the baked colours
  async mesh(name, tint, o = {}) { const J = await loadProps(), L = J[name], m = L.mat; const M = baked({ ...(LOOK[m] || {}), env: null, dyn: 1, albedo: await tex(m + '_a', true), normal: await tex(m + '_n', false), spec: .6, ...o }); const g = tint ? L.geo.clone() : L.geo; if (tint) { const a = g.getAttribute('tint'), b = a.array.slice(); for (let i = 0; i < b.length; i += 4) for (let k = 0; k < 3; k++) b[i + k] = Math.min(255, b[i + k] * Math.sqrt(tint[k])); g.setAttribute('tint', new THREE.BufferAttribute(b, 4, true)); } const me = new THREE.Mesh(g, M); me.userData.lib = L; me.userData.amb = M.uniforms.uAmb.value; return me; }
  // scenery that only moves when told to
  async fixed(name, p, q, tint) { const mesh = await this.mesh(name, tint); mesh.position.copy(p); if (q) mesh.quaternion.copy(q); this.scene.add(mesh); const o = { name, mesh, p: mesh.position, q: mesh.quaternion, lit: null }; this.still.push(o); return o; }
  async add(name, p, q, tint) {
    const mesh = await this.mesh(name, tint), L = mesh.userData.lib, h = V(...L.h), m = L.mass, ball = L.shape === 'ball'; mesh.position.copy(p); if (q) mesh.quaternion.copy(q); this.scene.add(mesh); const k = ball ? 2.5 / (m * h.x * h.x) : 0;
    const o = { name, mesh, p: mesh.position, q: mesh.quaternion, v: V(), w: V(), h, m, ball, r: ball ? h.x : Math.hypot(h.x, h.y, h.z), ii: ball ? V(k, k, k) : V(3 / (m * (h.y * h.y + h.z * h.z)), 3 / (m * (h.x * h.x + h.z * h.z)), 3 / (m * (h.x * h.x + h.y * h.y))), e: BOUNCE[name] ?? .15, mu: ball ? .5 : .55, rest: 0, asleep: false, held: null, quiet: .3, float: ['beachball', 'ring', 'pitball', 'boomer', 'cube', 'cyl', 'suitcase', 'suitcase2'].includes(name) };
    this.list.push(o); return o; }
  remove(o) { o.mesh.removeFromParent(); this.list = this.list.filter(x => x !== o); this.still = this.still.filter(x => x !== o); }
  wake(o) { o.asleep = false; o.rest = 0; }
  // impulse J at world point (r from centre)
  kick(o, r, J) { o.v.addScaledVector(J, 1 / o.m); _t.crossVectors(r, J).applyQuaternion(_qi.copy(o.q).invert()).multiply(o.ii).applyQuaternion(o.q); o.w.add(_t); }
  // effective inverse mass along n at r
  inv(o, r, n) { _t.crossVectors(r, n).applyQuaternion(_qi.copy(o.q).invert()).multiply(o.ii).applyQuaternion(o.q); return 1 / o.m + _t.cross(r).dot(n); }
  hitWorld(o, r, n, depth, s, dt) {
    _vp.crossVectors(o.w, r).add(o.v); const vn = _vp.dot(n); o.p.addScaledVector(n, Math.max(0, depth - .002) * .55); if (vn >= 0) return 0; const j = -(1 + (vn < -.7 ? o.e : 0)) * vn / this.inv(o, r, n); this.kick(o, r, _j.copy(n).multiplyScalar(j)); _vp.crossVectors(o.w, r).add(o.v); _tn.copy(_vp).addScaledVector(n, -_vp.dot(n)); const vt = _tn.length(); if (vt > 1e-3) { _tn.multiplyScalar(1 / vt); const mu = o.mu * (surfOf(s).slip ? .12 : 1), jt = Math.min(vt / this.inv(o, r, _tn), mu * j); this.kick(o, r, _j.copy(_tn).multiplyScalar(-jt)); } return -vn; }
  // where a point is nearest to the object: writes _c (point) and _n (out of the object), returns distance (negative inside)
  near(o, P) {
    if (o.ball) { _n.copy(P).sub(o.p); const d = _n.length() || 1e-4; _n.multiplyScalar(1 / d); _c.copy(o.p).addScaledVector(_n, o.r); return d - o.r; }
    _l.copy(P).sub(o.p).applyQuaternion(_qi.copy(o.q).invert()); const h = o.h, x = clamp(_l.x, -h.x, h.x), y = clamp(_l.y, -h.y, h.y), z = clamp(_l.z, -h.z, h.z); let d;
    if (x === _l.x && y === _l.y && z === _l.z) { const a = h.x - Math.abs(x), b = h.y - Math.abs(y), c = h.z - Math.abs(z); _n.set(0, 0, 0); if (a < b && a < c) { _n.x = Math.sign(x) || 1; d = -a; } else if (b < c) { _n.y = Math.sign(y) || 1; d = -b; } else { _n.z = Math.sign(z) || 1; d = -c; } _c.copy(_l); }
    else { _c.set(x, y, z); _n.copy(_l).sub(_c); d = _n.length(); _n.multiplyScalar(1 / d); }
    _c.applyQuaternion(o.q).add(o.p); _n.applyQuaternion(o.q); return d; }
  // something that will not give way (a hand, a shoulder) touches the object
  shove(o, P, R, vel, k = 1) {
    if (o.held || _d0.copy(P).sub(o.p).lengthSq() > (o.r + R) ** 2) return false; const d = this.near(o, P); if (d > R) return false; _n.negate(); const r = _r.copy(_c).sub(o.p); _vp.crossVectors(o.w, r).add(o.v); const want = Math.max(0, vel.dot(_n)) + Math.min(R - d, .1) * 6, vn = _vp.dot(_n); if (vn < want) { this.kick(o, r, _j.copy(_n).multiplyScalar((want - vn) / this.inv(o, r, _n) * k)); this.wake(o); if (want - vn > 1.2 && o.quiet <= 0) { this.ev.push({ type: 'hit', name: o.name, p: _c.clone(), v: want - vn }); o.quiet = .12; } } return true; }
  pick(P, R) { let best = null, bd = R; for (const o of this.list) { if (o.held || o.name === 'panel') continue; const d = this.near(o, P); if (d < bd) { bd = d; best = o; } } return best; }
  aim(from, dir, max) { let best = null, bs = .36; for (const o of this.list) { if (o.held || o.name === 'panel') continue; _d0.copy(o.p).sub(from); const t = _d0.dot(dir); if (t < .1 || t > max + o.r) continue; const miss = _d0.addScaledVector(dir, -t).length() - o.r * .8; if (miss < bs) { bs = miss; best = o; } } return best; }
  hold(o, by) { o.held = by; this.wake(o); }
  // what you let go of is clear of your own body for a moment, or your chest would throw it a second time
  drop(o, v) { o.held = null; o.let = .5; if (v) o.v.copy(v); if (o.v.length() > 13) o.v.setLength(13); o.w.multiplyScalar(.5); this.wake(o); }
  step(dt, movers) {
    this.ev.length = 0; const W = this.W;
    for (const o of this.list) {
      o.quiet -= dt; if (o.let > 0) o.let -= dt; for (const m of movers) if (!o.held && !(m.me && o.let > 0)) this.shove(o, m.p, m.r, m.v, m.k ?? 1); if (o.asleep) continue;
      const n = 2, h = dt / n; let hit = 0, hs = 0, touching = false;
      for (let it = 0; it < n; it++) {
        if (o.held) { const H = o.held; o.v.copy(H.p).sub(o.p).multiplyScalar(18); if (o.v.length() > 11) o.v.setLength(11); _q2.copy(H.q).multiply(_qi.copy(o.q).invert()); if (_q2.w < 0) { _q2.x *= -1; _q2.y *= -1; _q2.z *= -1; _q2.w *= -1; } const a = 2 * Math.acos(clamp(_q2.w, -1, 1)), s = Math.sqrt(Math.max(1e-9, 1 - _q2.w * _q2.w)); o.w.set(_q2.x / s, _q2.y / s, _q2.z / s).multiplyScalar(a * 14); if (a < 1e-3) o.w.set(0, 0, 0); }
        else { o.v.y -= this.g * h; const w = o.float ? W.waterAt(o.p) : null; if (w) { const sub = clamp((w.y - (o.p.y - o.h.y * .9)) / (o.h.y * 1.8), 0, 1); o.v.y += this.g * h * sub * (o.name[0] === 's' ? 1.7 : 3.2); const k = Math.exp(-h * 3.2 * sub); o.v.x *= Math.exp(-h * .7 * sub); o.v.z *= Math.exp(-h * .7 * sub); o.v.y *= k; o.w.multiplyScalar(Math.exp(-h * 1.6 * sub)); if (o.name === 'ring' && sub > 0) { _t.set(0, 1, 0).applyQuaternion(o.q).cross(UP).multiplyScalar(h * 14); o.w.add(_t); } } }
        o.v.multiplyScalar(Math.exp(-h * (o.name === 'beachball' ? .55 : .05))); o.w.multiplyScalar(Math.exp(-h * .45)); if (o.w.length() > 22) o.w.setLength(22);
        // centre first, so nothing ever ends up on the wrong side of a wall
        const L = o.v.length() * h; if (L > 1e-5) { const c = W.ray(o.p, _d0.copy(o.v).normalize(), L + .03); if (c) { const go = Math.max(0, c.t - .03); o.p.addScaledVector(_d0, go); hit = Math.max(hit, -o.v.dot(c.n)); hs = c.s; const e = o.v.dot(c.n); if (e < 0) o.v.addScaledVector(c.n, -e * (1 + o.e)); } else o.p.addScaledVector(o.v, h); }
        const wl = o.w.length(); if (wl > 1e-4) o.q.premultiply(_q2.setFromAxisAngle(_t.copy(o.w).multiplyScalar(1 / wl), wl * h)).normalize();
        if (o.ball) { const c = W.closest(o.p, o.r + .004); if (c) { const dep = o.r - _r.copy(c.p).sub(o.p).length(); touching = true; _nn.copy(c.n); const s = c.s, r = _rr.copy(_nn).multiplyScalar(-o.r); const vi = this.hitWorld(o, r, _nn, dep, s, h); if (vi > hit) { hit = vi; hs = s; } if (_nn.y > .7) o.w.multiplyScalar(Math.exp(-h * .8)); } }
        else for (let i = 0; i < 8; i++) { const r = _rr.set(i & 1 ? o.h.x : -o.h.x, i & 2 ? o.h.y : -o.h.y, i & 4 ? o.h.z : -o.h.z).applyQuaternion(o.q), l = r.length(); const c = W.ray(o.p, _d0.copy(r).multiplyScalar(1 / l), l); if (!c) continue; touching = true; _nn.copy(c.n); const s = c.s, dep = -(l - c.t) * _d0.dot(_nn); const vi = this.hitWorld(o, r, _nn, dep, s, h); if (vi > hit) { hit = vi; hs = s; } } }
      if (hit > .9 && o.quiet <= 0) { this.ev.push({ type: 'hit', name: o.name, p: o.p.clone(), v: hit, s: hs }); o.quiet = .09; }
      if (!o.held) { if (touching && o.v.lengthSq() < .012 && o.w.lengthSq() < .10) { o.rest += dt; if (o.rest > .4) { o.asleep = true; o.v.set(0, 0, 0); o.w.set(0, 0, 0); } } else o.rest = 0; if (o.p.y < W.kill) { o.asleep = true; o.mesh.visible = false; } }
    } }
  light(level, G) { for (const o of this.list) if (!o.asleep || !o.lit) { level.ambient(o.p, o.mesh.userData.amb, G); o.lit = 1; } for (const o of this.still) if (!o.lit) { level.ambient(o.at || o.p, o.mesh.userData.amb, G); o.lit = 1; } }
}
export const propSound = n => SND[n] || ['hard', 1];
const UP = V(0, 1, 0), _t = V(), _r = V(), _rr = V(), _n = V(), _nn = V(), _tn = V(), _c = V(), _l = V(), _j = V(), _vp = V(), _d0 = V(), _qi = Q(), _q2 = Q();
