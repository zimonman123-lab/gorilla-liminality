// Flat-screen only: turns the clean HDR frame into something a camera saw: bloom, exposure that takes a moment, lens, grain.
// Headsets never run this; they get tone mapping and grain inside the material instead.
import * as THREE from 'three';

const VS = `out vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
const H = `precision highp float; in vec2 v; out vec4 o;`;
const mk = (fs, u) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: H + fs, uniforms: u, depthTest: false, depthWrite: false });
const val = x => ({ value: x });

export class Post {
  constructor(r) {
    this.r = r; this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    this.look = { tape: 1, bloom: .055, smear: .5, lens: 1, noise: 1, fade: 1, sat: 1, key: .165, minE: .35, maxE: 4.5, contrast: 1, tint: new THREE.Color(1, 1, 1) };
    // one broken pixel in the frame must not get into the glow or the exposure, which would carry it over the whole picture. in min and max the constant goes first, so that "not a number" loses
    this.down = mk(`uniform sampler2D t; uniform vec2 p; uniform int first;
      vec3 s(vec2 d){ vec3 c = min(vec3(40.), max(vec3(0.), texture(t, v + d * p).rgb)); if (first == 1) c /= 1. + max(c.r, max(c.g, c.b)) * .08; return c; }
      void main(){ vec3 c = s(vec2(0.)) * .125 + (s(vec2(-1,-1)) + s(vec2(1,-1)) + s(vec2(-1,1)) + s(vec2(1,1))) * .125 + (s(vec2(-2,0)) + s(vec2(2,0)) + s(vec2(0,-2)) + s(vec2(0,2))) * .0625 + (s(vec2(-2,-2)) + s(vec2(2,-2)) + s(vec2(-2,2)) + s(vec2(2,2))) * .03125; o = vec4(c, 1.); }`, { t: val(null), p: val(new THREE.Vector2()), first: val(0) });
    this.up = mk(`uniform sampler2D t, b; uniform vec2 p; uniform float k; void main(){ vec3 c = texture(t, v).rgb * 4.; for (int i = 0; i < 4; i++) { vec2 d = vec2(i < 2 ? -1. : 1., (i & 1) == 0 ? -1. : 1.); c += texture(t, v + d * p).rgb * 1.; c += texture(t, v + (i < 2 ? vec2(d.y, 0.) : vec2(0., d.y)) * p).rgb * 2.; } o = vec4(texture(b, v).rgb + c / 16. * k, 1.); }`, { t: val(null), b: val(null), p: val(new THREE.Vector2()), k: val(1) });
    this.expo = mk(`uniform sampler2D t, prev; uniform float dt, key, lo, hi; uniform int snap; void main(){ float s = 0., w = 0.; for (int y = 0; y < 6; y++) for (int x = 0; x < 8; x++) { vec2 q = (vec2(x, y) + .5) / vec2(8., 6.); float g = exp(-3. * dot(q - .5, q - .5)); s += log(max(dot(min(vec3(6.), max(vec3(0.), texture(t, q).rgb)), vec3(.2126, .7152, .0722)), 1e-3)) * g; w += g; }
      float e = clamp(key / exp(s / w), lo, hi), p = min(hi, max(lo, texture(prev, vec2(.5)).r)); o = vec4(snap == 1 ? e : mix(p, e, 1. - exp(-dt * (e < p ? 3.2 : 1.1))), 0., 0., 1.); }`, { t: val(null), prev: val(null), dt: val(.016), key: val(.2), lo: val(.3), hi: val(4), snap: val(1) });
    this.tone = mk(`uniform sampler2D t, b, e, sm; uniform float bloom, lens, asp, smear, contrast; uniform vec3 tint;
      vec3 aces(vec3 c){ c = mat3(.59719,.07600,.02840, .35458,.90834,.13383, .04823,.01566,.83777) * c; c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081); return clamp(mat3(1.60475,-.10208,-.00327, -.53108,1.10813,-.07276, -.07367,-.00605,1.07602) * c, 0., 1.); }
      vec2 L(vec2 q, float k){ vec2 d = (q - .5) * vec2(asp, 1.); float r = dot(d, d); d *= (1. + r * k * lens) / (1. + .25 * (asp * asp + 1.) * .169 * lens); return d / vec2(asp, 1.) + .5; }      // the corners stay corners
      void main(){ vec2 a = L(v, .157), g = L(v, .163), bl = L(v, .169); vec3 c = min(vec3(99.), max(vec3(0.), vec3(texture(t, a).r, texture(t, g).g, texture(t, bl).b))); vec3 bb = texture(b, g).rgb; c = mix(c, bb, bloom); c += max(texture(sm, vec2(g.x, .5)).rgb - 1.1, 0.) * smear * .012;
        c *= texture(e, vec2(.5)).r * tint; vec2 q = (v - .5) * vec2(1.05, 1.15); float vg = 1. - dot(q, q) * .62 * lens; c = aces(c * vg * 1.35); c = clamp((c - .5) * contrast + .5, 0., 1.); o = vec4(mix(c * 12.92, 1.055 * pow(max(c, vec3(.0031308)), vec3(1. / 2.4)) - .055, step(.0031308, c)), 1.); }`,
      { t: val(null), b: val(null), e: val(null), sm: val(null), bloom: val(.05), lens: val(1), asp: val(1.7), smear: val(0), contrast: val(1), tint: val(new THREE.Color(1, 1, 1)) });
    this.tape = mk(`uniform sampler2D t, prev; uniform vec2 res; uniform float time, tape, noise, fade, sat;
      float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float n1(float x){ float i = floor(x), f = fract(x); return mix(h(vec2(i, 7.)), h(vec2(i + 1., 7.)), f * f * (3. - 2. * f)); }
      vec3 yiq(vec3 c){ return vec3(dot(c, vec3(.299, .587, .114)), dot(c, vec3(.5957, -.2745, -.3213)), dot(c, vec3(.2115, -.5226, .3111))); }
      vec3 rgb(vec3 c){ return vec3(c.x + .9563 * c.y + .6210 * c.z, c.x - .2721 * c.y - .6474 * c.z, c.x - 1.1070 * c.y + 1.7046 * c.z); }
      vec3 S(vec2 q){ return texture(t, q).rgb; }
      void main(){ vec2 q = v; float fr = floor(time * 30.); float line = floor(v.y * 480.); vec2 px = 1. / res;
        q.x += (h(vec2(line, fr)) - .5) * .0006 * tape; q.x += (n1(v.y * 5. + time * 1.7) - .5) * .0011 * tape;
        float hs = smoothstep(.018, .0, v.y) * tape; q.x += hs * (.03 + .05 * h(vec2(line, fr)));                                  // head switching noise at the bottom edge
        float w = max(px.x, 1. / 760.) * tape + px.x * (1. - tape);
        vec3 c0 = yiq(S(q)), cm = yiq(S(q - vec2(w, 0.))), cp = yiq(S(q + vec2(w, 0.))), c2 = yiq(S(q - vec2(w * 2.2, 0.))), c3 = yiq(S(q + vec2(w * 2.2, 0.)));
        float y = c0.x * .5 + (cm.x + cp.x) * .25; y = mix(c0.x, y + (y - (c2.x + c3.x) * .5) * .42, tape);                      // band-limited luma with the edge ringing cheap cameras add
        vec2 ch = c0.yz; if (tape > 0.) { ch = vec2(0.); float s = 0.; for (int i = -4; i <= 4; i++) { float k = exp(-float(i * i) / 9.); ch += yiq(S(q + vec2((float(i) - 1.2) * w * 2.3, 0.))).yz * k; s += k; } ch = mix(c0.yz, ch / s, tape); }
        vec3 c = rgb(vec3(y, ch * sat * mix(1., .93, tape)));
        float lum = clamp(y, 0., 1.); vec2 gp = floor(v * res / max(1., res.y / 620.)); float nn = h(gp + fract(time) * 719.) - .5, nb = h(floor(gp / 2.) + fract(time * 1.3) * 531.) - .5, nr = h(floor(gp / vec2(5., 2.)) + fract(time * 1.7) * 331.) - .5;
        c += (nn * .060 + nb * .034) * noise * (1.12 - lum * .85); c += vec3(nr, 0., -nr) * .030 * noise * (1.1 - lum);
        c *= 1. - .020 * tape * (.5 + .5 * sin(v.y * 480. * 6.28318)); c += tape * .012;
        float drop = step(.99994, h(vec2(line * 1.7, fr * .73))) * step(h(vec2(floor(v.x * 9.), line + fr)), .4); c = mix(c, vec3(.95), drop * tape * .5);
        c = mix(c, vec3(h(gp + fr)), hs * .5);
        vec3 pv = texture(prev, v).rgb; c = mix(c, max(c, pv * .93), .22 * tape); o = vec4(clamp(c, 0., 1.) * fade, 1.); }`,
      { t: val(null), prev: val(null), res: val(new THREE.Vector2()), time: val(0), tape: val(1), noise: val(1), fade: val(1), sat: val(1) });
    this.copy = mk(`uniform sampler2D t; void main(){ o = texture(t, v); }`, { t: val(null) });
    this.row = mk(`uniform sampler2D t; void main(){ vec3 c = vec3(0.); for (int i = 0; i < 12; i++) c += texture(t, vec2(v.x, (float(i) + .5) / 12.)).rgb; o = vec4(c / 3., 1.); }`, { t: val(null) });
    const f = (w, h, type = THREE.HalfFloatType, o = {}) => new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o }); this.f = f;
    this.e = [f(1, 1), f(1, 1)]; this.snap = 2; this.w = 0;
  }
  setSize(w, h, samples = 4) {
    if (this.w === w && this.h === h && this.samples === samples) return; this.w = w; this.h = h; this.samples = samples; for (const t of this.all || []) t.dispose(); const f = this.f;
    this.main = f(w, h, THREE.HalfFloatType, { depthBuffer: true, samples }); this.b = []; let x = w, y = h; for (let i = 0; i < 6; i++) { x = Math.max(2, x >> 1); y = Math.max(2, y >> 1); this.b.push([f(x, y), f(x, y)]); }
    this.ldr = f(w, h, THREE.UnsignedByteType); this.pv = [f(w, h, THREE.UnsignedByteType), f(w, h, THREE.UnsignedByteType)]; this.sm = f(Math.max(2, w >> 3), 1); this.all = [this.main, ...this.b.flat(), this.ldr, ...this.pv, this.sm]; this.snap = 2;
  }
  // which point of the straight picture the lens shows at this point of the screen, both 0 to 1
  at(x, y) { const a = this.w / this.h, k = this.look.lens, dx = (x - .5) * a, dy = y - .5, f = (1 + (dx * dx + dy * dy) * .163 * k) / (1 + .25 * (a * a + 1) * .169 * k); return [dx * f / a + .5, dy * f + .5]; }
  pass(m, to) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }
  render(scene, cam, dt, time) {
    const r = this.r, L = this.look, ac = r.autoClear; r.setRenderTarget(this.main); r.render(scene, cam); let src = this.main.texture, w = this.w, h = this.h; r.autoClear = false; const D = this.down.uniforms, Up = this.up.uniforms;
    this.b.forEach(([a], i) => { D.t.value = src; D.p.value.set(1 / w, 1 / h); D.first.value = i ? 0 : 1; this.pass(this.down, a); src = a.texture; w = a.width; h = a.height; });
    let acc = this.b[5][0]; for (let i = 4; i >= 0; i--) { Up.t.value = acc.texture; Up.b.value = this.b[i][0].texture; Up.p.value.set(1 / acc.width, 1 / acc.height); Up.k.value = 1; this.pass(this.up, this.b[i][1]); acc = this.b[i][1]; }
    const E = this.expo.uniforms; E.t.value = this.b[3][0].texture; E.prev.value = this.e[0].texture; E.dt.value = dt; E.key.value = L.key; E.lo.value = L.minE; E.hi.value = L.maxE; E.snap.value = this.snap > 0 ? 1 : 0; this.snap--; this.pass(this.expo, this.e[1]); this.e.reverse();
    this.row.uniforms.t.value = this.b[1][0].texture; this.pass(this.row, this.sm);
    const T = this.tone.uniforms; T.t.value = this.main.texture; T.b.value = acc.texture; T.e.value = this.e[0].texture; T.sm.value = this.sm.texture; T.bloom.value = L.bloom / 5; T.lens.value = L.lens; T.asp.value = this.w / this.h; T.smear.value = L.smear * L.tape; T.contrast.value = L.contrast; T.tint.value.copy(L.tint); this.pass(this.tone, this.ldr);
    const P = this.tape.uniforms; P.t.value = this.ldr.texture; P.prev.value = this.pv[0].texture; P.res.value.set(this.w, this.h); P.time.value = time % 600; for (const k of ['tape', 'noise', 'fade', 'sat']) P[k].value = L[k]; this.pass(this.tape, this.pv[1]); this.pv.reverse();
    this.copy.uniforms.t.value = this.pv[0].texture; this.pass(this.copy, null); r.autoClear = ac;
  }
}
