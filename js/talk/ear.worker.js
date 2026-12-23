// Off to one side: notices when you talk and turns it into words. It all happens on this device; nothing you say is sent anywhere.
import * as ort from '../../lib/ort/ort.js';
import { unpack } from './unpack.js';
import { HINTS } from './hints.js';
const at = f => new URL(f, import.meta.url).href, SR = 16000; ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = { mjs: at('../../lib/ort/ort-wasm.js'), wasm: at('../../lib/ort/ort-wasm.wasm') };
const grab = async f => { const r = await fetch(at('../../assets/ear/' + f)); if (!r.ok) throw new Error(f + ' ' + r.status); return r; };
let S = null, D = null, K = [];
async function load() { const [a, b, c] = await Promise.all([grab('ear.bin').then(r => r.arrayBuffer()), grab('talking.bin').then(r => r.arrayBuffer()), grab('tokens.txt').then(r => r.text())]), o = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }; K = c.split('\n').filter(Boolean).map(l => l.slice(0, l.lastIndexOf(' '))); learn(); S = await ort.InferenceSession.create(unpack(a), o); D = await ort.InferenceSession.create(new Uint8Array(b), o); const x = Float32Array.from({ length: SR * 2 }, () => Math.random() * .01); await words(x); const t = performance.now(); await words(x); return (performance.now() - t) / 2000; }

// ---------------------------------------------------------------- sound to picture: 80 bands, a hundred times a second
const N = 512, B = 80, HN = Float64Array.from({ length: 400 }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / 399)), CS = Float64Array.from({ length: N / 2 }, (_, i) => Math.cos(2 * Math.PI * i / N)), SN = Float64Array.from({ length: N / 2 }, (_, i) => -Math.sin(2 * Math.PI * i / N)), RV = Uint16Array.from({ length: N }, (_, i) => { let r = 0; for (let b = 0; b < 9; b++) r |= (i >> b & 1) << 8 - b; return r; }), re = new Float64Array(N), im = new Float64Array(N);
const MEL = (() => { const L = Math.log(6.4) / 27, hz = m => m < 15 ? m * 200 / 3 : 1000 * Math.exp((m - 15) * L), top = 15 + Math.log(SR / 2000) / L, p = Array.from({ length: B + 2 }, (_, i) => hz(top * i / (B + 1))), W = []; for (let i = 0; i < B; i++) { const [a, b, c] = p.slice(i, i + 3), w = []; let s = -1; for (let k = 0; k <= N / 2; k++) { const f = k * SR / N, v = Math.max(0, Math.min((f - a) / (b - a), (c - f) / (c - b))) * 2 / (c - a); if (v > 0) { if (s < 0) s = k; w.push(v); } } W.push([Math.max(0, s), w]); } return W; })();
function fft() { for (let s = 2; s <= N; s <<= 1) { const h = s >> 1, st = N / s; for (let i = 0; i < N; i += s) for (let j = 0; j < h; j++) { const c = CS[j * st], d = SN[j * st], a = i + j, b = a + h, x = re[b] * c - im[b] * d, y = re[b] * d + im[b] * c; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; } } }
function picture(x) {
  const n = x.length, T = 1 + Math.floor(n / 160), F = new Float32Array(B * T), pw = new Float64Array(N / 2 + 1);
  for (let t = 0; t < T; t++) { re.fill(0); im.fill(0); for (let j = 0; j < 400; j++) { const k = t * 160 - 200 + j; if (k < 0 || k >= n) continue; re[RV[j + 56]] = (x[k] - (k ? .97 * x[k - 1] : 0)) * HN[j]; } fft(); for (let k = 0; k <= N / 2; k++) pw[k] = re[k] * re[k] + im[k] * im[k]; for (let b = 0; b < B; b++) { const [s, w] = MEL[b]; let v = 5.9604645e-8; for (let k = 0; k < w.length; k++) v += w[k] * pw[s + k]; F[b * T + t] = Math.log(v); } }
  for (let b = 0; b < B; b++) { let m = 0, v = 0; for (let t = 0; t < T; t++) m += F[b * T + t]; m /= T; for (let t = 0; t < T; t++) v += (F[b * T + t] - m) ** 2; v = Math.sqrt(v / Math.max(1, T - 1)) + 1e-5; for (let t = 0; t < T; t++) F[b * T + t] = (F[b * T + t] - m) / v; }
  return [F, T]; }
