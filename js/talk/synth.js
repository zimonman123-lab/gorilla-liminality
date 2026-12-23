// The way to the worker that says things nobody recorded.
import { mouth } from './voice.js';
export class Synth {
  constructor(snd) { this.snd = snd; this.ready = false; this.dead = false; this.n = 0; this.w = new Map(); }
  call(m) { return new Promise((a, b) => { m.n = ++this.n; this.w.set(m.n, [a, b]); this.W.postMessage(m); }); }
  // about thirty-five megabytes, once. nobody waits for it
  load() { return this.p ||= (async () => { try { this.W = new Worker(new URL('./synth.worker.js', import.meta.url), { type: 'module' }); this.W.onmessage = ({ data: d }) => { const w = this.w.get(d.n); this.w.delete(d.n); d.err ? w?.[1](new Error(d.err)) : w?.[0](d); }; this.W.onerror = e => { this.dead = true; for (const w of this.w.values()) w[1](new Error(e.message || 'worker')); this.w.clear(); }; const r = await this.call({ k: 'load' }); this.rate = r.rate; this.speed = r.speed; this.ready = r.speed < 1.15; this.dead = !this.ready; } catch (e) { console.warn('synth', e); this.dead = true; } return this.ready; })(); }
  // asked twice, made once
  say(s, v) { const k = v + s, M = this.made ||= new Map(); if (!M.has(k)) { M.set(k, this.make(s, v)); if (M.size > 12) M.delete(M.keys().next().value); } return M.get(k); }
  async make(s, v) { const { x } = await this.call({ k: 'say', s, v }); const b = this.snd.ctx.createBuffer(1, x.length, this.rate); b.copyToChannel(x, 0); return { buf: b, env: mouth(x, this.rate) }; }
  // in breaths, so that the first can be heard while the next is still being made
  static parts(s) { const P = s.match(/[^.!?]+[.!?]+["']?|[^.!?]+$/g)?.map(q => q.trim()).filter(Boolean) || [s], o = []; for (const q of P) if (o.length && (o.at(-1).length < 16 || q.length < 9)) o[o.length - 1] += ' ' + q; else o.push(q); return o; }
}
