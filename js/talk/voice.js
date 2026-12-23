// Recorded voices. One file per voice, with every line it ever says as a small mp3 inside it.
export class Packs {
  constructor(snd) { this.snd = snd; this.v = {}; this.lru = new Map(); this.list = []; this.busy = false; this.bad = 0; }
  open() { return this.ix ||= fetch('assets/voice/voices.json').then(r => { if (!r.ok) throw new Error('voices ' + r.status); return r.json(); }).then(J => { J.at = new Map(J.ids.map((k, i) => [k, i])); for (const v of Object.values(J.v)) { let o = 0; v.off = v.len.map(n => (o += n) - n); v.at = new Map(v.own.map((k, i) => [k, J.ids.length + i])); } return this.J = J; }); }
  // fetch what is wanted, most wanted first, one at a time
  async load(list) { this.list = list; if (this.busy || this.bad > 3) return; this.busy = true; try { const J = await this.open(); for (;;) { const v = this.list.find(n => J.v[n] && !this.v[n]); if (!v) break; const r = await fetch(`assets/voice/${v}.mp3`); if (!r.ok) throw new Error(v + ' ' + r.status); this.v[v] = await r.arrayBuffer(); } } catch (e) { this.bad++; console.warn('voice', e); } this.busy = false; }
  // [index, seconds] of a line in a voice, once the list is here
  find(v, id) { const J = this.J, V = J?.v[v]; if (!V) return null; const i = J.at.get(id) ?? V.at.get(id); return i === undefined ? null : [i, V.dur[i] / 100]; }
  // the sound itself, plus how far open the mouth is
  async clip(v, id) { const k = v + '/' + id, c = this.lru.get(k); if (c) { this.lru.delete(k); this.lru.set(k, c); return c; } const b = this.v[v], f = b && this.find(v, id); if (!f || !this.snd.ctx) return null; const V = this.J.v[v], buf = await this.snd.ctx.decodeAudioData(b.slice(V.off[f[0]], V.off[f[0]] + V.len[f[0]])), q = { buf, env: mouth(buf.getChannelData(0), buf.sampleRate) }; this.lru.set(k, q); if (this.lru.size > 40) this.lru.delete(this.lru.keys().next().value); return q; }
}
export const FPS = 60;
// mouths open for vowels, which live below a kilohertz, and stay shut for s and f
export function mouth(d, sr) { const n = Math.floor(sr / FPS), m = Math.ceil(d.length / n), e = new Float32Array(m), a = 1 - Math.exp(-6.283 * 950 / sr), h = 1 - Math.exp(-6.283 * 160 / sr); let l = 0, b = 0, mx = .02; for (let i = 0; i < m; i++) { let s = 0; const to = Math.min(d.length, (i + 1) * n); for (let j = i * n; j < to; j++) { l += (d[j] - l) * a; b += (l - b) * h; const v = l - b; s += v * v; } e[i] = Math.sqrt(s / n); mx = Math.max(mx, e[i]); } for (let i = 0; i < m; i++) e[i] = Math.pow(Math.max(0, e[i] / mx - .07) / .93, .8); return e; }
// a mouth for when there is nothing to hear: about four and a half syllables a second
export function mime(sec, seed = Math.random() * 9) { const e = new Float32Array(Math.ceil(sec * FPS)); for (let i = 0; i < e.length; i++) { const t = i / FPS; e[i] = Math.max(0, Math.sin(t * 28 + seed + Math.sin(t * 6.1 + seed) * 1.6)) * (.45 + .4 * Math.sin(t * 3.7 + seed * 2)) * Math.min(1, (sec - t) * 8); } return e; }