// picture to words, and how sure it is of them
async function words(x) { const [F, T] = picture(x), r = await S.run({ audio_signal: new ort.Tensor('float32', F, [1, B, T]), length: new ort.Tensor('int64', BigInt64Array.of(BigInt(T)), [1]) }), O = r[S.outputNames[0]], [, n, V] = O.dims, d = O.data; let s = '', l = -1, sure = 0, c = 0, all = 0; for (let t = 0; t < n; t++) { let b = 0, m = -1e9; for (let k = 0, o = t * V; k < V; k++) if (d[o + k] > m) { m = d[o + k]; b = k; } all += m; if (b !== l && b < V - 1) { s += K[b]; sure += m; c++; } l = b; } const raw = s.replace(/\u2581/g, ' ').replace(/<unk>/g, '').replace(/\s+/g, ' ').trim(); return { text: c && n < 115 && !KNOWN.has(raw) && fit(d, n, V, all) || raw, raw, sure: c ? Math.exp(sure / c) : 0 }; }

// ---------------------------------------------------------------- was it one of the things people always say?
// for each phrase, how much worse is the best way of having said it than the best way of having said anything. close enough, and that is what it was
let F = []; const KNOWN = new Set(HINTS), LIMIT = .95;
function learn() { const M = new Map(); K.forEach((t, i) => { if (i && i < K.length - 1 && !M.has(t)) M.set(t, i); }); const top = Math.max(...[...M.keys()].map(t => t.length)); F = HINTS.map(s => { const p = '\u2581' + s.replace(/ /g, '\u2581'), n = p.length, E = []; for (let i = 0; i < n; i++) for (let j = i + 1; j <= Math.min(n, i + top); j++) { const k = M.get(p.slice(i, j)); if (k !== undefined) E.push([i, j, k]); } return { s, n, E, len: Math.max(3, s.replace(/ /g, '').length) }; }); }
function fit(d, T, V, all) {
  const rest = new Float64Array(T + 1), Z = V - 1; for (let t = T - 1; t >= 0; t--) { let m = -1e9; for (let k = 0, o = t * V; k < V; k++) if (d[o + k] > m) m = d[o + k]; rest[t] = rest[t + 1] + m; } let best = '', bs = LIMIT;
  for (const h of F) { const { n, E, len } = h, c = E.length, X = new Float64Array(c).fill(-1e9), Y = new Float64Array(n + 1).fill(-1e9), S = new Float64Array(n + 1), least = all - bs * len; Y[0] = d[Z]; for (let e = 0; e < c; e++) if (!E[e][0]) X[e] = d[E[e][2]]; let lost = false;
    for (let t = 1; t < T; t++) { const o = t * V, z = d[o + Z]; S.set(Y); for (let e = 0; e < c; e++) if (X[e] > S[E[e][1]]) S[E[e][1]] = X[e]; let m = -1e9; for (let e = 0; e < c; e++) { const q = E[e], v = (X[e] > S[q[0]] ? X[e] : S[q[0]]) + d[o + q[2]]; X[e] = v; if (v > m) m = v; } for (let i = 0; i <= n; i++) { Y[i] = S[i] + z; if (Y[i] > m) m = Y[i]; } if (m + rest[t + 1] < least) { lost = true; break; } }
    if (lost) continue; let v = Y[n]; for (let e = 0; e < c; e++) if (E[e][1] === n && X[e] > v) v = X[e]; const g = (all - v) / len; if (g < bs) { bs = g; best = h.s; } }
  return best; }

