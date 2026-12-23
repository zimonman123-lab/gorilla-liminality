// The rules. One of you is it.
//   infection: whoever is caught is it too, until nobody is left. then the lights go out and it starts again
//   tag:       being it is handed on
//   casual:    nobody is it
//   monster:   one of you is whatever lives here. it gets everybody before the time is up, or it does not. whoever it had is out until the next round
export const MODES = ['Infection', 'Tag', 'Casual', 'Monster'];
const FREEZE = 1.5, NO_BACK = 2.2;
export const COUNT = 5;                    // how long the monster has to stand still first
export class Tag {
  constructor(g) { this.g = g; this.mode = 0; this.state = 'wait'; this.t = 3; this.round = 0; this.first = null; this.time = 0; this.said = 9; this.told = null; this.limit = 120; this.kind = 'flicker'; }
  // too few for infection: hand it on instead. when somebody else runs the round, it is whatever they say it is
  get rule() { return this.told ?? (this.g.state === 'title' || this.mode === 0 && this.g.people.length < 4 ? 1 : this.mode); }
  get its() { return this.g.people.filter(o => o.it).length; }
  get left() { return this.g.people.filter(o => !o.it && !o.out).length; }
  // somebody is playing the monster, or about to
  get hunt() { return this.rule === 3; }
  // seconds until it is over
  get over() { return Math.max(0, this.limit - this.time); }
  reset(t = 4) { this.g.bringBack(); for (const o of this.g.people) { o.it = o.out = false; o.fz = 0; o.cool = 0; } this.state = 'wait'; this.t = t; this.time = 0; }
  step(dt) {
    const g = this.g, P = g.people; for (const o of P) { o.fz = Math.max(0, (o.fz || 0) - dt); o.cool = Math.max(0, (o.cool || 0) - dt); o.frozen = o.fz > 0; o.safe = g.time < (o.safeT || 0); }
    if (!g.isHost) { if (this.state === 'run') this.time += dt; else this.t = Math.max(0, this.t - dt); return; } const R = this.rule; if (R === 2 || P.length + g.bench.length < 2) { if (this.its) for (const o of P) o.it = false; this.state = 'wait'; this.t = 2; return; }
    if (this.state === 'wait') { if (g.waiting) return; if ((this.t -= dt) <= 0) this.start(); return; }
    if (this.state === 'end') { if ((this.t -= dt) <= 0) this.start(); return; }
    this.time += dt; if (!this.its) { this.start(); return; } if (R === 3) { if (!this.left) this.end(P.find(o => o.it)); else if (this.time > this.limit) this.end(null); return; } if (R === 0 && !this.left) { this.end(this.last); return; } if (R === 1 && this.its > 1) { let k = 0; for (const o of P) if (o.it && k++) o.it = false; } this.hands(dt); }
  start() {
    const g = this.g; g.bringBack(); const P = g.people; for (const o of P) { o.it = o.out = false; o.fz = 0; o.cool = 0; o.streak = 0; } this.round++; this.time = 0; this.state = 'run';
    // the monster is always a person. you take turns: whoever has waited longest
    if (this.hunt) { const o = P.filter(q => q.human).sort((a, b) => (a.turn || 0) - (b.turn || 0) || (b.me ? 1 : 0) - (a.me ? 1 : 0))[0]; o.turn = this.round; o.it = o.frozen = true; o.fz = COUNT; this.kind = g.lives; this.limit = COUNT + 45 + 15 * (P.length - 1); for (const q of P) q.played = true; g.onStart(o); return; }
    // nobody starts twice running, and nobody's first round is spent being it
    const Q = P.filter(o => !(o.me && g.state === 'title')), C = Q.filter(o => o.id !== this.first && !(o.human && !o.played)), pick = C.length ? C : Q, o = pick[Math.floor(Math.random() * pick.length)]; this.first = o.id; if (g.state !== 'title') for (const q of P) q.played = true; o.it = o.frozen = true; o.fz = 2.2; g.onStart(o); }
  end(o) { this.state = 'end'; this.t = this.hunt ? 4 : 3.4; this.g.onEnd(o, this.time); }
  // who can reach whom. people decide for their own hands; whoever runs the round decides for the bots
  hands() {
    const g = this.g; for (const a of g.people) { if (!a.it || a.frozen || a.cool > 0 || !a.bot) continue; const R = g.skill.lunge; for (const b of g.people) { if (b.it || b.safe || b === a || a.noback === b.id && a.nbT > g.time) continue; const y = g.rel(b.p.y, a.p.y), dy = y - a.p.y, d = Math.hypot(b.p.x - a.p.x, Math.max(0, Math.abs(dy) - .35), b.p.z - a.p.z); if (d > R || !g.clear(a.p, b.p)) continue; b.near = (b.near || 0) + 1; if (b.human && b.near < 4) continue; a.bot.grab(g.at(b.p, a.p.y)); this.caught(a, b); break; } } for (const b of g.people) if (b.near) b.near = Math.max(0, b.near - .34); }
  caught(a, b) {
    if (b.it || b.out || !a.it || this.hunt && this.state !== 'run') return false; const g = this.g; if (this.hunt) { b.out = true; b.fz = b.near = 0; this.last = b; a.streak = (a.streak || 0) + 1; g.onCaught(a, b); return true; } b.it = true; b.fz = FREEZE; b.frozen = true; b.near = 0; if (this.rule === 1) { a.it = false; b.noback = a.id; b.nbT = g.time + NO_BACK; } else { a.streak = (a.streak || 0) + 1; this.last = b; } g.onCaught(a, b); return true; }
}
