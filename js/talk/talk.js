// Who says what, when, and out of whose mouth.
import * as THREE from 'three';
import { LINES, CHATS, NAMED, COUNT } from './script.js';
import { CAST, cast } from './cast.js';
export { cast };
import { Packs, mime, FPS } from './voice.js';
import { Synth } from './synth.js';
import { tidy } from './brain.js';
const { clamp } = THREE.MathUtils, rnd = (a, b) => a + Math.random() * (b - a), any = L => L[Math.floor(Math.random() * L.length)], SELF = [.45, 1, 1.9];
const text = s => s.replace(/^!/, ''), isMap = k => ['lobby', 'pools', 'atrium', 'play', 'enclosure', 'forest'].includes(k);

export class Talk {
  constructor(g) { this.g = g; this.packs = new Packs(g.snd); this.on = []; this.q = []; this.used = new Map(); this.cd = new Map(); this.chat = null; this.tk = 0; this.nextChat = 3; this.nextThink = 5; this.quiet = 0; this.still = 0; this.thrown = null; this.t = 0; }
  get gab() { return SELF[this.g.set.gab ?? 1] ?? 1; }
  // ---------------------------------------------------------------- choosing words
  // the line of that kind nobody has said for longest, give or take
  pick(kind, o) {
    let L = (LINES[kind] || []).map((s, i) => [`${kind}.${i}`, s]); const own = CAST[o.name]?.own || []; if (kind === 'hey' && own.length && !o.met) { o.met = true; if (Math.random() < .7) return [`o.${o.name}.0`, own[0]]; } if (kind === 'think') { L.push(...own.slice(1).map((s, i) => [`o.${o.name}.${i + 1}`, s])); L.push(...(LINES[this.g.map] || []).map((s, i) => [`${this.g.map}.${i}`, s])); } if (!L.length) return null;
    const now = this.t, fresh = L.filter(([k]) => now - (this.used.get(k) ?? -1e9) > 100); L = fresh.length ? fresh : L.sort((a, b) => (this.used.get(a[0]) ?? 0) - (this.used.get(b[0]) ?? 0)).slice(0, 2); return any(L); }
  // o: who. kind: what sort of thing. p: chance, cd: not again within, pri: 1 small talk .. 5 answers, to: who it is meant for
  say(o, kind, { p = 1, cd = 0, pri = 1, delay = 0, to = null, id = null, ok = null, then = null } = {}) {
    if (!o || !(o.bot || o.npc && pri > 3) || o.gone || Math.random() > p) return false; const k = o.id + kind; if (cd && this.t < (this.cd.get(k) ?? -9)) return false; if (o.say && o.say.pri >= pri) return false; if (pri < 4 && (this.hold || o.mute > this.t)) return false; const far = this.close(o); if (far > (pri > 3 ? 34 : 24)) return false; if (pri < 4 && this.on.filter(u => u.far < 16).length >= (pri > 2 ? 3 : 2)) return false; if (pri < 3 && this.q.length > 2) return false;
    const L = id ? this.line(id) : this.pick(kind, o); if (!L) return false; if (cd) this.cd.set(k, this.t + cd * rnd(.8, 1.3)); this.used.set(L[0], this.t); this.q.push({ o, id: L[0], s: L[1], pri, d: delay, to, ok, then }); return true; }
  line(id) { const [k, a, b] = id.split('.'); if (k === 'n') return [id, NAMED(cast(id.slice(2)).said)]; if (k === 'k') return [id, COUNT(+a)]; if (k === 'o') return [id, CAST[a].own[+b]]; if (/^c\d/.test(k)) return [id, CHATS[+k.slice(1)][+a]]; return [id, LINES[k][+a]]; }
  // ---------------------------------------------------------------- saying them
  utter(q) {
    const g = this.g, o = q.o; if (o.gone || o.say && o.say.pri >= q.pri && !q.cut) { q.then?.(false); return; } if (o.say) this.stop(o.say); const c = cast(o.name), f = q.id && this.packs.find(c.v, q.id), shout = q.s[0] === '!', s = text(q.s); const u = { ...q, s, shout, rate: (q.rate || c.r) * rnd(.985, 1.015), wait: true, at: 0, dur: f ? f[1] : .35 + s.length * .062, env: null, h: null, far: this.dist(o), hid: false, ht: 0, k: 0 }; o.say = u; this.on.push(u); if (!q.net && g.state !== 'title') g.net?.said(o, q.id, q.s);
    const go = c => { if (o.say !== u) return; u.wait = false; (this.past ||= []).push([tidy(s), g.time]); if (this.past.length > 6) this.past.shift(); if (c && g.snd.ctx?.state === 'running') { u.env = c.env; u.dur = c.buf.duration; u.hid = !g.clear(g.eye, o.p); u.h = g.snd.voice(c.buf, { p: g.at(o.p, g.eye.y), rate: u.rate, shout, hid: u.hid, d: u.far }); } else u.env = mime(u.dur); if (q.to) this.face(o, q.to, u.dur / u.rate + .8); o.monk?.speak(s, shout); };
    if (q.buf) go(q.buf); else if (this.packs.v[c.v] && g.snd.ctx) this.packs.clip(c.v, q.id).then(go, () => go(null)); else go(null); }
  // is this just one of them, coming out of your speakers and back in through your microphone?
  echo(w) { const A = w.split(' '); return (this.past || []).some(([s, t]) => { if (this.g.time - t > 9) return false; const B = new Set(s.split(' ')); return A.filter(x => B.has(x)).length / A.length > (A.length < 4 ? .99 : .6); }); }
  // words nobody recorded: made on the spot, one breath at a time, each following the last
  voice(o, s, act, net = false) {
    const g = this.g, P = Synth.parts(s), v = cast(o.name).v, S = this.synth, made = P.map(() => null); let i = 0, acted = false; const make = k => made[k] ||= S?.ready ? S.say(P[k], v).catch(() => null) : Promise.resolve(null);
    const next = async () => { if (i >= P.length || o.gone) return; const k = i++, c = await make(k); if (k + 1 < P.length) make(k + 1); if (o.gone || o.say?.pri > 5) return; if (!acted) { acted = true; act?.(); } this.utter({ o, s: P[k], pri: 5, to: g.me, buf: c, id: null, cut: true, net, then: ok => { if (ok) next(); } }); }; next(); }
  face(o, to, t) { if (o.bot) o.bot.heed = { o: to, t: this.g.time + t }; }
  stop(u, cut = true) { const i = this.on.indexOf(u); if (i >= 0) this.on.splice(i, 1); if (u.h) this.g.snd.hush(u.h, cut ? .05 : 0); if (u.o.say === u) { u.o.say = null; u.o.monk?.hush(cut ? 0 : .8 + Math.min(1.2, u.s.length * .014)); if (u.o.monk) u.o.monk.mouthTo = 0; } u.then?.(!cut); }
  silence() { this.q.length = 0; this.chat = null; for (const u of [...this.on]) { u.then = null; this.stop(u); } }
  run(u, dt) {
    const g = this.g, o = u.o; if (o.gone || !o.monk) { this.stop(u); return; } if (u.wait) { if ((u.k += dt) > 2) this.stop(u); return; } u.at = u.h ? (g.snd.ctx.currentTime - u.h.t0) * u.rate : u.at + dt * u.rate; const i = Math.floor(u.at * FPS); o.monk.mouthTo = (u.env[clamp(i + 1, 0, u.env.length - 1)] || 0) * (u.shout ? 1 : .72);
    u.far = this.dist(o); if (u.h) { if ((u.ht -= dt) < 0) { u.ht = .15; u.hid = !g.clear(g.eye, o.p); } g.snd.follow(u.h, g.at(o.p, g.eye.y), u.hid, u.far); } if (u.at > u.dur + .04) { u.o.monk.mouthTo = 0; this.stop(u, false); } }
  // the same words, said by somebody whose page is not this one
  heard(o, id, s) { let L = null; if (id) { try { L = this.line(id); } catch { } if (typeof L?.[1] !== 'string') return; } else if (s.trim()) L = ['', s.trim()]; if (!L || this.dist(o) > 40) return; if (o.human && this.synth?.ready) { this.voice(o, L[1], null, true); return; } this.utter({ o, id: L[0], s: L[1], pri: 5, to: null, cut: true, net: true }); }
  // how far from whoever is nearest, you or a friend
  close(o) { let d = this.dist(o); for (const q of this.g.people) if (q.human && !q.me) d = Math.min(d, this.gap(o, q)); return d; }
  dist(o) { const e = this.g.eye, p = o.p; return Math.hypot(p.x - e.x, this.g.rel(p.y, e.y) - e.y, p.z - e.z); }
  gap(a, b) { return Math.hypot(a.p.x - b.p.x, this.g.rel(b.p.y, a.p.y) - a.p.y, a.p.z - b.p.z); }
  // everybody who could speak up, nearest to you first
  crowd(f = () => true) { return this.g.people.filter(o => o.bot && !o.say && f(o)).sort((a, b) => this.dist(a) - this.dist(b)); }
  // the voices of whoever is here
  // the voice for free speech is a big download, so it only comes when there is something to say with it, somebody is playing, the line is not metered and the machine can hold it
  study() { const g = this.g, n = navigator.connection, U = navigator.userAgent, small = /iPhone|iPad|iPod/.test(U) || /Macintosh/.test(U) && navigator.maxTouchPoints > 1 || (navigator.deviceMemory || 8) < 4; if (this.synth || !g.conv?.ask || !g.set.ai || g.state !== 'play' || small || n?.saveData || /2g|3g/.test(n?.effectiveType || '')) return; this.synth = new Synth(g.snd); this.synth.load(); }
  load() { const W = [...new Set(this.crowd().concat(this.g.people.filter(o => o.bot || o.npc)).map(o => cast(o.name).v))]; Promise.resolve(this.packs.load(W)).then(() => this.study()); }
  // ---------------------------------------------------------------- what the rules make them say
  start(o) {
    this.drop(); if (!this.g.isHost) return; const quiet = this.g.state === 'title'; if (quiet) { this.say(o, 'imit', { p: .5, pri: 3, delay: .3 }); return; }
    if (o.human) { const [a, b, c] = this.crowd(); this.say(a, 'youit', { pri: 4, delay: .45, to: o }); this.say(b, 'run', { pri: 3, delay: 1.0 }); this.say(c, 'run', { pri: 3, delay: 1.7, p: .6 }); return; }
    this.say(o, 'imit', { pri: 4, delay: .5 }); const [a, b, c] = this.crowd(q => q !== o); this.say(a, 'run', { pri: 3, delay: .8 }); if (o.bot && b && CAST[o.name]) this.say(b, 'name', { id: 'n.' + o.name, pri: 3, delay: 1.7, p: .75 }); this.say(c, 'run', { pri: 3, delay: 2.3, p: .5 }); }
  caught(a, b) {
    const g = this.g, T = g.tag, title = g.state === 'title'; if (this.chat && (this.chat.P.includes(a) || this.chat.P.includes(b))) this.drop(); if (!g.isHost) return; if (b.bot) { if (b.say && b.say.pri < 5) this.stop(b.say); this.say(b, a?.human && Math.random() < .6 ? 'caughtbyyou' : 'caught', { pri: 4, delay: .18, p: title ? .8 : .9, to: a }); } if (a?.bot) this.say(a, b.human ? 'gotyou' : 'got', { pri: b.human ? 5 : 3, delay: b.human ? .3 : rnd(.7, 1.1), p: b.human ? .95 : .5, to: b }); if (title || T.rule !== 0) return;
    const n = T.left; if (n === 1) { const last = g.people.find(o => !o.it); if (last?.human) this.say(this.crowd(o => o.it && o !== a)[0] || a, 'lastyou', { pri: 4, delay: 1.7, to: last }); else this.say(last, 'lastme', { pri: 4, delay: 1.5, ok: () => T.state === 'run' && !last.it }); } else if (n > 1 && n < 5) this.say(this.crowd(o => o !== a && o !== b)[0], 'count', { id: 'k.' + n, pri: 3, delay: 1.9, p: .5 }); }
  end(last) { this.drop(); if (!this.g.isHost) return; const [a, b] = this.crowd(); if (last?.human) { this.say(a, 'lasted', { pri: 4, delay: 1.6, to: last }); this.say(b, 'over', { pri: 3, delay: 3.0, p: .6 }); } else { this.say(a, 'dark', { pri: 3, delay: .9, p: .7 }); this.say(b, 'over', { pri: 3, delay: 2.5 }); } }
  drop() { this.chat = null; this.q = this.q.filter(q => q.pri > 2); for (const u of [...this.on]) if (u.pri < 2) { u.then = null; this.stop(u); } }
  threw(p) { this.thrown = { p, t: 1.6 }; }
  fell() { const o = this.crowd(q => !q.it)[0]; this.say(o, 'fell', { delay: 1.2, cd: 30, pri: 2, p: .7, to: this.g.me }); }
  // ---------------------------------------------------------------- every frame
  step(dt) {
    this.t += dt; const g = this.g; for (let i = this.q.length - 1; i >= 0; i--) { const q = this.q[i]; if ((q.d -= dt) <= 0) { this.q.splice(i, 1); if (!q.ok || q.ok()) this.utter(q); else q.then?.(false); } } for (const u of [...this.on]) this.run(u, dt); for (const o of g.people) if (o.monk) o.monk.mouth = (o.monk.mouth || 0) + ((o.monk.mouthTo || 0) - (o.monk.mouth || 0)) * (1 - Math.exp(-dt * 26));
    if (this.thrown) this.watch(dt); this.quiet = this.on.length ? 0 : this.quiet + dt; if (g.state === 'load' || g.state === 'boot' || !g.isHost) return; if ((this.tk -= dt) > 0) return; this.tk = .12; this.mind(.12); }
  // two captions never sit on top of each other: the farther one moves up. none hangs off the side of the screen, and none covers the big words
  stack(dt) {
    const g = this.g, on = []; for (const o of g.people) { const m = o.monk; if (!m?.words.visible) continue; const e = _a.copy(m.words.position).applyMatrix4(g.cam.matrixWorldInverse), d = -e.z; if (d < .3) continue; const k = Math.min(Math.max(d, 1.7), 14) * m.words.material.uniforms.uK.value / d; on.push({ m, d, k, x: e.x / d, y: e.y / d + .07 * k, w: m.ww * k, h: m.wh * k }); }
    const hh = g.xr ? 9 : Math.tan((g.fov || 76) * Math.PI / 360), hw = g.xr ? 9 : hh * g.cam.aspect; let L = -hw * .97; if (g.state === 'title' && on.length) { const e = this.h1 ||= document.querySelector('#title h1'), r = e.getBoundingClientRect(); if (r.right < innerWidth * .62) L = ((r.right + 22) / innerWidth * 2 - 1) * hw; } for (const a of on) { a.x0 = a.x; a.y0 = a.y; if (a.w < hw * .96) a.x = clamp(a.x, a.w + L, hw * .97 - a.w); a.y = Math.min(a.y, hh * .95 - a.h); }
    const ob = !g.xr && on.length && g.state === 'play' ? g.ui.boxes().map(r => ({ x: ((r.left + r.right) / innerWidth - 1) * hw, y: (1 - r.bottom / innerHeight * 2) * hh, w: r.width / innerWidth * hw, h: r.height / innerHeight * 2 * hh })) : [], hit = (a, b) => Math.abs(a.x - b.x) < a.w + b.w && a.y < b.y + b.h && b.y < a.y + a.h;
    on.sort((a, b) => a.d - b.d); on.forEach((a, i) => { let rise = false; for (let n = 0; n < 7; n++) { const s = .03 * a.k, o = ob.find(b => hit(a, b)); if (o) { const up = o.y + o.h + s, down = o.y - a.h - s; a.y = rise || up + a.h < hh * .97 && up - a.y < a.y - down ? up : down; continue; } const b = on.find((b, j) => j < i && hit(a, b)); if (!b) break; a.y = b.y + b.h + .02 * a.k; rise = true; } const m = a.m; const f = m.fresh ? 1 : 1 - Math.exp(-dt * 14); m.up += ((a.y - a.y0) / a.k - m.up) * f; m.side += ((a.x - a.x0) / a.k - m.side) * f; m.fresh = false; }); }
  // a thing you threw, on its way to somebody's head
  watch(dt) { const T = this.thrown; if ((T.t -= dt) < 0 || T.p.gone) { this.thrown = null; return; } for (const o of this.g.people) if ((o.bot || o.npc) && Math.abs(T.p.p.x - o.p.x) < 1 && o.monk.dist(T.p.p) < .34 + T.p.r * .5) { this.thrown = null; this.say(o, 'hit', { pri: 4, delay: .08, to: this.g.me }); return; } }
  mind(T) {
    const g = this.g, now = this.t, title = g.state === 'title', gab = this.gab, run = g.tag.state === 'run', C = x => x * gab;
    for (const o of g.people) {
      const b = o.bot; if (!b) continue; const m = o.it ? b.prey ? 'chase' : 'seek' : b.mood === 'flee' ? 'flee' : 'idle'; if (o.frozen) continue;
      if (m !== o.tm) { if (m === 'flee') { o.tf = now; this.say(o, 'flee', { p: C(title ? .3 : .55), cd: 7, pri: 2 }); } else if (o.tm === 'flee' && m === 'idle' && now - (o.tf || 0) > 1.4) this.say(o, 'phew', { p: C(.45), cd: 16, delay: .7, pri: 2, ok: () => !o.it }); o.tm = m; }
      if (m === 'chase') { const q = b.prey, d = this.gap(o, q); if (d < 7.5 && Math.random() < C(title ? .03 : .09) && g.clear(o.p, q.p)) { this.say(o, q.human && Math.random() < .6 ? 'chaseyou' : 'chase', { cd: 6.5, pri: 2, to: q }); if (q.bot && d < 2.6) this.say(q, 'flee', { cd: 6, pri: 2, delay: .5, p: .4 }); } else if (d > 13 && !title) this.say(o, 'seek', { p: C(.02), cd: 15 }); }
      if (b.B.v.y < -13) this.say(o, 'falling', { p: .25, cd: 14, pri: 2 }); }
    if (title || this.hold) return; const idle = o => !o.it && (o.bot.mood === 'idle' || o.bot.mood === 'follow') && !o.bot.D.k && !o.frozen && !o.say;
    // two of them within earshot of you, with nothing better to do
    const cv = this.g.conv; if (cv?.busy || cv?.last && this.g.time - cv.lt < 7) return; if (this.chat) this.talkOn(T); else if ((this.nextChat -= T * gab) <= 0) { this.nextChat = 1.5; const L = this.crowd(idle).filter(o => this.close(o) < 13); let P = null; for (const a of L) { for (const b of L) if (a !== b && cast(a.name).v !== cast(b.name).v && this.gap(a, b) < 5.5 && g.clear(a.p, b.p)) { P = [a, b]; break; } if (P) break; } if (P && this.quiet > .6) { const i = this.nextOf('c', CHATS.length); this.chat = { i, P, k: 0, busy: false, t: rnd(0, .3) }; this.nextChat = run ? rnd(16, 28) : rnd(7, 14); } }
    // on its own, thinking out loud
    if ((this.nextThink -= T * gab) <= 0 && !this.chat && this.quiet > 1.2) { this.nextThink = 2; const o = any(this.crowd(idle).filter(q => this.close(q) < 11).slice(0, g.net?.live ? 4 : 1)); if (o) { const to = g.people.find(u => u.human && this.gap(o, u) < 5 && g.clear(o.p, u.p)); if (this.say(o, 'think', { to: to || null })) this.nextThink = run ? rnd(12, 22) : rnd(6, 13); } }
    // you, and anybody else like you
    for (const u of g.people) { if (!u.human) continue; const v = u.me ? g.vel : u.v; u.still = v.length() < .15 ? (u.still || 0) + T : 0; if (u.me) _d.copy(g.dir); else _d.set(0, 0, -1).applyQuaternion(u.monk.P.hq);
      for (const o of this.crowd(idle)) { const d = this.gap(u, o); if (d > 5.5) continue; _a.set(o.p.x - u.p.x, g.rel(o.p.y, u.p.y) - u.p.y, o.p.z - u.p.z); const c = _a.dot(_d) / Math.max(.1, _a.length()), H = o.hi ||= {}; if (d < 3.4 && c > .8 && !(H[u.id] > now) && this.quiet > .5 && !this.q.length && g.clear(o.p, u.p)) { H[u.id] = now + 70; if (this.say(o, 'hey', { delay: .3, pri: 2, to: u })) { if (u.me) g.ui.tell(); break; } } if (u.still > 16 && d < 5 && this.say(o, 'still', { cd: 40, p: .1, to: u })) { u.still = 4; break; } if (v.y > 6.9 && this.say(o, 'jump', { cd: 45, p: .2, delay: .6, to: u })) break; } } }
  nextOf(k, n) { const now = this.t, F = Array.from({ length: n }, (_, i) => i), L = F.filter(i => !this.used.has(k + i)); const i = L.length ? any(L) : F.sort((a, b) => this.used.get(k + a) - this.used.get(k + b))[0]; this.used.set(k + i, now); return i; }
  talkOn(T) {
    const c = this.chat, [a, b] = c.P, bad = o => o.gone || o.it || o.bot.mood === 'flee'; if (bad(a) || bad(b) || this.close(a) > 22) { this.chat = null; return; } const n = this.g.time + .9; a.bot.hold = b.bot.hold = n; this.face(a, b, 1); this.face(b, a, 1); if (c.busy || (c.t -= T) > 0) return; const L = CHATS[c.i]; if (c.k >= L.length) { this.chat = null; return; } const o = c.P[c.k % 2], s = L[c.k]; c.busy = true; const next = () => { if (this.chat !== c) return; c.busy = false; c.k++; c.t = rnd(.12, .5); }; this.utter({ o, id: `c${c.i}.${c.k}`, s, pri: 1.5, to: c.P[(c.k + 1) % 2], then: next }); if (!o.say) next(); }
}
const _a = new THREE.Vector3(), _d = new THREE.Vector3();
