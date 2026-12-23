// One way of getting from one place to the next. The route builder tries these moves offline;
// in the game the other gorillas repeat them with the same code, so what worked there works here.
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { clamp } = THREE.MathUtils; const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const GROUND = 0, SWIM = 1, PERCH = 2;      // standing, floating, hanging on something
// how: 0 go, 1 running leap, 2 running hop, 3 standing leap, 4 standing hop, 5 leap out and back in, 6 drop out and back in, 7 climb along
export class Drive {
  constructor(B) { this.B = B; this.I = { x: 0, z: 0, run: false, jump: false, jumpHit: false }; this.b = { p: V(), on: 0, yaw: 0 }; this.a = V(); this.k = 0; this.t = 0; this.turn = 9; this.live = false; }
  // a: where it starts, b: {p, on, yaw}
  set(a, on, b, bon, byaw, k) { this.a.copy(a); this.aon = on; this.b.p.copy(b); this.b.on = bon; this.b.yaw = byaw; this.k = k; this.t = 0; this.pre = 0; this.went = false; this.live = true; this.low = Math.min(a.y, b.y) - 3.4; this.dist = a.distanceTo(b); this.max = k === 7 ? 1 + this.dist * .75 : k === 0 ? 1.2 + this.dist * .4 : 3.8; }
  yawTo(x, z, dt) { const dx = x - this.B.p.x, dz = z - this.B.p.z; if (Math.hypot(dx, dz) < .12) return 0; const a = wrap(Math.atan2(-dx, -dz) - this.B.yaw); this.B.yaw += clamp(a, -dt * this.turn, dt * this.turn); return Math.abs(a); }
  // fills I for this frame. returns 1 when it got there, -1 when it did not, 0 while it is on its way
  step(dt) {
    const B = this.B, I = this.I, b = this.b, p = B.p, T = b.p; I.x = I.z = 0; I.run = I.jump = I.jumpHit = false; const dh = Math.hypot(T.x - p.x, T.z - p.z), dy = T.y - p.y; this.t += dt; const hang = B.mode === 'climb';
    if (b.on === PERCH) { if (hang && dh < .7 && Math.abs(dy) < .5) return 1; } else if (dh < .7 && Math.abs(dy) < .62 && B.mode !== 'mantle' && (b.on === SWIM ? B.mode === 'swim' : B.grounded) && (this.t > .2 || this.k === 0)) return 1;
    if (this.t > this.max || p.y < this.low) return -1; const x = b.on === PERCH ? T.x - Math.sin(b.yaw) * .4 : T.x, z = b.on === PERCH ? T.z - Math.cos(b.yaw) * .4 : T.z, k = this.k;
    // hanging: pull yourself along towards it, unless this move is a leap that has not happened yet
    if (hang && (this.went || k === 7)) { const n = B.cn, rx = n.z, rz = -n.x; B.yaw += clamp(wrap(Math.atan2(n.x, n.z) - B.yaw), -dt * 7, dt * 7); I.run = true; const lat = (T.x - p.x) * rx + (T.z - p.z) * rz; I.z = b.on === PERCH ? (Math.abs(dy) > .18 ? Math.sign(dy) : 0) : 1; I.x = Math.abs(lat) > .22 ? Math.sign(lat) : 0; return 0; }
    if (B.mode === 'swim' && b.on === SWIM) { B.pitch += (clamp(Math.atan2(dy, dh + .3), -1.2, 1.2) - B.pitch) * (1 - Math.exp(-dt * 8)); }
    if (k === 7) return this.t > .4 ? -1 : 0;
    if (k === 0) { const a = this.yawTo(x, z, dt); I.z = a < 1.2 && dh > .2 ? 1 : 0; I.run = true; return 0; }
    if (k >= 5) {                       // out over the drop, then back in one floor up or down
      if (!this.went) { if (Math.abs(this.a.x) > Math.abs(this.a.z)) this.o = [-Math.sign(this.a.x), 0]; else this.o = [0, -Math.sign(this.a.z)]; } const [ox, oz] = this.o; const out = this.went ? this.t - this.t0 : 0; const n = Math.abs(ox) > 0 ? (p.x - this.a.x) * ox : (p.z - this.a.z) * oz; if (!this.went) { const a = this.yawTo(p.x + ox * 9, p.z + oz * 9, dt); I.z = 0; if (a < .3 || this.t > .5) { this.went = true; this.t0 = this.t; I.z = 1; I.jumpHit = I.jump = k === 5; } return 0; }
      if (k === 5) { I.jump = out < 1.1; if (out < .10) { I.z = 1; return 0; } } else if (n < .75 && out < .8) { I.z = 1; return 0; } if (this.turn < 30) { this.yawTo(x, z, dt * 2.2); } I.z = k === 6 && dy < -1.9 ? 0 : 1; return 0; }
    // a leap: get square on to it first, then go
    if (!this.went) { const ax = this.a.x - p.x, az = this.a.z - p.z, d = Math.hypot(ax, az); if (d > .42 && this.aon !== PERCH && this.pre < .7) { this.pre += dt; this.t -= dt; this.yawTo(this.a.x, this.a.z, dt); I.z = d > .9 ? 1 : .5; I.run = d > .9; return 0; } const a = this.yawTo(x, z, dt); B.pitch *= Math.exp(-dt * 9); if (a > .3 && this.t < .6) return 0; this.went = true; this.t0 = this.t; I.jumpHit = I.jump = true; I.z = hang ? 0 : 1; I.run = k < 3; return 0; }
    const s = this.t - this.t0; this.yawTo(x, z, dt); I.run = k < 3; I.jump = k === 1 || k === 3 ? s < 1.2 : s < .10; I.z = dh > .35 || b.on === PERCH ? 1 : 0; if (s > 1 && B.grounded && b.on === PERCH) return -1; if (s > 2.4 && B.grounded) return -1; return 0; }
}
