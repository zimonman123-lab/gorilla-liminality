// The thing that lives here: what it looks like from outside, how it hunts, and what happens when it gets you.
import * as THREE from 'three';
import { Beast } from './gfx/beasts.js';
import { newPose, handFrame, EYE } from './player/flat.js';
import { Bot, SKILL } from './bots.js';
import { surfOf } from './phys/world.js';
import { PERCH } from './moves.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), UP = V(0, 1, 0), DOWN = V(0, -1, 0), { clamp, lerp, smoothstep } = THREE.MathUtils, rnd = (a, b) => a + Math.random() * (b - a), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), solid = s => !s.climb, see = s => !s.climb && s.snd !== 'glass';
export const KINDS = ['flicker', 'floaty', 'bellhop', 'pitboss', 'keeper'], CALLED = { flicker: 'Flicker', floaty: 'Floaty', bellhop: 'The Bellhop', pitboss: 'The Pit Boss', keeper: 'The Keeper' };
// the ones that bring a light of their own: its colour, how strong it is, how far above the head of a gorilla it hangs when they stand all the way up
const LIGHT = { flicker: { c: [.92, 1, .84], k: .50, y: .62 }, keeper: { c: [1, .76, .38], k: .16, y: .60 } };

// ---------------------------------------------------------------- one of them, drawn where a gorilla would be
export class Thing {
  constructor(g, kind) {
    this.g = g; this.kind = kind; const F = this.fig = new Beast(kind); F.group.visible = false; g.scene.add(F.group); this.P = newPose(); this.far = 99; this.y = 0; this.seen = false; this.lost = true; this.hidT = 0; this.acc = 0; this.jaw = 0; this.tilt = 0; this.n = 0; this.w = 1; this.ft = 1; this.dim = false; this.lift = null; this.light = LIGHT[kind] || null;
    this.ground = (p, d) => { const c = g.world.ray(p, DOWN, d); return c ? c.p.y : null; }; this.roof = (p, d) => { const c = g.world.ray(p, UP, d, solid); return c ? c.p.y : null; }; }
  // a tube that has not been changed in years. it stumbles once or twice in a second at the very most: faster than that can bring on a seizure
  lamp(dt) { const g = this.g; if ((this.ft -= dt) <= 0) { this.dim = !this.dim; this.ft = this.dim ? rnd(.06, .17) : Math.random() < .3 ? .45 : rnd(1, 3.4); } const w = this.kind !== 'flicker' ? 1 : g.set.flick ? this.dim ? .24 : 1 : .93 + .07 * Math.sin(g.time * 2); this.w = damp(this.w, w, 45, dt); this.fig.lit.value = this.fig.k.bright * this.w; }
  hide() { this.fig.group.visible = this.seen = false; this.lost = true; }
  // called with the pose of a gorilla in its place already in P. draws it in whichever copy of the building is nearest
  step(dt, cam) {
    const g = this.g, P = this.P, F = this.fig, y = this.y = g.rel(P.hp.y, cam.y) - P.hp.y, d = this.far = Math.hypot(P.hp.x - cam.x, P.hp.y + y - cam.y, P.hp.z - cam.z); this.acc += dt; this.lamp(dt); _a.set(P.hp.x - cam.x, P.hp.y + y + .1 - cam.y, P.hp.z - cam.z); const c = _a.dot(g.dir) / Math.max(.01, _a.length());
    let vis = (d < 2.4 || c > (g.xr ? .32 : .28) - 1.3 / d) && d < (g.period ? 60 : 48); if (vis && d > 2.6) { let clear = false; for (const [q, h] of [[P.hp, F.rise], [P.hp, 0], [P.lp, 0], [P.rp, 0], [P.hp, -.72]]) { _b.copy(q); _b.y += y + h; _a.copy(cam).sub(_b); const L = _a.length(); if (!g.world.ray(_b, _a.multiplyScalar(1 / L), L - .1, see)) { clear = true; break; } } this.hidT = clear ? 0 : this.hidT + dt; if (this.hidT > .22) vis = false; } else this.hidT = 0;
    this.seen = vis; F.group.visible = vis; if (!vis && !g.boards?.look.wants(P.hp)) { this.lost = true; return; } const ev = d > 16 ? 3 : d > 8 && (g.low || g.xr) ? 2 : 1; if (++this.n % ev && !this.lost && y === this.yy) return; if (y !== this.yy) this.lost = true; this.yy = y; if (this.lost) { F.init = false; this.lost = false; } const T = clamp(this.acc, .001, .1); this.acc = 0; this.draw(T, y); }
  draw(dt, y = 0) { const g = this.g, P = this.P, F = this.fig, w = g.world.waterAt(P.hp); F.jaw = this.jaw; F.tilt = this.tilt; F.wet = w && P.hp.y - .30 < w.y ? 1 : 0; F.jig.value = .0012 + .0035 * Math.min(1, F.pv.length() / 6); _a.copy(P.hp); _a.y += .1; g.level.ambient(_a, F.amb, g.G); if (y) { P.hp.y += y; P.lp.y += y; P.rp.y += y; } F.pose(P, dt, this.ground, this.roof, this.lift); if (y) { P.hp.y -= y; P.lp.y -= y; P.rp.y -= y; } }
  // closest a point gets to it: the raised head, the chest and the hips
  dist(p) { const h = this.P.hp, dy = this.g.rel(h.y, p.y) - h.y, x = h.x - p.x, z = h.z - p.z; let b = 9; for (const o of [this.fig.rise, .05, -.4]) b = Math.min(b, Math.hypot(x, h.y + dy + o - p.y, z)); return b; }
  // the sound of its hands is its own. everything else a body does sounds like a body
  noise(e, p, vol = 1) { const g = this.g; if (e.type !== 'step' && e.type !== 'slap') { g.bodySound(e, p, vol, true); return; } const y = g.rel(p.y, g.eye.y), d = Math.hypot(p.x - g.eye.x, y - g.eye.y, p.z - g.eye.z); if (d > 26) return; const w = g.world.waterAt(p); if (w && p.y < w.y - .05) { g.bodySound(e, p, vol, true); return; } _s.set(p.x, y, p.z); g.snd.play(this.kind + '_step', { p: _s, v: clamp(.22 + (e.v || 1) * .12, .2, .9) * vol, ref: 1.9, many: true, cheap: g.low }); if (surfOf(e.s || 0).snd !== 'carpet') g.bodySound({ ...e, v: (e.v || 1) * .6 }, p, vol * .5, true); }
  gone() { this.arms?.removeFromParent(); this.fig.dispose(); }
}
// how much longer the steps of a person are who is one of them
export const STRIDE = { flicker: 1.34, floaty: 1.28, bellhop: 1.34, pitboss: 1.18, keeper: 1.32 };