// ---------------------------------------------------------------- is anybody talking?
let h = new Float32Array(128), c = new Float32Array(128); const calm = () => { h.fill(0); c.fill(0); };
async function voiced(x) { const r = await D.run({ x: new ort.Tensor('float32', x, [1, 512]), h: new ort.Tensor('float32', h, [2, 1, 64]), c: new ort.Tensor('float32', c, [2, 1, 64]) }); h = Float32Array.from(r.new_h.data); c = Float32Array.from(r.new_c.data); return r.prob.data[0]; }

// whatever rate the microphone runs at, down to sixteen thousand
let R = null; function rate(sr) { const k = sr / SR, H = Math.ceil(12 * Math.max(1, k)), f = Math.min(1, 1 / k) * .92; return R = { k, H, f, x: new Float32Array(H * 2), p: H }; }
function down(x) { const { k, H, f } = R, a = new Float32Array(R.x.length + x.length); a.set(R.x); a.set(x, R.x.length); const o = []; let p = R.p; for (; p + H < a.length; p += k) { const i = Math.floor(p); let s = 0; for (let j = i - H + 1; j <= i + H; j++) { const d = j - p, w = .5 + .5 * Math.cos(Math.PI * d / H); s += a[j] * w * (Math.abs(d) < 1e-6 ? f : Math.sin(Math.PI * d * f) / (Math.PI * d)); } o.push(s); } const cut = Math.max(0, Math.floor(p) - H); R.x = a.slice(cut); R.p = p - cut; return o; }

const PRE = 11, END = 17, ASK = 10; let open = false, held = false, buf = [], P = [], seg = [], on = false, yes = 0, no = 0, up = 0, early = null;      // in pieces of 32 thousandths of a second
const flat = L => { const o = new Float32Array(L.length * 512); L.forEach((q, i) => o.set(q, i * 512)); return o; };
async function piece(x) {
  if (held) { seg.push(x); if (seg.length > 440) seg.shift(); return; } if (!open) { P.push(x); if (P.length > PRE) P.shift(); return; }
  let e = 0; for (const v of x) e += v * v; e = Math.sqrt(e / 512); let p = 0; if (e > .0012 || on) p = await voiced(x); else calm();
  if (!on) { P.push(x); if (P.length > PRE) P.shift(); up = p > .55 ? up + 1 : 0; if (up >= 3) { on = true; seg = P.slice(); P = []; yes = up; no = 0; early = null; postMessage({ k: 'talk', on: true }); } return; }
  seg.push(x); if (p > .4) { yes++; no = 0; early = null; } else no++; const long = seg.length > 440;
  // guess that you have finished a little before being sure of it, so that the answer is ready sooner
  if (no === ASK && yes >= 6) early = await words(flat(seg)); if (no < END && !long) return; const s = seg, y = yes, w = early; on = false; seg = []; up = yes = 0; P = s.slice(-PRE); calm(); postMessage({ k: 'talk', on: false }); if (y < 6) return; const r = !long && w ? w : await words(flat(s)); if (r.text) postMessage({ k: 'said', ...r, sec: s.length * .032 }); }
async function sound(x) { for (const v of down(x)) buf.push(v); while (buf.length >= 512) await piece(Float32Array.from(buf.splice(0, 512))); }

let line = Promise.resolve(); const then = f => { line = line.then(f).catch(e => console.warn('ear', e)); };
onmessage = ({ data: m }) => then(async () => {
  try {
    if (m.k === 'load') postMessage({ n: m.n, speed: await load() });
    else if (m.k === 'mic') { rate(m.rate); buf = []; P = []; on = false; calm(); m.port.onmessage = ({ data }) => then(() => sound(data)); }
    else if (m.k === 'open') { open = m.on; on = false; up = 0; seg = []; calm(); }
    else if (m.k === 'hold') { if (m.on) { seg = on ? seg : P.slice(); on = false; held = true; postMessage({ n: m.n }); } else { held = false; const s = seg; seg = []; P = []; postMessage({ n: m.n, ...(s.length > 6 ? await words(flat(s)) : { text: '', sure: 0 }) }); } }
    else if (m.k === 'words') postMessage({ n: m.n, ...await words(m.x) });
  } catch (e) { postMessage({ n: m.n, err: String(e?.message || e) }); } });
