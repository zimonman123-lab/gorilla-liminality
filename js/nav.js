// Where a gorilla can go. Places and the moves between them, worked out ahead of time with the real movement code.
export class Nav {
  constructor(J) {
    const n = this.n = J.n.length / 5; this.wrap = J.wrap || 0; for (const k of ['x', 'y', 'z', 'yaw']) this[k] = new Float32Array(n); this.on = new Uint8Array(n);
    for (let i = 0; i < n; i++) { this.x[i] = J.n[i * 5] / 100; this.y[i] = J.n[i * 5 + 1] / 100; this.z[i] = J.n[i * 5 + 2] / 100; this.on[i] = J.n[i * 5 + 3]; this.yaw[i] = J.n[i * 5 + 4] / 100; }
    const m = this.m = J.e.length / 4; this.to = new Uint16Array(m); this.from = new Uint16Array(m); this.k = new Uint8Array(m); this.cost = new Float32Array(m); this.first = new Uint32Array(n + 1); const E = Array.from({ length: m }, (_, i) => i).sort((a, b) => J.e[a * 4] - J.e[b * 4]);
    E.forEach((s, i) => { const o = s * 4; this.from[i] = J.e[o]; this.to[i] = J.e[o + 1]; this.k[i] = J.e[o + 2]; this.cost[i] = J.e[o + 3] / 100; this.first[J.e[o] + 1]++; }); for (let i = 0; i < n; i++) this.first[i + 1] += this.first[i];
    // the same links backwards, for asking who can get to me
    this.rf = new Uint32Array(n + 1); this.re = new Uint32Array(m); for (let i = 0; i < m; i++) this.rf[this.to[i] + 1]++; for (let i = 0; i < n; i++) this.rf[i + 1] += this.rf[i]; const at = this.rf.slice(); for (let i = 0; i < m; i++) this.re[at[this.to[i]]++] = i;
    this.bad = new Float32Array(m); this.cells = new Map(); for (let i = 0; i < n; i++) { const c = this.key(this.x[i], this.z[i]); (this.cells.get(c) || this.cells.set(c, []).get(c)).push(i); }
    this.hk = new Float32Array(8192); this.hv = new Uint16Array(8192); }
  static async load(name) { const r = await fetch(`assets/nav/${name}.json`); if (!r.ok) throw new Error(`nav ${name}: ${r.status}`); return new Nav(await r.json()); }
  key(x, z) { return Math.floor(x / 3) * 1000 + Math.floor(z / 3); }
  // a place's height, in whichever copy of the building is nearest to ref
  h(i, ref) { const y = this.y[i], H = this.wrap; return H ? y + H * Math.round((ref - y) / H) : y; }
  put(i, ref, out) { return out.set(this.x[i], this.h(i, ref), this.z[i]); }
  // the place nearest a point. height counts for more than distance along the floor
  near(p, max = 7, seen = null) { let best = -1, bd = max; const cx = Math.floor(p.x / 3), cz = Math.floor(p.z / 3); for (let r = 1; r < 4 && best < 0; r++) for (let i = cx - r; i <= cx + r; i++) for (let j = cz - r; j <= cz + r; j++) for (const n of this.cells.get(i * 1000 + j) || []) { const dy = this.h(n, p.y) - p.y, d = Math.hypot(this.x[n] - p.x, this.z[n] - p.z) + Math.abs(dy) * (dy > 0 ? 2.6 : 1.5) + (this.on[n] === 2 ? .5 : 0); if (d < bd && (!seen || seen(n))) { bd = d; best = n; } } return best; }
  // time from any of the sources to everywhere (back: from everywhere to a source). ok(node, time) may forbid places.
  // seed makes different minds prefer different ways
  field(src, out, { back = false, max = 40, prev = null, seed = 0, ok = null } = {}) {
    out.fill(1e9); prev?.fill(-1); let hn = 0; const hk = this.hk, hv = this.hv, push = (k, v) => { if (hn >= 8191) return; let i = hn++; while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; };
    for (const s of src) if (s >= 0) { out[s] = 0; push(0, s); }
    while (hn) { const d = hk[0], u = hv[0]; hn--; if (hn > 0) { const k = hk[hn], v = hv[hn]; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= hn) break; if (c + 1 < hn && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = k; hv[i] = v; } if (d > out[u] + 1e-6) continue; if (d > max) break;
      const a = back ? this.rf[u] : this.first[u], b = back ? this.rf[u + 1] : this.first[u + 1]; for (let q = a; q < b; q++) { const e = back ? this.re[q] : q, v = back ? this.from[e] : this.to[e], w = this.cost[e] + this.bad[e] + (seed ? ((e * 7919 + seed * 104729) % 97) / 97 * .5 * this.cost[e] : 0), c = d + w; if (c < out[v] - 1e-6 && (!ok || ok(v, c))) { out[v] = c; if (prev) prev[v] = e; push(c, v); } } }
    return out; }
  // links that turned out badly are avoided for a while
  tick(dt) { for (let i = 0; i < this.m; i++) if (this.bad[i] > 0) this.bad[i] = Math.max(0, this.bad[i] - dt * .15); }
}