// ---------------------------------------------------------------- the hunt
// how good it is: speed on your heels, how long it stares first, how far it sees, how long it keeps at it, how long without a sight of you, how long it sulks, how hard it lunges
const TUNE = [{ go: .76, stare: 1.1, eyes: 11, keep: 10, blind: 2.4, sulk: 18, lunge: 1.15 }, { go: .91, stare: .85, eyes: 14, keep: 15, blind: 3.4, sulk: 13, lunge: 1.27 }, { go: 1.0, stare: .6, eyes: 18, keep: 21, blind: 5, sulk: 8, lunge: 1.36 }];
export const STATES = ['away', 'roam', 'see', 'chase', 'grab', 'rest'];
export class Hunter extends Bot {
  constructor(g, kind) {
    super(g, 'beast'); this.kind = kind; this.it = true; this.thing = new Thing(g, kind); this.P = this.thing.P; this.no = new Uint8Array(g.nav.n); this.st = 0; this.burst = this.bcool = this.hit = this.blind = this.lone = this.tries = 0; this.last = null; this.got = null; this.far = null; this.warned = this.came = this.mine = -99; this.again = 0; this.heard = 0; this.known = false; this.k = 0;
    // it does not come into the first room. somebody has to be able to read the signs
    const H = g.M.home; if (H) for (let i = 0; i < g.nav.n; i++) { g.nav.put(i, EYE, _a); if (H(_a)) this.no[i] = 1; } this.away(rnd(16, 24)); }
  get T() { return TUNE[Math.max(0, SKILL.indexOf(this.g.skill))]; }
  get out() { return this.state !== 'away'; }
  // is it after this one
  after(id) { return (this.state === 'see' || this.state === 'chase') && this.prey?.id === id; }
  get calm() { return this.state !== 'see' && this.state !== 'chase'; }
  set(s) { this.state = s; this.st = 0; this.think = 0; }
  away(t) { this.set('away'); this.t = t; this.prey = this.got = null; this.mood = 'idle'; this.thing.hide(); this.lone = 0; }
  halt() { if (this.D.live && this.D.k) return; this.path.length = 0; this.i = 0; this.D.live = false; }
  // may it be here at all: not on the title, not while somebody is the monster, and not before you have left the first room
  get may() { const g = this.g; return !!g.set.beasts && g.tag.rule !== 3 && g.state !== 'title' && (!g.M.home || g.left || g.people.some(o => o.human && !o.me && !g.M.home(o.p))); }
  gap(o) { return Math.hypot(o.p.x - this.p.x, this.g.rel(o.p.y, this.p.y) - this.p.y, o.p.z - this.p.z); }
  // nobody is hunted who has just come in, or is out of it, or stands in the first room
  fair(o) { return !o.gone && !o.out && !o.safe && !o.r?.calm && !(o.me && this.g.state !== 'play') && !this.g.M.home?.(o.p); }
  eyes(o) { return this.g.clear(this.p, o.p) || this.g.clear(_h.copy(this.p).setY(this.p.y + this.thing.fig.rise), o.p); }
  // comes in somewhere nobody is looking, a little way off
  appear() {
    const g = this.g, N = g.nav, E = g.people.filter(o => o.human), lim = Math.max(6, 11 - this.tries); let best = -1, bs = -1e9; for (let k = 0; k < 50; k++) { const i = g.spots[Math.floor(Math.random() * g.spots.length)]; if (i === undefined || this.no[i]) continue; N.put(i, g.eye.y, _h); _h.y += .03; let d = 99; for (const o of E) d = Math.min(d, Math.hypot(o.p.x - _h.x, (g.rel(o.p.y, _h.y) - _h.y) * 1.3, o.p.z - _h.z)); if (d < lim || g.sees(_h) || E.some(o => !o.me && d < 26 && g.clear(o.p, _h))) continue; const s = -Math.abs(d - 16) + Math.random() * 5; if (s > bs) { bs = s; best = i; } }
    if (best < 0) { this.t = 1.5; this.tries++; return; } this.tries = 0; N.put(best, g.eye.y, _h); _h.y += .03; this.place(_h, rnd(0, 6.28)); this.node = best; this.pose(this.P); this.thing.lost = true; this.set('roam'); this.came = g.time; this.wait = .5; this.first(); }
  // the first time in a visit it is announced, so that nobody wonders what that was
  first() { const g = this.g; if (this.known) return; this.known = true; g.snd.play('groan', { p: g.at(this.p, g.eye.y).clone(), v: .9, ref: 7, wet: 1.4 }); if (g.state === 'play') { g.say(`${CALLED[this.kind]} is awake`, 'Run if it sees you', 3.2); g.talk.beast('awake'); } }
  // ---------------------------------------------------------------- deciding
  mind(dt, people) {
    if ((this.think -= dt) > 0) return; const g = this.g, T = this.T, now = g.time, S = this.state, t = .24; this.think = rnd(.2, .28);
    if (S === 'chase') {
      const o = this.prey; if (!o || !this.fair(o)) { this.lose(); return; } const w = g.hive.way(o, now), far = this.node >= 0 ? w.d[this.node] : 1e9; this.blind = this.eyes(o) ? 0 : this.blind + t; if (this.st > T.keep || this.blind > T.blind || far > 15 && this.st > 2) { this.lose(); return; }
      const q = this.look(people, 4.5); if (q && q !== o && this.gap(q) < this.gap(o) * .5) { this.prey = q; this.blind = 0; g.hive.way(q, now); } this.mood = 'chase'; return; }
    if (S === 'see' || S === 'grab') return; this.mood = 'idle'; if (S === 'roam') { const o = now - this.came > 2.6 && this.look(people, T.eyes); if (o) { this.notices(o); return; } this.listen(people, now); } else if (this.st < 2.3) { this.halt(); return; }
    if (this.i < this.path.length || (this.wait -= t) > 0) return; this.wander(); this.wait = rnd(.2, 1.8); }
  // who it notices: in front of it and in plain sight, or close enough to smell
  look(people, R) { const p = this.p, fx = -Math.sin(this.B.yaw), fz = -Math.cos(this.B.yaw); let b = null, bs = 1e9; for (const o of people) { if (!this.fair(o)) continue; const d = this.gap(o); if (d > R) continue; const dx = o.p.x - p.x, dz = o.p.z - p.z; if (d > 3.4 && (dx * fx + dz * fz) / Math.max(.1, Math.hypot(dx, dz)) < .3 || !this.eyes(o)) continue; const s = d * (o.human ? .78 : 1.1) * (o.id === this.last ? 1.5 : 1); if (s < bs) { bs = s; b = o; } } return b; }
  // somebody running nearby is worth a look
  listen(people, now) { if (now < this.heard) return; for (const o of people) { if (!o.human || !this.fair(o) || o.node === undefined || Math.hypot(o.v.x, o.v.z) < 3.4 || this.gap(o) > 10) continue; this.heard = now + 5; const s = this.start(); if (s < 0) return; this.g.nav.field([s], this.dist, { prev: this.prev, max: 24, ok: v => !this.no[v] }); if (this.dist[o.node] < 1e8) this.route(o.node); return; } }
  notices(o) { const g = this.g; this.prey = o; this.blind = 0; this.set('see'); this.sd = Math.random() < .5 ? -1 : 1; this.halt(); this.heed = { o, t: g.time + 2 }; this.cry('see'); if (o.me) this.warn(); g.talk.beast('sees', o); }
  // you ought to know when it is you
  warn() { const g = this.g; if (g.time < this.warned) return; this.warned = g.time + 22; g.say('It sees you', 'Run', 1.9, true); for (const i of [0, 1]) g.xrh.buzz(i, .6, 140); }
  cry(k, v = 1) { const g = this.g; g.snd.play(`${this.kind}_${k}`, { p: g.at(this.p, g.eye.y).clone(), v, ref: 3.4, wet: .8, same: true }); }
  lose() { const o = this.prey; this.prey = null; this.mood = 'idle'; this.t = this.T.sulk; this.set('rest'); this.halt(); this.wait = 0; this.cry('lost', .8); this.g.talk.beast('lost', o); }
  // round and about, by way of wherever somebody is. after a failure, somewhere else
  wander() {
    const g = this.g, N = g.nav, s = this.start(); if (s < 0) return; N.field([s], this.dist, { prev: this.prev, max: 24, seed: this.seed + Math.floor(Math.random() * 40), ok: v => !this.no[v] }); const E = g.people.filter(o => o.human && !o.out), C = []; for (let i = 0; i < N.n; i++) if (this.dist[i] > 2.4 && this.dist[i] < 24 && !this.no[i]) C.push(i); let best = -1, bs = -1e9;
    for (let k = 0; k < 26 && C.length; k++) { const i = C[Math.floor(Math.random() * C.length)]; N.put(i, this.p.y, _h); let d = 40; for (const o of E) d = Math.min(d, Math.hypot(o.p.x - _h.x, (g.rel(o.p.y, _h.y) - _h.y) * 1.4, o.p.z - _h.z)); const v = (this.state === 'rest' ? Math.min(d, 22) * .6 : -Math.abs(d - 6)) + Math.random() * 6 - (N.on[i] === PERCH ? 5 : 0) - this.dist[i] * .15; if (v > bs) { bs = v; best = i; } } if (best >= 0) this.route(best); }
  // ---------------------------------------------------------------- moving
  speed() { const g = this.g, T = this.T, o = this.prey; let k = this.state !== 'chase' ? this.state === 'rest' ? .85 : .95 : T.go * (o?.human ? g.ease : 1) * (this.burst > 0 ? T.lunge : 1) * (o?.me && g.xr ? clamp(g.pace / 6.5 * 1.05, .55, 1) : 1); if (this.B.sub > .4) k *= this.kind === 'floaty' ? 1.3 : .85; return this.D.live && this.D.k > 0 && this.D.k < 7 ? Math.max(k, .92) : k; }
  rest(dt) { this.hop = 9; super.rest(dt); }
  step(dt, people) {
    const S = this.state; this.st += dt; this.burst = Math.max(0, this.burst - dt); this.bcool = Math.max(0, this.bcool - dt); this.B.frozen = S === 'grab'; if (S === 'see' && this.st > this.T.stare) { this.set('chase'); this.mood = 'chase'; if (this.prey) this.g.hive.way(this.prey, this.g.time); } else if (S === 'grab') { if (this.st > .55) this.done(); } else if (S === 'rest' && this.st > this.t) this.set('roam');
    super.step(dt, people); if (this.state === 'chase') this.snatch(dt, people); }
  // its arms are long. the one it is after, or anybody who gets in the way
  snatch(dt, people) {
    const o = this.prey, p = this.p; if (o && this.bcool <= 0 && this.st > .5 && this.gap(o) < 3.5 && this.eyes(o)) { this.burst = .55; this.bcool = 3.2; this.g.snd.play('huff', { p: this.g.at(p, this.g.eye.y).clone(), v: .8, rate: .62, ref: 2.4 }); } let near = false;
    for (const q of people) { if (!this.fair(q) || q.frozen) continue; const dy = this.g.rel(q.p.y, p.y) - p.y, d = Math.hypot(q.p.x - p.x, q.p.z - p.z); if (d > (q === o ? 1.15 : .8) || dy < -1 || dy > 1.5 || !this.g.clear(p, q.p)) continue; near = true; if ((this.hit += dt) > .1) { this.take(q); return; } break; } if (!near) this.hit = Math.max(0, this.hit - dt); }
  take(o) {
    const g = this.g; this.hit = 0; this.prey = null; this.got = o; this.last = o.id; this.mood = 'idle'; this.set('grab'); this.halt(); this.D.live = false; this.B.v.multiplyScalar(.15); if (!o.me) this.grab(g.at(o.p, this.p.y)); if (o.me) { g.scare(this.kind); return; } this.cry('get', .9);
    if (o.human) { o.safeT = g.time + 7; g.net.taken(o, this.kind); } else { o.fz = Math.max(o.fz || 0, .8); g.talk.beast('got', o); } }
  // whoever it had is somewhere else now
  done() { const g = this.g, o = this.got; this.got = null; this.t = this.T.sulk; this.set('rest'); this.wait = 0; if (!o || o.gone) return; if (o.me) { this.again = g.time - this.mine < 80 ? Math.min(4, this.again + 1) : 0; this.mine = g.time; if (!g.net.live) this.away(rnd(16, 24) + this.again * 13); return; } if (o.human) return; g.snd.play('taken', { p: g.at(o.p, g.eye.y).clone(), v: .8, ref: 2.4 }); for (let k = 0; k < 6; k++) { g.seat(o, .05, .9); if (this.gap(o) > 9) break; } o.fz = .5; o.safeT = g.time + 4; o.bot.mood = 'idle'; g.talk.beast('back', o); }
  // ---------------------------------------------------------------- once a frame
  live(dt) {
    const g = this.g, T = this.thing; if (!g.isHost) { if (this.far) this.follow(dt); return; } if (this.state === 'away') { if (this.may && !g.waiting && (this.t -= dt) <= 0) this.appear(); this.k = 0; return; } if (!this.may) { this.away(6); return; }
    const n = Math.max(1, Math.ceil(dt / .026)), P = g.people; for (let k = 0; k < n && this.out; k++) { this.step(dt / n, P); for (const e of this.B.ev) T.noise(e, e.p || _c.copy(this.p).setY(this.p.y - .8)); } if (!this.out) return; this.fallT = g.period && this.B.v.y < -20 ? (this.fallT || 0) + dt : 0;
    if (this.p.y < g.world.kill || (this.lostIt || this.fallT > 4) && !g.sees(this.p)) { this.lostIt = false; this.fallT = 0; this.away(rnd(3, 6)); return; }
    // nobody anywhere near: go round the back and start again closer
    let d = 99; for (const o of P) if (o.human) d = Math.min(d, this.gap(o)); this.lone = d > 27 && this.calm ? this.lone + dt : 0; if (this.lone > 12 && !g.sees(this.p)) { this.away(rnd(2, 5)); return; } this.pose(this.P); this.face(dt); }
  // what its face is doing
  face(dt) { const T = this.thing, S = this.state, s = this.st, t = this.g.time; let j = .07 + .06 * Math.sin(t * 1.3), a = 0; if (S === 'see') { j = .15 + .8 * smoothstep(s, .2, .55); a = .42 * (this.sd || 1) * smoothstep(s, .05, .25); } else if (S === 'chase') j = .40 + .20 * Math.sin(t * 8) + (this.burst > 0 ? .4 : 0); else if (S === 'grab') j = s < .3 ? 1 : .1; else if (S === 'rest' && s < 2.4) a = .34 * Math.sin(s * 2.7); T.jaw = damp(T.jaw, clamp(j, 0, 1), 15, dt); T.tilt = damp(T.tilt, a, 9, dt); this.k = damp(this.k, S === 'chase' ? 1 : S === 'see' ? .85 : S === 'rest' ? .4 : .55, 4, dt); }
  // ---------------------------------------------------------------- when somebody else's page is moving it
  follow(dt) {
    const g = this.g, h = g.net.host, c = h?.clock, T = this.thing, F = this.far; if (!c || c.off === null || !this.out || !g.set.beasts || !F.at(c.when(performance.now()), this.P)) { this.k = 0; T.hide(); return; } this.st += dt; const P = this.P, v = _c.copy(P.hp).sub(this.p); if (v.length() > 3) T.lost = true; this.B.v.lerp(v.multiplyScalar(1 / Math.max(dt, .004)), 1 - Math.exp(-dt * 12)); if (this.B.v.length() > 25) this.B.v.set(0, 0, 0); this.p.copy(P.hp); this.face(dt);
    this.fs ||= [0, 1].map(() => ({ p: V(), top: 0, on: true })); this.fs.forEach((f, i) => { const p = i ? P.rp : P.lp, s = f.p.distanceTo(p) / Math.max(dt, .004); f.p.copy(p); if (s > 30) { f.top = 0; return; } f.top = Math.max(f.top * Math.exp(-dt * 5), s); if (f.on) { if (s > 1.3) f.on = false; } else if (s < .6 && f.top > 1.2) { const q = g.world.closest(p, .2); if (q) { f.on = true; T.noise({ type: 'step', v: clamp(f.top * .4, .3, 3.2), s: q.s }, p); f.top = 0; } } }); }
  // the one who runs it says what it is up to
  told(s, prey) { const was = this.state, g = this.g; this.prey = prey; if (s === was) return; this.set(s); if (s === 'away') { this.thing.hide(); return; } if (was === 'away') { this.thing.lost = true; this.first(); } if (s === 'see') { this.sd = Math.random() < .5 ? -1 : 1; this.cry('see'); if (prey === g.me) this.warn(); } else if (s === 'grab' && prey !== g.me) this.cry('get', .9); else if (s === 'rest' && was === 'chase') this.cry('lost', .8); }
  gone() { this.thing.gone(); }
}

