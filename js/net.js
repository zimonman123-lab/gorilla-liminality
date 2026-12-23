// Playing together. Everybody keeps saying where they are and what they look like. Whoever has been on a map longest also runs the bots and the rules there, and when they go the next one carries on.
import * as THREE from 'three';
import { Monk, FURS } from './monk.js';
import { HATS } from './hats.js';
import { Bot } from './bots.js';
import { MAPS, ORDER } from './maps.js';
import { wires, FULL } from './link.js';
import { ACTS } from './talk/brain.js';
import { STATES, KINDS } from './beast.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), DOWN = V(0, -1, 0), { clamp } = THREE.MathUtils;
const EVERY = 1000 / 15, STALE = 3200, KEEP = 2600, SETTLE = 1600;
// whatever comes down the wire was written by somebody else's page, so nothing is believed until it has been looked at
const int = (v, a, b, d = a) => Number.isFinite(v) ? clamp(Math.trunc(v), a, b) : d, str = (v, n) => typeof v === 'string' ? v.replace(/[\p{C}\u2028\u2029]/gu, ' ').slice(0, n) : '';
export const cleanName = v => str(v, 40).replace(/[^\p{L}\p{N} _.\-!?']/gu, '').trim().slice(0, 14);
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }, alias = id => 'PLAYER ' + (10 + hash(id) % 90);
// any word will do. ones that are not plain letters get a number of their own so that no two words share a room
const slug = w => { const a = w.toLowerCase().replace(/[^a-z0-9]/g, ''); return a === w.toLowerCase() ? a : a + '-' + hash(w.toUpperCase()).toString(36); };

// ---------------------------------------------------------------- one gorilla in 36 bytes: the head, both hands from there, which way all three point, ten fingers
const buf = new Uint8Array(36), dv = new DataView(buf.buffer), ci = (v, a) => Math.max(-a, Math.min(a - 1, Math.round(v) || 0)), S2 = Math.SQRT1_2;
const packQ = q => { const a = [q.x, q.y, q.z, q.w]; let m = 0; for (let i = 1; i < 4; i++) if (Math.abs(a[i]) > Math.abs(a[m])) m = i; const s = a[m] < 0 ? -1 : 1; let r = m, k = 2; for (let i = 0; i < 4; i++) if (i !== m) { r |= (clamp(Math.round((a[i] * s / S2 * .5 + .5) * 1023) || 0, 0, 1023)) << k; k += 10; } return r >>> 0; };
const openQ = (r, q) => { const m = r & 3, a = [0, 0, 0, 0]; let k = 2, w = 1; for (let i = 0; i < 4; i++) if (i !== m) { a[i] = ((r >>> k & 1023) / 1023 * 2 - 1) * S2; w -= a[i] * a[i]; k += 10; } a[m] = Math.sqrt(Math.max(0, w)); q.set(a[0], a[1], a[2], a[3]).normalize(); };
const curl = (c, i) => clamp(Math.round((typeof c === 'number' ? c : c?.[i] ?? 0) * 15) || 0, 0, 15);
export function pack(P) {
  const h = P.hp, y = ci(h.y * 200, 8388608); dv.setInt16(0, ci(h.x * 200, 32768)); dv.setInt16(2, ci(h.z * 200, 32768)); buf[4] = y >> 16; buf[5] = y >> 8; buf[6] = y; let o = 7; for (const p of [P.lp, P.rp]) for (const k of ['x', 'y', 'z']) { dv.setInt16(o, ci((p[k] - h[k]) * 2000, 32768)); o += 2; } for (const q of [P.hq, P.lq, P.rq]) { dv.setUint32(o, packQ(q)); o += 4; }
  for (let i = 0; i < 5; i++) { const a = i * 2, f = j => j < 5 ? curl(P.lc, j) : curl(P.rc, j - 5); buf[o++] = f(a) << 4 | f(a + 1); } return btoa(String.fromCharCode(...buf)); }
const blank = () => ({ t: 0, cut: false, hp: V(), hq: Q(), lp: V(), lq: Q(), rp: V(), rq: Q(), lc: [0, 0, 0, 0, 0], rc: [0, 0, 0, 0, 0] });
export function unpack(s, i, t, out = blank()) {
  if (typeof s !== 'string' || s.length < (i + 1) * 48) return null; let b; try { b = atob(s.slice(i * 48, i * 48 + 48)); } catch { return null; } if (b.length !== 36) return null; for (let k = 0; k < 36; k++) buf[k] = b.charCodeAt(k);
  out.t = t; out.cut = false; const h = out.hp.set(dv.getInt16(0) / 200, ((buf[4] << 24 | buf[5] << 16 | buf[6] << 8) >> 8) / 200, dv.getInt16(2) / 200); let o = 7; for (const p of [out.lp, out.rp]) { p.set(dv.getInt16(o) / 2000, dv.getInt16(o + 2) / 2000, dv.getInt16(o + 4) / 2000); if (p.length() > 2.3) p.setLength(2.3); p.add(h); o += 6; } for (const q of [out.hq, out.lq, out.rq]) { openQ(dv.getUint32(o), q); o += 4; }
  for (let k = 0; k < 10; k++) { const c = (k & 1 ? buf[o + (k >> 1)] & 15 : buf[o + (k >> 1)] >> 4) / 15; if (k < 5) out.lc[k] = c; else out.rc[k - 5] = c; } return out; }

// when somebody else's clock says what, and how uneven their messages arrive
class Clock {
  constructor() { this.off = null; this.jit = 30; this.lag = 110; this.at = 0; }
  see(t, now) { const d = now - t; if (this.off === null || Math.abs(d - this.off) > 2500) { this.off = d; this.jit = 40; } else { this.off += d < this.off ? (d - this.off) * .5 : Math.min(d - this.off, (now - this.at) * .003); const e = d - this.off; this.jit += (e - this.jit) * (e > this.jit ? .4 : .012); } this.at = now; }
  step(dt) { this.lag += (Math.min(420, 78 + this.jit * 1.25) - this.lag) * (1 - Math.exp(-dt * 1.5)); }
  when(now) { return now - this.off - this.lag; }
}
// a body somebody else is moving: the last few places it was, and a smooth way through them
class Body {
  constructor() { this.L = []; }
  add(s, i, t) { const L = this.L, z = L[L.length - 1]; if (z && t <= z.t) { if (z.t - t < 4000) return; L.length = 0; } const o = unpack(s, i, t, L.length > 9 ? L.shift() : undefined); if (!o) return; if (z && L.length) o.cut = t - z.t > 900 || o.hp.distanceTo(z.hp) > Math.max(3, (t - z.t) * .045); L.push(o); }
  at(T, P) {
    const L = this.L; if (!L.length) return false; let i = L.length - 1; while (i > 0 && L[i - 1].t >= T) i--; const b = L[i], a = L[i - 1], put = s => { P.hp.copy(s.hp); P.hq.copy(s.hq); P.lp.copy(s.lp); P.lq.copy(s.lq); P.rp.copy(s.rp); P.rq.copy(s.rq); P.lc = s.lc; P.rc = s.rc; };
    if (!a || b.t <= T) { put(b); if (a && !b.cut && b.t > a.t) { _a.copy(b.hp).sub(a.hp).multiplyScalar(Math.min(130, T - b.t) / (b.t - a.t)); if (_a.length() < 1.2) { P.hp.add(_a); P.lp.add(_a); P.rp.add(_a); } } return true; } if (b.cut) { put(a); return true; }
    const z = !a.cut && L[i - 2], c = L[i + 1] && !L[i + 1].cut && L[i + 1], d = b.t - a.t, k = (T - a.t) / d, k2 = k * k, k3 = k2 * k, h0 = 2 * k3 - 3 * k2 + 1, h1 = k3 - 2 * k2 + k, h2 = -2 * k3 + 3 * k2, h3 = k3 - k2, mean = (p, q) => p * q > 0 ? 2 * p * q / (p + q) : 0;
    for (const n of ['hp', 'lp', 'rp']) for (const x of ['x', 'y', 'z']) { const u = a[n][x], w = b[n][x], s = (w - u) / d, m0 = z ? mean((u - z[n][x]) / (a.t - z.t), s) : s, m1 = c ? mean(s, (c[n][x] - w) / (c.t - b.t)) : s; P[n][x] = h0 * u + h1 * d * m0 + h2 * w + h3 * d * m1; }
    for (const n of ['hq', 'lq', 'rq']) P[n].slerpQuaternions(a[n], b[n], k); const F = P.fc ||= { l: [0, 0, 0, 0, 0], r: [0, 0, 0, 0, 0] }; for (let j = 0; j < 5; j++) { F.l[j] = a.lc[j] + (b.lc[j] - a.lc[j]) * k; F.r[j] = a.rc[j] + (b.rc[j] - a.rc[j]) * k; } P.lc = F.l; P.rc = F.r; return true; }
}

export class Net {
  constructor(g) {
    this.g = g; this.on = false; this.can = false; this.about = 'Looking for a way to connect you\u2026'; this.status = ''; this.code = ''; this.link = null; this.wire = null; this.all = new Map(); this.met = new Set(); this.host = null; this.placed = false; this.o = 0; this.n = 0; this.ev = []; this.en = 0; this.sent = -1e9; this.was = {}; this.pool = []; this.settle = 0; this.last = 0; this.dirty = 0; this.job = 0; this.to = -1; this.down = 0; this.find();
    // a page nobody is looking at stands still, so its gorilla goes home until you are back
    document.addEventListener('visibilitychange', () => { if (!document.hidden || !this.on || g.xr) return; for (const r of [...this.met]) this.part(r); this.placed = false; this.tell(performance.now()); }); }
  // somebody else is on this map right now
  get live() { return this.on && this.met.size > 0; }
  async find() {
    let w = null; try { w = this.wire = await wires(); } catch (e) { console.warn('friends', e); } this.can = !!w;
    this.about = !w ? window.claude?.use ? 'Friends can join you once this page is shared with them and they are signed in to Claude. It cannot connect you right now, so it is you and the bots.' : 'Playing with friends needs this page in a window of its own, on a secure address.' : w.kind === 'claude' ? 'Agree on a word. Everyone who joins with the same word is in the same building. Your friends need this page open too, so share it with them first. They have to be signed in to Claude.' : 'Agree on a word. Everyone who opens this address and joins with the same word is in the same building. Your browsers connect to each other directly, so the others could work out your internet address.';
    this.g.ui?.net(); const c = this.wanted; if (w && c) { this.wanted = null; this.join(c); } }
  // ---------------------------------------------------------------- coming and going
  async join(word) {
    const g = this.g, w = str(word, 40).trim().toUpperCase().replace(/\s+/g, ' ').slice(0, 12); if (!w || !/[\p{L}\p{N}]/u.test(w)) { this.tellUI('Type a word first.'); return false; } if (!this.wire) { this.wanted = w; return false; } if (this.on && w === this.code) return true; if (this.on || this.link) this.leave(); const job = ++this.job; this.code = w; this.tellUI('Joining\u2026');
    let L; try { L = await this.wire.open(slug(w), c => { if (this.link === L || this.job === job) this.lost(c); }); } catch (e) { if (this.job === job) { console.warn('friends', e?.code || e); this.code = ''; this.tellUI(e?.code === 'limit_reached' ? 'There are too many rooms open right now. Try again in a minute.' : e?.code === 'not_permitted' || e?.code === 'not_granted' ? 'This page is not allowed to connect you with anybody.' : 'That did not connect. Try again.'); } return false; }
    if (this.job !== job) { L.leave(); return false; } this.link = L; this.on = true; this.since = performance.now(); this.settle = this.since + SETTLE; this.placed = false; this.o = 0; this.was = {}; this.ev = []; this.sent = -1e9; try { localStorage.setItem('gl.room', JSON.stringify(w)); } catch { } this.voice?.(L); this.tellUI(''); return true; }
  leave() { const L = this.link; this.job++; if (L) { L.leave(); this.link = null; } if (!this.on) { this.code = ''; this.tellUI(''); return; } this.on = false; this.alone(); this.code = ''; this.tellUI(''); }
  // the connection ended without anybody asking
  lost(c) { const was = this.on; this.link = null; this.on = false; this.alone(); this.code = ''; this.tellUI(c === 'full' || c === 'limit_reached' ? 'That room is full. Try another word.' : was ? 'The connection ended. Join again to carry on.' : 'That did not connect. Try again.'); if (was && this.g.state === 'play') this.g.hint('Lost the others. It is you and the bots now.', 5); }
  // everybody else goes, and the building is yours again
  alone() { for (const r of [...this.met]) this.part(r); this.all.clear(); this.lead(); this.own(); this.placed = false; this.g.crew(); }
  tellUI(s) { if (s !== undefined) this.note = s; this.dirty = 0; this.paint(); }
  paint() {
    const now = performance.now(), L = [...this.all.values()].filter(r => now - r.heard < STALE), n = L.length, W = this.code, K = this.link; this.status = this.note || (!this.on ? '' : n ? `${n === 1 ? 'One friend is' : n + ' friends are'} here.` : K?.dark && performance.now() - this.since > 15000 ? 'The network that introduces browsers to each other is not answering.' : K?.trouble ? 'Somebody is there, but your two networks will not let you connect directly.' : `Nobody else is here yet. Tell them the word: ${W}`); const g = this.g; g.ui?.net(); if (g.xr && g.state === 'pause' && g.page === 'friends' && g.vrui.isOpen && !g.vrui.kb) { const k = JSON.stringify([this.list(), this.status, this.on]); if (k !== this.vk) { this.vk = k; g.vrMenu('friends'); } } }
  // for the menus: who is in the room and where
  list() { const now = performance.now(), here = this.spot(); return [...this.all.values()].filter(r => r.name).map(r => ({ name: r.name, at: r.m < 0 ? r.d >= 0 ? `On the way to ${MAPS[ORDER[r.d]].n}` : 'Not playing yet' : now - r.heard > STALE ? 'Away' : MAPS[ORDER[r.m]].n, go: r.m >= 0 && r.m !== here && now - r.heard < STALE ? ORDER[r.m] : null })); }
  // the map most of them are on, or nothing
  where() { if (!this.on) return null; const now = performance.now(), c = {}; for (const r of this.all.values()) if (r.m >= 0 && now - r.heard < STALE) c[r.m] = (c[r.m] || 0) + 1; const k = Object.keys(c).sort((a, b) => c[b] - c[a])[0]; return k === undefined ? null : ORDER[k]; }
  names() { return [...this.met].map(r => r.name); }
  spot() { return ['play', 'pause'].includes(this.g.state) ? ORDER.indexOf(this.g.map) : -2; }
  // on the way to another map: say goodbye here, and see whether somebody is already running things there
  going(to) { if (!this.on) return; const g = this.g, i = ORDER.indexOf(to), now = performance.now(); this.placed = false; this.to = i; for (const r of [...this.met]) this.part(r); for (const o of [...g.people, ...g.bench].filter(o => o.npc)) g.dismiss(o); this.host = null; if ([...this.all.values()].some(r => (r.m === i || r.d === i) && now - r.heard < STALE)) this.stand(); else { g.isHost = true; this.own(); } this.tell(now); }
  // where the others were last seen here, before they have a body
  around() { if (!this.on) return []; const i = ORDER.indexOf(this.g.map), now = performance.now(); return [...this.all.values()].filter(r => r.m === i && now - r.heard < STALE && r.body.L.length).map(r => r.body.L[r.body.L.length - 1].hp); }
  // back to your own idea of the rules
  own() { const g = this.g; g.tag.told = null; g.tag.mode = g.set.mode; g.num = g.set.bots; }
  // on a map, on your feet
  moved() { if (!this.on) return; const now = performance.now(); if (now < this.settle) return; this.take(); }
  take() { const now = performance.now(), i = this.spot(); let k = -1; for (const r of this.all.values()) if (r.m === i && now - r.heard < STALE) k = Math.max(k, r.o); this.o = k + 1; this.placed = i >= 0; this.to = -1; this.sent = -1e9; }
  // ---------------------------------------------------------------- every frame
  step(dt) {
    if (!this.on) return; const now = performance.now(), slept = now - this.last > 2600 && this.last > 0; this.last = now; this.read(now); const i = this.spot(); if (i < 0) { if (this.placed) { this.placed = false; for (const r of [...this.met]) this.part(r); this.host = null; this.sent = -1e9; } } else if (now > this.settle && (!this.placed || slept)) this.take();
    // cut off for a while: whoever kept going without you keeps going, once it is clear who that is
    if (!this.link.up) this.down ||= now; else if (this.down) { if (now - this.down > 2600) { for (const r of [...this.met]) this.part(r); this.host = this.up = null; this.placed = false; this.settle = now + 1300; this.sent = -1e9; } this.down = 0; }
    if (this.placed) { this.gather(now); this.elect(now); this.listen(); this.move(dt, now); } if (now - this.sent >= (this.met.size ? EVERY - 3 : 450)) { this.tell(now); this.sent = now; } if (this.dirty && now > this.dirty || now - (this.pt || 0) > 2000) { this.dirty = 0; this.pt = now; this.paint(); } }
  // what is new from everybody
  read(now) {
    const seen = new Set(); for (const [id, s] of this.link.list()) { seen.add(id); let r = this.all.get(id); if (!r) { if (this.all.size > 40) continue; this.all.set(id, r = { id, s: null, heard: now, clock: new Clock(), en: null, m: -1, d: -1, o: 0, t: 0, body: new Body(), name: '', fur: 0, hat: 0, E: [] }); this.dirty ||= now + 150; } if (r.s === s) continue; r.s = s; r.heard = now;
      const w = Array.isArray(s.w) ? s.w : [], name = cleanName(w[0]) || alias(id), fur = int(w[1], 0, FURS.length - 1), hat = int(w[2], 0, HATS.length - 1), m = int(s.m, -1, ORDER.length - 1, -1); if (name !== r.name || m !== r.m) this.dirty ||= now + 150; if (m !== r.m) r.body.L.length = 0; r.m = m; r.d = int(s.d, -1, ORDER.length - 1, -1); r.o = int(s.o, 0, 1e6); r.safe = !!(s.f & 1); r.calm = !!(s.f & 2); if (name !== r.name || fur !== r.fur || hat !== r.hat) { r.name = name; r.fur = fur; r.hat = hat; const o = r.who; if (o) { o.name = name; o.fur = fur; o.hat = hat; o.monk.rename(name); o.monk.dress(fur, hat); } }
      if (Number.isFinite(s.t) && s.t !== r.t) { r.t = s.t; r.clock.see(s.t, now); if (m >= 0) r.body.add(s.p, 0, s.t); } r.E = Array.isArray(s.e) ? s.e.slice(-16) : []; }
    for (const [id, r] of this.all) if (!seen.has(id)) { this.all.delete(id); this.part(r, 'left'); this.dirty ||= now + 150; } }
  // those on this map with you, longest here first
  gather(now) {
    const i = this.spot(), H = [...this.all.values()].filter(r => r.m === i && r.body.L.length && now - r.heard < STALE).sort((a, b) => a.o - b.o || (a.id < b.id ? -1 : 1)).slice(0, FULL - 1); let ch = false;
    for (const r of [...this.met]) if (!H.includes(r)) { const k = r.m >= 0 && r.m !== i ? r.m : r.m < 0 ? r.d : -1; this.part(r, k >= 0 ? `went to ${MAPS[ORDER[k]].n}` : now - r.heard >= STALE ? 'is away' : 'left'); ch = true; }
    for (const r of H) if (!r.who) { const g = this.g, o = r.who = { id: r.id, human: true, name: r.name, fur: r.fur, hat: r.hat, p: V().copy(r.body.L[r.body.L.length - 1].hp), v: V(), it: false, far: r.body, r, monk: this.monk(r.name, r.fur, r.hat) }; o.monk.P.hp.copy(o.p); o.monk.lp.copy(o.p); o.monk.lost = true; g.people.push(o); this.met.add(r); ch = true; r.en ??= r.E.reduce((n, e) => Math.max(n, int(e?.[0], 0, 1e9)), 0); if (g.state === 'play') { g.hint(`${r.name} is here`, 3); g.snd.play('ding', { v: .22, wet: .3 }); } }
    if (ch) { if (this.g.isHost) this.g.crew(); if (this.g.state === 'pause') this.g.snd.pause(!this.live); this.dirty ||= now + 50; } }
  part(r, how) { const o = r.who; r.who = null; this.met.delete(r); if (!o) return; const g = this.g; if (how && g.state === 'play') g.hint(`${o.name} ${how}`, 3); g.dismiss(o); }
  // a body to wear, second hand if there is one
  monk(name, fur, hat) { const m = this.pool.pop(); if (!m) return new Monk(this.g, name, fur, hat); m.rename(name); m.dress(fur, hat); m.it = false; m.hot = m.zap = m.mouth = m.mouthTo = 0; m.wt = 0; m.lost = true; m.hidT = 0; m.eyeAt = null; return m; }
  // ---------------------------------------------------------------- who runs this map
  elect(now) {
    let b = null; for (const r of this.met) if (!(r.bad > now) && (!b || r.o < b.o || r.o === b.o && r.id < b.id)) b = r; const me = this.link.me, mine = !b || this.o < b.o || this.o === b.o && me && me < b.id;
    // nobody steps down before the other one has really started running things: until then what is here carries on
    if (mine) { if (!this.g.isHost || this.host) this.lead(); } else { if (this.host !== b) { if (!Array.isArray(b.s?.h)) { if (this.up !== b) { this.up = b; b.hs = now; } else if (now - b.hs > 4500) b.bad = now + 12000; return; } this.host = b; b.done = null; b.hs = now; this.stand(); } if (Array.isArray(b.s?.h)) { b.hs = now; if (b.done !== b.s) { b.done = b.s; this.obey(b); } } else if (now - b.hs > 4500) b.bad = now + 12000; } }
  // somebody else runs it: your own bots go home
  stand() {
    const g = this.g; if (!g.isHost) return; g.isHost = false; g.talk.silence(); g.tag.told = g.tag.rule; for (const o of [...g.people, ...g.bench].filter(o => o.bot)) { o.gone = true; const m = o.monk; m.ape.group.visible = m.label.visible = m.words.visible = false; if (this.pool.length < 9) this.pool.push(m); else m.gone(); } g.people = g.people.filter(o => !o.bot); g.bench = []; const H = g.beast; if (H) { H.away(9); H.far = new Body(); } }
  // you run it now. their bots wake up where they stood
  lead() {
    const g = this.g, first = !this.host; this.host = null; for (const m of this.pool) m.gone(); this.pool = []; if (g.isHost) return; g.isHost = true; const T = g.tag; T.told = null; const N = [...g.people, ...g.bench].filter(o => o.npc); if (!g.level) { for (const o of N) g.dismiss(o); return; } if (!first) g.num = N.length;
    for (const o of N) { const b = o.bot = new Bot(g, o.id); _e.setFromQuaternion(o.monk.P.hq, 'YXZ'); b.place(o.p, _e.y); b.it = o.it; o.p = b.p; o.v = b.B.v; o.npc = false; o.far = o.ft = null; o.node = undefined; g.bn = Math.max(g.bn || 0, +o.id.slice(1) || 0); } const H = g.beast; if (H?.far) { H.far = null; if (H.out) { _e.setFromQuaternion(H.P.hq, 'YXZ'); H.place(_a.copy(H.p), _e.y); H.prey = null; H.mood = 'idle'; H.node = -1; H.came = g.time; H.set('roam'); } else H.t = 12; } if (first) { this.own(); T.reset(6); } g.crew(); g.talk.load(); }
  // ---------------------------------------------------------------- what the one who runs it says
  obey(r) {
    const g = this.g, s = r.s, T = g.tag, h = s.h, B = Array.isArray(s.b) ? s.b.slice(0, 9) : [], R = int(h[4], 0, 3, 1), out = new Set(g.bench), had = new Map([...g.people, ...g.bench].filter(o => o.npc).map(o => [o.id, o])); let fresh = false;
    B.forEach((b, i) => { if (!Array.isArray(b)) return; const id = 'b' + int(b[0], 0, 99999), name = cleanName(b[1]) || 'NO NAME', fur = int(b[2], 0, FURS.length - 1), hat = int(b[3], 0, HATS.length - 1); let o = had.get(id); if (!o) { o = { id, npc: true, name, fur, hat, p: V(), v: V(), it: false, far: new Body(), monk: this.monk(name, fur, hat) }; g.people.push(o); fresh = true; } else { had.delete(id); if (out.has(o)) { g.bench = g.bench.filter(q => q !== o); g.people.push(o); o.far.L.length = 0; o.monk.lost = true; } if (o.name !== name || o.fur !== fur || o.hat !== hat) { o.name = name; o.fur = fur; o.hat = hat; o.monk.rename(name); o.monk.dress(fur, hat); } } o.far.add(s.q, i, r.t); o.mood = ['idle', 'flee', 'chase'][int(b[4], 0, 2)]; }); 
    // whoever the monster had waits out of sight for the next round
    for (const o of had.values()) { if (R !== 3 || !o.out) { g.dismiss(o); continue; } if (out.has(o)) continue; o.monk.hide(); g.people = g.people.filter(q => q !== o); g.bench.push(o); } if (fresh) { g.talk.load(); clearTimeout(this.pt1); this.pt1 = setTimeout(() => { if (!g.isHost) { for (const m of this.pool) m.gone(); this.pool = []; } }, 4000); }
    const st = ['wait', 'run', 'end'][int(h[0], 0, 2)], c = int(h[1], 0, 99999) / 10; T.told = R; T.mode = int(h[3], 0, 3); T.limit = int(h[6], 10, 900, 120); T.kind = KINDS[int(h[7], 0, KINDS.length - 1)]; T.round = int(h[2], 0, 1e6); if (st !== T.state || Math.abs((st === 'run' ? T.time : T.t) - c) > .35) { if (st === 'run') T.time = c; else T.t = c; } T.state = st; const F = new Map(); for (const f of Array.isArray(h[5]) ? h[5].slice(0, 24) : []) if (Array.isArray(f)) F.set(f[0], f);
    for (const o of g.people) { const f = F.get(this.idOf(o)), k = int(f?.[1], 0, 7); o.it = !!(k & 1); o.out = !!(k & 4); o.fz = int(f?.[2], 0, 99) / 10; if (!o.me) o.safeT = k & 2 ? g.time + .4 : 0; }
    // and what lives here
    const H = g.beast, x = Array.isArray(s.x) ? s.x : [0]; if (H) { const i = int(x[0], 0, STATES.length - 1); H.far ||= new Body(); if (i) H.far.add(s.y, 0, r.t); H.told(STATES[i], this.who(x[1])); } }
  idOf(o) { return o.me ? this.link?.me : o.id; }
  who(id) { return typeof id !== 'string' ? null : id === this.link?.me ? this.g.me : this.g.people.find(o => o.id === id && !o.me) || null; }
  // ---------------------------------------------------------------- things that happen once
  put(k, ...a) { if (!this.live) return; this.ev.push([++this.en, Math.round(performance.now()), k, ...a]); while (this.ev.length > 14 || this.ev.length > 1 && enc.encode(JSON.stringify(this.ev)).length > 1700) this.ev.shift(); this.sent = -1e9; }
  listen() { for (const r of this.met) { for (const e of r.E) { if (!Array.isArray(e)) continue; const n = int(e[0], 0, 1e9); if (n <= r.en) continue; r.en = n; try { this.heard(r, e[2], e.slice(3)); } catch (x) { console.warn('friends', x); } } } for (const r of this.all.values()) if (!this.met.has(r)) for (const e of r.E) r.en = Math.max(r.en ?? 0, int(e?.[0], 0, 1e9)); }
  heard(r, k, [a, b, c]) {
    const g = this.g, T = g.tag, me = g.me, from = r.who;
    if (r === this.host) { const A = this.who(a), B = this.who(b); if (k === 's' && A) { g.onStart(A); return; } if (k === 'c' && B) { T.last = B; if (T.rule === 1 && B === me && A) { me.noback = A.id; me.nbT = g.time + 2.2; } g.onCaught(A, B); return; } if (k === 'e') { g.onEnd(A, int(b, 0, 1e5)); return; } if (k === 'm') { if (A === me && g.set.beasts) g.scare(KINDS[int(b, 0, KINDS.length - 1)]); return; } }
    // a friend who is the monster lets everybody know
    if (k === 'r') { if (!from.it || T.rule !== 3 || from.roarT > g.time) return; from.roarT = g.time + .9; g.snd.play(T.kind + '_see', { p: g.at(from.p, g.eye.y).clone(), v: 1, ref: 4.5, wet: .9, same: true }); if (g.isHost) g.talk.roar(from); return; }
    // somebody says they got somebody. their hands, their word, as long as it could be true
    if (g.isHost && k === 'g') { const o = this.who(a); if (o && from.it && !from.frozen && !o.it && !o.safe && !(from.noback === o.id && from.nbT > g.time) && this.apart(from, o) < 5) T.caught(from, o); return; }
    if (g.isHost && k === 'o') { const o = this.who(a); if (o?.bot) { if (b === 'hear') { o.bot.hold = g.time + 14; g.talk.face(o, from, 6); if (o.say && o.say.pri < 5) g.talk.stop(o.say); g.talk.drop(); } else if (ACTS.includes(b) || b === 'quiet' || b === 'hunt') g.conv.act(o, b, from); } return; }
    if (k === 'l') { const o = this.who(a); if (o && !o.human) g.talk.heard(o, str(b, 40), str(c, 200)); return; } if (k === 'w') g.talk.heard(from, '', str(a, 200)); }
  apart(a, b) { return Math.hypot(a.p.x - b.p.x, this.g.rel(b.p.y, a.p.y) - a.p.y, a.p.z - b.p.z); }
  // the rules, run here, for everybody else to see
  event(k, a, b) { if (!this.g.isHost || !this.live) return; if (k === 'start') this.put('s', this.idOf(a)); else if (k === 'caught') this.put('c', a ? this.idOf(a) : '', this.idOf(b)); else if (k === 'end') this.put('e', a ? this.idOf(a) : '', Math.round(b)); }
  // what lives here got a friend. the scare is theirs
  taken(o, kind) { this.put('m', this.idOf(o), KINDS.indexOf(kind)); }
  claim(o) { const now = performance.now(); if (o.claimed > now) return; o.claimed = now + 700; this.put('g', o.id); this.g.snd.play('land', { v: .35, rate: 1.4 }); }
  order(o, a) { this.put('o', o.id, a); }
  said(o, id, s) { this.put('l', o.id, id || '', id ? '' : s.slice(0, 180)); }
  words(s) { this.put('w', s.slice(0, 180)); }
  // your name, fur or hat
  changed() { this.sent = -1e9; }
  // ---------------------------------------------------------------- saying where you are
  tell(now) {
    const g = this.g, L = this.link, W = this.was, o = { t: Math.round(now) }, up = (k, v) => { const j = JSON.stringify(v); if (W[k] !== j) { W[k] = j; o[k] = v; } }; up('w', [cleanName(g.set.name), g.set.fur, g.set.hat]); up('m', this.placed ? this.spot() : -1); up('d', this.placed ? -1 : this.to); up('o', this.o); up('f', (g.me.safe ? 1 : 0) | (g.set.beasts && g.state === 'play' && !g.fright ? 0 : 2));
    if (this.placed) o.p = pack(g.P); this.ev = this.ev.filter(e => now - e[1] < KEEP); up('e', this.ev);
    if (this.placed && g.isHost && this.met.size) { const T = g.tag, H = g.beast, B = g.people.filter(q => q.bot).slice(0, 9); up('b', B.map(q => [+q.id.slice(1), q.name, q.fur, q.hat, q.it ? 2 : q.bot.mood === 'flee' ? 1 : 0])); o.q = B.map(q => pack(q.out ? q.monk.P : q.bot.pose(q.monk.P))).join(''); o.h = [['wait', 'run', 'end'].indexOf(T.state), Math.round((T.state === 'run' ? T.time : Math.max(0, T.t)) * 10), T.round, T.mode, T.rule, g.people.filter(q => q.it || q.out || q.fz > 0 || q.safe).map(q => [this.idOf(q), (q.it ? 1 : 0) | (q.safe ? 2 : 0) | (q.out ? 4 : 0), Math.ceil(q.fz * 10)]), Math.round(T.limit), KINDS.indexOf(T.kind)]; W.h = '1';
      if (H?.out) { up('x', [STATES.indexOf(H.state), H.prey ? this.idOf(H.prey) : '']); o.y = pack(H.P); W.y = '1'; } else { up('x', 0); if (W.y) { o.y = null; delete W.y; } } }
    else if (W.h) { o.h = o.b = o.q = o.x = o.y = null; for (const k of 'hbxy') delete W[k]; } L.set(o); }
  // ---------------------------------------------------------------- moving everybody who is moved from somewhere else
  move(dt, now) {
    const g = this.g; for (const r of this.met) r.clock.step(dt);
    for (const o of g.people) { if (!o.far || o.out && o.human) continue; const c = (o.r || this.host)?.clock, P = o.monk.P; if (!c || c.off === null || !o.far.at(c.when(now), P)) continue; _b.copy(P.hp).sub(o.p); if (_b.length() > 3) { o.v.set(0, 0, 0); o.monk.lost = true; } else o.v.lerp(_b.multiplyScalar(1 / Math.max(dt, .004)), 1 - Math.exp(-dt * 12)); o.p.copy(P.hp); if (o.r) o.safeT = g.isHost ? o.r.safe ? g.time + .4 : 0 : o.safeT; this.noise(o, P, dt); if ((o.et = (o.et || 0) - dt) < 0) { o.et = .3 + Math.random() * .3; o.monk.eyeAt = this.sees(o, P); } } }
  // the nearest face in front of it
  sees(o, P) { let b = null, bd = 7; _a.set(0, 0, -1).applyQuaternion(P.hq); for (const q of this.g.people) { if (q === o) continue; _b.set(q.p.x - o.p.x, this.g.rel(q.p.y, o.p.y) - o.p.y, q.p.z - o.p.z); const d = _b.length(); if (d < bd && _b.dot(_a) > d * .5) { bd = d; b = q; } } return b?.p; }
  // nobody sends their footsteps: a hand that was quick and has stopped against something has just landed on it
  noise(o, P, dt) {
    const g = this.g, W = g.world, F = o.ft ||= [0, 1].map(() => ({ p: V().copy(P.hp), top: 0, on: true })); if (g.talk.dist(o) > 17) { F[0].p.copy(P.lp); F[1].p.copy(P.rp); return; } const vol = o.it ? 1 : .8, S = (e, p) => o.thing ? o.thing.noise(e, p, vol) : g.bodySound(e, p, vol, true);
    F.forEach((f, i) => { const p = i ? P.rp : P.lp, v = f.p.distanceTo(p) / Math.max(dt, .004); f.p.copy(p); if (v > 30) { f.top = 0; return; } f.top = Math.max(f.top * Math.exp(-dt * 5), v); if (f.on) { if (v > 1.3) f.on = false; } else if (v < .6 && f.top > 1.2) { const c = W.closest(p, .17); if (c) { f.on = true; S({ type: o.human && f.top > 5 ? 'slap' : 'step', v: clamp(f.top * .4, .3, 3.2), s: c.s, side: i ? 1 : -1 }, p); f.top = 0; } } });
    const vy = o.v.y; if (vy < -4) o.dive = Math.min(o.dive || 0, vy); else if (o.dive) { if (vy > -1.5) { _c.copy(o.p).setY(o.p.y - .8); const c = W.closest(_c, .5); if (c) S({ type: 'land', v: -o.dive, s: c.s }, _c); } o.dive = 0; } const w = W.waterAt(o.p), wet = !!w && o.p.y - .55 < w.y; if (wet && !o.wet && vy < -1.2) g.bodySound({ type: 'splash', v: -vy }, _c.copy(o.p).setY(w.y), vol, true); o.wet = wet; }
}
const _a = V(), _b = V(), _c = V(), _e = new THREE.Euler(), enc = new TextEncoder();