// ---------------------------------------------------------------- it has got you
// a second in the dark with it, and then you are back where you came in. only the lights and the thing itself move: the view stays yours
export class Scare {
  constructor(g, kind, out = false) {
    this.g = g; this.kind = kind; this.t = 0; this.dark = 0; this.void = false; this.hid = []; this.left = out; this.soft = g.set.beasts === 2; g.release(0); g.release(1); g.me.safeT = Infinity; g.me.fz = 0; const L = g.beast; this.T = L?.kind === kind && !L.self ? L.thing : new Thing(g, kind); this.own = this.T !== L?.thing; this.was = this.T.fig.mat.uniforms.uAll; const d = g.dir; let yaw = Math.abs(d.y) > .93 ? g.yaw : Math.atan2(-d.x, -d.z), p = Math.asin(clamp(d.y, -1, 1)); p = clamp(p, -.55, .40); this.yaw = yaw; this.pitch = p; this.d = V(-Math.sin(yaw) * Math.cos(p), Math.sin(p), -Math.cos(yaw) * Math.cos(p)); this.e = V().copy(g.eye); this.P = newPose();
    g.ui.quiet(); if (g.xr) { g.vrui.title(null); g.vrT = 0; }
    if (this.soft) g.snd.play('taken', { v: .8 }); else { g.snd.play(kind + '_get', { v: 1, wet: .3, same: true }); for (const i of [0, 1]) g.xrh.buzz(i, 1, 420); } g.snd.play('swish', { v: .5, rate: .6 }); }
  // everything else goes away, so that no wall can stand between you
  veil() { if (!this.void || !this.T) return; const g = this.g, F = this.T.fig.group; for (const m of g.scene.children) if (m.visible && m !== g.rig && m !== F) { this.hid.push(m); m.visible = false; } }
  step(dt) {
    const g = this.g, F = this.T?.fig, P = this.P, x = g.xr; this.t += dt; const t = this.t, end = this.soft ? .32 : 1.12; this.dark = clamp(t / .10, 0, 1); if (!x) { const B = g.flat; B.pitch += (this.pitch - B.pitch) * (1 - Math.exp(-dt * 14)); }
    if (t < end) {
      if (this.soft) { g.fade.v = g.fade.to = 1 - this.dark; return false; } if (t < .11) return false; if (!this.void) { F.mat.uniforms.uAll = { value: 1 }; this.near = F.mat.uniforms.uNear.value; F.mat.uniforms.uNear.value = .02; F.init = false; this.o = x ? g.rig.worldToLocal(g.eye.clone()) : null; } this.void = true; F.group.visible = true;
      // you may still be falling, or running on: it comes along, or you would go straight past it. your own head is free to move, in a headset
      _s.copy(this.e); if (x) this.e.copy(this.o).applyMatrix4(g.rig.matrixWorld); else this.e.copy(g.cam.position); F.ph.add(this.e).sub(_s);
      const k = clamp((t - .11) / .20, 0, 1), q = 1 - (1 - k) ** 3, d = lerp(x ? 2.1 : 1.7, x ? NEAR[this.kind] : CLOSE[this.kind], q), D = this.d, s = x ? .003 : .008; _r.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); P.hp.copy(this.e).addScaledVector(D, d); P.hp.x += Math.sin(t * 71) * s; P.hp.y += Math.sin(t * 83 + 1) * s; P.hq.setFromEuler(_e.set(-this.pitch, this.yaw + Math.PI, .16 * Math.sin(t * 5), 'YXZ'));
      // its left hand is on your right
      for (const [sd, w, wq] of [[-1, P.lp, P.lq], [1, P.rp, P.rq]]) { w.copy(this.e).addScaledVector(D, lerp(d - .2, x ? .66 : .52, q)).addScaledVector(_r, -sd * lerp(.62, x ? .50 : .46, q)); w.y += lerp(-.45, -.04, q); handFrame(sd, _a.copy(D).multiplyScalar(-.75).addScaledVector(UP, .45).addScaledVector(_r, sd * .25), _b.copy(_r).multiplyScalar(-sd * .8).addScaledVector(UP, .5), wq); } P.lc = P.rc = .3;
      // lit from below, the way you hold a torch to tell a story, and hardly at all from anywhere else
      // a screen opens its eye in the dark. a headset does not, so there is more light there
      const E = (x ? 2.1 : 1) * 1.15 / Math.max(.05, g.exp * g.set.bright) * (this.kind === 'flicker' ? .7 : 1); for (let i = 0; i < 6; i++) { const m = Math.max(0, (i & 1 ? -1 : 1) * -D.getComponent(i >> 1)); if (i === 3) F.amb[i].set(1.25, .80, .52).multiplyScalar(E); else F.amb[i].set(.26, .29, .34).multiplyScalar(E * m).addScalar(E * .012); } F.jaw = (GAPE[this.kind] || 1) * smoothstep(t, .14, .36) * (1 - .85 * smoothstep(t, 1.02, 1.10)); F.tilt = 0; F.wet = 0; F.lit.value = F.k.bright * .8; const gy = P.hp.y - 1.75; F.pose(P, clamp(dt, .001, .05), () => gy, null, 0); return false; }
    // dark, and then the door you came in by
    if (!this.shut) { this.shut = true; g.fade.v = g.fade.to = 0; this.back(); if (!this.soft) g.snd.play('taken', { v: .6 }); return false; } if (t < end + .28) { this.dark = 0; return false; } this.end(); return true; }
  back() { for (const m of this.hid) m.visible = true; this.hid.length = 0; this.void = false; const u = this.T.fig.mat.uniforms; u.uAll = this.was; if (this.near) u.uNear.value = this.near; this.T.fig.init = false; if (this.own) this.T.gone(); else { this.T.lost = true; this.T.hide(); } this.T = null; }
  end() { const g = this.g; if (this.T) this.back(); g.fright = null; g.freed(this.kind, this.left); }
  // stopped half way: straight to the end of it
  finish() { this.g.fade.v = this.g.fade.to = 0; this.end(); }
  // the game is going somewhere else in the middle of it
  drop() { if (this.T) this.back(); this.g.fright = null; this.g.me.safeT = this.g.time + 5; }
}
// how near each of them comes on a screen, and in a headset, where they are really that near
// and how wide it opens. the lid of a bell takes the eyes up with it
const GAPE = { bellhop: .68 };
const NEAR = { flicker: .92, floaty: .86, bellhop: .76, pitboss: .88, keeper: .78 };
const CLOSE = { flicker: .50, floaty: .41, bellhop: .37, pitboss: .42, keeper: .37 };
const _a = V(), _b = V(), _c = V(), _h = V(), _r = V(), _s = V(), _e = new THREE.Euler();
