// One small shader family for everything in the world.
// Light comes from path-traced lightmaps (or per-vertex bakes), a light-direction map gives the
// baked light something to do with normal maps, and glossy things get box-projected reflections.
import * as THREE from 'three';

export const U = {                       // shared by every material
  uTime: { value: 0 }, uOut: { value: 0 }, uExp: { value: 1 }, uGrain: { value: .03 },
  uFogC: { value: new THREE.Color(0, 0, 0) }, uFogD: { value: 0 }, uFogH: { value: new THREE.Vector4(0, 0, 0, 0) }, // floor y, falloff, density, -
  uLampP: { value: new THREE.Vector3() }, uLampD: { value: new THREE.Vector3(0, 0, -1) }, uLampC: { value: new THREE.Color(0, 0, 0) }, uLampA: { value: new THREE.Vector2(.80, .95) },
  uG: { value: new THREE.Vector4(1, 1, 1, 1) },            // light group intensity
  uAll: { value: 1 }, uEmis: { value: 9 }, uVig: { value: 0 }, uRes: { value: new THREE.Vector3(1, 1, 1e9) }, uEye: { value: [0, 1].map(() => new THREE.Vector4(1, 1, 0, 0)) }, uSat: { value: 1 }, uTint: { value: new THREE.Color(1, 1, 1) }, uFade: { value: 1 },
  uWater: { value: new THREE.Vector4(-999, 0, 0, 0) }, uWaterC: { value: new THREE.Color(.05, .30, .32) }, uWaterA: { value: new THREE.Vector3(.45, .10, .085) }, tCaus: { value: null }, uCaus: { value: 0 }, uDrop: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -99, 0)) },
  uGlow: { value: Array.from({ length: 3 }, () => new THREE.Vector4(0, -99, 0, 0)) },   // whoever is it lights up the room: xyz, strength
  uWall: { value: Array.from({ length: 12 }, () => new THREE.Vector4(9, 9, 9, 9)) },    // how far each glow reaches before a wall, in 16 directions
  uGlowC: { value: new THREE.Color(1, .085, .030) }, uGlowK: { value: Array.from({ length: 3 }, () => new THREE.Color(1, .085, .030)) },      // red, and what each of the three is right now
};

export const COMMON = /* glsl */`
precision highp float; precision highp int;
uniform float uTime, uExp, uGrain, uFogD, uVig, uAll, uEmis, uSat, uFade, uCaus; uniform int uOut; uniform vec3 uFogC, uLampP, uLampD, uLampC, uWaterC, uWaterA, uTint; uniform vec2 uLampA; uniform vec3 uRes; uniform vec4 uEye[2]; uniform vec4 uG, uFogH, uWater, uGlow[3], uWall[12]; uniform vec3 uGlowK[3];
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 aces(vec3 v){
  v = mat3(.59719,.07600,.02840, .35458,.90834,.13383, .04823,.01566,.83777) * v;
  v = (v * (v + .0245786) - .000090537) / (v * (.983729 * v + .4329510) + .238081);
  return clamp(mat3(1.60475,-.10208,-.00327, -.53108,1.10813,-.07276, -.07367,-.00605,1.07602) * v, 0., 1.); }
vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, vec3(.0031308)), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
vec3 fogIt(vec3 c, vec3 P, vec3 cam){
  vec3 d = P - cam; float L = length(d);
  if (cam.y < uWater.x) {                                   // looking through water
    float path = L; if (P.y > uWater.x) path = L * (uWater.x - cam.y) / max(P.y - cam.y, 1e-3);
    c = mix(uWaterC, c, exp(-path * uWaterA));
  } else if (P.y < uWater.x) { float path = L * (uWater.x - P.y) / max(cam.y - P.y, 1e-3); c = mix(uWaterC, c, exp(-path * uWaterA)); }
  float f = L * uFogD;
  if (uFogH.z > 0.) { float a = cam.y - uFogH.x, b = P.y - uFogH.x, k = uFogH.y, t = (b - a) * k; f += uFogH.z * L * (abs(t) > 1e-3 ? (exp(-max(a, 0.) * k) - exp(-max(b, 0.) * k)) / t : exp(-max(a, 0.) * k)); }
  return mix(uFogC, c, exp(-f)); }
float wallAt(int i, float a){ int k = int(a) & 15; return uWall[i * 4 + (k >> 2)][k & 3]; }
vec3 glowAt(vec3 P, vec3 N, float wrap){                      // red light from anyone who is it, and whatever light a monster carries
  vec3 s = vec3(0.);
  for (int i = 0; i < 3; i++) { vec4 g = uGlow[i]; if (g.w <= 0.) continue; vec3 l = g.xyz - P; float d2 = dot(l, l); if (d2 > 42.) continue; l /= sqrt(d2 + 1e-4); float f = 1. - d2 / 42., nl = max((dot(N, l) + wrap) / (1. + wrap), 0.); if (nl <= 0.) continue;
    float a = (atan(P.z - g.z, P.x - g.x) / 6.2831853 + 1.) * 16., k = fract(a), w = mix(wallAt(i, floor(a)), wallAt(i, floor(a) + 1.), k), h = length(P.xz - g.xz); s += uGlowK[i] * g.w * nl * f * f / (d2 + .30) * smoothstep(w + .75, w + .25, h); }
  return s; }
vec4 finish(vec3 c){
  // along the edge of a thin shape a chip can guess a colour that is below nothing or without end, and one such pixel can put out a whole picture.
  // the constant goes first: then even one that is not a number comes out as black
  c = min(vec3(64.), max(vec3(0.), c * uTint * uAll));
  if (uOut == 0) return vec4(c, 1.);
  c = aces(c * uExp * 1.35);
  c = toSRGB(c); float l = dot(c, vec3(.299, .587, .114)); c = mix(vec3(l), c, uSat);
  c += (hash(gl_FragCoord.xy + fract(uTime * 7.13) * 911.) - .5) * uGrain * (1.15 - l);
  // the comfort shade is a hole straight ahead, and the same hole for both eyes. their lenses are lopsided in opposite ways, so it is measured in directions, not across the picture
  if (uVig > .003) { bool R = gl_FragCoord.x > uRes.z; vec4 e = R ? uEye[1] : uEye[0]; float r = length((vec2(gl_FragCoord.x - (R ? uRes.z : 0.), gl_FragCoord.y) / uRes.xy * 2. - 1. + e.zw) / e.xy); c *= 1. - smoothstep(1.25 - uVig * .95, 1.5 - uVig * .95, r) * min(1., uVig * 7.); }
  return vec4(c * uFade, 1.); }
`;

const VERT = /* glsl */`
in vec4 tan; in vec2 lmuv; in vec3 tint; in vec3 vl; in vec3 vl1;
uniform vec4 uG; uniform float uRV, uTime, uWind; uniform vec3 uAmb[6];
out vec3 vP, vN, vT; centroid out vec3 vC, vL; out vec2 vUv; centroid out vec2 vUv1;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.);
#ifdef LEAF
  w.xyz += vec3(sin(uTime * 1.3 + w.x * 1.7 + w.z), .4 * sin(uTime * 1.7 + w.z * 2.1), cos(uTime * 1.1 + w.z * 1.3 + w.y)) * uWind;
#endif
  vP = w.xyz; vUv = vec2(uv.x, -uv.y); vC = tint * tint;
  mat3 m = mat3(modelMatrix); vN = normalize(m * normal); vT = m * tan.xyz;
#ifdef DYN
  vL = vec3(0.);
#else
  vL = vl * vl * uRV + vl1 * vl1 * uRV * uG.x;
#endif
  vUv1 = lmuv; gl_Position = projectionMatrix * viewMatrix * w; }
`;
const FRAG = /* glsl */`
${COMMON}
in vec3 vP, vN, vT; centroid in vec3 vC, vL; in vec2 vUv; centroid in vec2 vUv1; out vec4 o;
uniform sampler2D tA, tN, tLM, tG, tDir, tCaus; uniform samplerCube tEnv; uniform vec3 uAmb[6]; uniform vec3 uBoxLo, uBoxHi, uBoxC;
uniform float uR, uRG, uNS, uGloss, uSpec, uEnvK, uMetal, uOpac; uniform vec2 uRough;
const vec3 B0 = vec3(.816497, 0., .577350), B1 = vec3(-.408248, .707107, .577350), B2 = vec3(-.408248, -.707107, .577350);
void main(){
  vec4 ta = texture(tA, vUv);
#ifdef LEAF
  float al = ta.a * (1. + max(0., log2(max(length(dFdx(vUv)), length(dFdy(vUv))) * 1024.)) * .22); al = (al - .5) / max(fwidth(al), 1e-3) + .5; if (al < .15) discard;
#endif
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 T = normalize(vT - N * dot(N, vT)), B = cross(N, T);
  vec4 nr = texture(tN, vUv); vec3 n; n.xy = (nr.xy * 2. - 1.) * uNS; n.z = sqrt(max(1. - dot(n.xy, n.xy), .05)); float rough = clamp(nr.z * uRough.x + uRough.y, .04, 1.);
  vec3 alb = ta.rgb * vC; vec3 V = normalize(cameraPosition - vP); vec3 Nw = normalize(T * n.x + B * n.y + N * n.z); float NoV = max(dot(Nw, V), .02);
  vec3 E, spec = vec3(0.); float F0 = mix(.04, .9, uMetal);
#ifdef LM
  vec3 e = texture(tLM, vUv1).rgb; E = e * e * uR;
  #ifdef GRP
    vec3 g = texture(tG, vUv1).rgb; E += g * g * uRG * uG.x;
  #endif
  #ifdef DIR
    vec3 r = texture(tDir, vUv1).rgb * 2.; vec3 w = max(vec3(dot(n, B0), dot(n, B1), dot(n, B2)), 0.); w *= w; E *= dot(w, r);
    vec3 r2 = r * r; vec3 L = normalize(B0 * r2.x + B1 * r2.y + B2 * r2.z); vec3 v = vec3(dot(V, T), dot(V, B), dot(V, N)); vec3 h = normalize(v + L);
    float a = max(rough, .30); a *= a; float nh = max(dot(n, h), 0.), d = nh * nh * (a * a - 1.) + 1.; float D = a * a / (3.14159 * d * d); float fr = F0 + (1. - F0) * pow(1. - max(dot(v, h), 0.), 5.);
    spec += E * D * fr * .25 / max(dot(L, h) * dot(L, h) * (a + .5), .1) * uSpec;
  #endif
#else
  #ifdef DYN
    vec3 q = Nw * Nw; E = q.x * uAmb[Nw.x > 0. ? 0 : 1] + q.y * uAmb[Nw.y > 0. ? 2 : 3] + q.z * uAmb[Nw.z > 0. ? 4 : 5];
  #else
    E = vL * (1. + .35 * dot(n.xy, vec2(.3, .8)));
  #endif
#endif
#ifdef CAUS
  if (vP.y < uWater.x + 5.) {
    vec2 cu = (vP.xz + vP.y * vec2(.55, .35)) * .30; float t = uTime * .045; vec3 c1 = texture(tCaus, cu + vec2(t, t * .7)).rgb, c2 = texture(tCaus, cu * 1.31 + vec2(-t * .8, t * .5) + .37).rgb; vec3 cc = min(c1, c2);
    float under = step(vP.y, uWater.x), dep = uWater.x - vP.y; float k = mix(.30 * exp(dep * .55) * smoothstep(.1, -.6, N.y - .2), exp(-dep * .22) * (.35 + .65 * max(N.y, 0.)), under);
    E += cc * k * uCaus * (E + .06);
  }
#endif
  vec3 dif = alb * E * (1. - uMetal);
#ifdef ENV
  vec3 R = reflect(-V, Nw); vec3 a1 = (uBoxHi - vP) / R, b1 = (uBoxLo - vP) / R, m1 = max(a1, b1); float tt = min(min(m1.x, m1.y), m1.z); vec3 Rb = vP + R * max(tt, 0.) - uBoxC;
  vec3 env = textureLod(tEnv, Rb, rough * 6.5).rgb; vec3 F = mix(vec3(F0), alb, uMetal); F += (max(vec3(1. - rough), F) - F) * pow(1. - NoV, 5.);
  spec += env * F * uEnvK;
#endif
  vec3 c = dif + spec + alb * (1. - uMetal * .7) * glowAt(vP, Nw, 0.);
  if (uLampC.r > 0.) {                                      // the light on the camera
    vec3 l = uLampP - vP; float d2 = dot(l, l); l /= sqrt(d2); float nl = max(dot(Nw, l), 0.); float cone = smoothstep(uLampA.x, uLampA.y, dot(-l, uLampD)); cone = cone * cone * .92 + .08 * smoothstep(.2, .9, dot(-l, uLampD));
    vec3 h = normalize(l + V); float a = max(rough * rough, .02), nh = max(dot(Nw, h), 0.), d = nh * nh * (a * a - 1.) + 1.; float D = a * a / (3.14159 * d * d);
    c += uLampC * cone / (d2 + .35) * nl * (alb + D * F0 * .25 / max(a + .1, .15));
  }
  o = finish(fogIt(c, vP, cameraPosition));
#ifdef LEAF
  o.a = clamp(al, 0., 1.);
#endif
#ifdef BLEND
  o.a = ta.a * uOpac;
#endif
}
`;
const FRAG_EMIS = /* glsl */`
${COMMON}
in vec3 vP, vN, vT; centroid in vec3 vC, vL; in vec2 vUv; centroid in vec2 vUv1; out vec4 o; uniform sampler2D tA; uniform float uGrp;
void main(){ vec3 t = texture(tA, vUv).rgb; float k = uGrp > .5 ? uG.x : 1.; vec3 V = normalize(cameraPosition - vP); float nv = abs(dot(V, normalize(vN)));
  vec3 c = t * vC * uEmis * k * mix(.45, 1., smoothstep(.02, .5, nv)) + (t * .35 + .4) * vL * .8 + t * .3 * glowAt(vP, normalize(vN), .4); o = finish(fogIt(c, vP, cameraPosition)); }
`;
let white, flat;
export function defaults() {
  if (!white) {
    white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
    flat = new THREE.DataTexture(new Uint8Array([128, 128, 160, 255]), 1, 1); flat.needsUpdate = true;
  } return { white, flat }; }

export function baked(o) {
  const { white, flat } = defaults(); const d = {};
  if (o.lm) d.LM = 1; if (o.grp) d.GRP = 1; if (o.dir) d.DIR = 1; if (o.env) d.ENV = 1; if (o.dyn) d.DYN = 1; if (o.caus) d.CAUS = 1; if (o.leaf) d.LEAF = 1; if (o.blend) d.BLEND = 1;
  const u = { ...U, tA: { value: o.albedo || white }, tN: { value: o.normal || flat }, tLM: { value: o.lm || null }, tG: { value: o.grp || null }, tDir: { value: o.dir || null }, tEnv: { value: o.env || null },
    uR: { value: o.range || 1 }, uRG: { value: o.rangeG || 1 }, uRV: { value: o.rangeV || 8 }, uNS: { value: o.normalScale ?? 1 }, uSpec: { value: o.spec ?? 1 }, uEnvK: { value: o.envK ?? 1 }, uMetal: { value: o.metal || 0 },
    uRough: { value: new THREE.Vector2(o.roughMul ?? 1, o.roughAdd ?? 0) }, uGloss: { value: 0 }, uOpac: { value: o.opacity ?? 1 }, uWind: { value: o.wind ?? .010 }, uAmb: { value: o.amb || Array.from({ length: 6 }, () => new THREE.Vector3(.5, .5, .5)) },
    uBoxLo: { value: new THREE.Vector3(...(o.box?.lo || [-5, 0, -5])) }, uBoxHi: { value: new THREE.Vector3(...(o.box?.hi || [5, 3, 5])) }, uBoxC: { value: new THREE.Vector3(...(o.box?.c || [0, 1.5, 0])) } };
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: u, defines: d, side: o.side ?? (o.leaf ? THREE.DoubleSide : THREE.FrontSide), alphaToCoverage: !!o.leaf, transparent: !!o.blend, depthWrite: !o.blend, polygonOffset: !!o.blend, polygonOffsetFactor: -1.5, polygonOffsetUnits: -2 });
}
export function emissive(tex, grp) {
  const { white } = defaults();
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG_EMIS, side: THREE.DoubleSide, uniforms: { ...U, tA: { value: tex || white }, uGrp: { value: grp ? 1 : 0 }, uRV: { value: 8 }, uAmb: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) } } });
}

// Water. The floor underneath already looks like it is under water; this sheet only adds what the surface does.
export function water(o) {
  const v = `out vec3 vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
  const f = COMMON + `in vec3 vP; out vec4 o; uniform sampler2D tW; uniform samplerCube tEnv; uniform vec3 uBoxLo, uBoxHi, uBoxC, uDeep; uniform vec4 uDrop[8]; uniform float uChop, uHasEnv;
  void main(){
    vec3 V = cameraPosition - vP; float L = length(V); V /= L; vec2 p = vP.xz; float t = uTime;
    vec2 a = texture(tW, p * .19 + vec2(t * .013, t * .009)).rg - .5, b = texture(tW, p * .43 + vec2(-t * .021, t * .017)).rg - .5; vec2 g = (a * .9 + b * .6) * uChop;
    for (int i = 0; i < 8; i++) { vec4 d = uDrop[i]; float age = t - d.z; if (age > 0. && age < 5.) { vec2 q = p - d.xy; float r = length(q) + 1e-3, w = r - age * 1.15; g += q / r * sin(w * 15.) * exp(-w * w * 9.) * d.w * exp(-age * .9) / (1. + r * .6); } }
    vec3 N = normalize(vec3(g.x, 1., g.y)); bool under = cameraPosition.y < vP.y; vec3 c; float al;
    if (!under) { float nv = max(dot(N, V), .02), F = .02 + .98 * pow(1. - nv, 5.); vec3 R = reflect(-V, N); R.y = abs(R.y); vec3 a1 = (uBoxHi - vP) / R, b1 = (uBoxLo - vP) / R, m1 = max(a1, b1); vec3 Rb = vP + R * max(min(min(m1.x, m1.y), m1.z), 0.) - uBoxC; vec3 e = uHasEnv > .5 ? textureLod(tEnv, Rb, .6 + min(L * .05, 1.5)).rgb : uDeep * 3.; c = e * F + uDeep * .06 * (1. - F); al = clamp(F + .06, 0., 1.); }
    else { float nv = abs(dot(N, V)), win = smoothstep(.60, .74, nv); vec3 R = reflect(-V, -N); vec3 e = uWaterC * (1.1 + .5 * dot(g, vec2(1.7, 1.1))); c = mix(e * exp(-L * .02), uWaterC * .5, win) ; al = mix(.96, .16, win); c *= al; }
    vec3 k = fogIt(c / max(al, .01), vP, cameraPosition); o = finish(k); o = vec4(o.rgb * al, al); }`;
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: v, fragmentShader: f, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...U, tW: { value: o.normal }, tEnv: { value: o.env || null }, uHasEnv: { value: o.env ? 1 : 0 }, uBoxLo: { value: new THREE.Vector3(...o.box.lo) }, uBoxHi: { value: new THREE.Vector3(...o.box.hi) }, uBoxC: { value: new THREE.Vector3(...o.box.c) }, uDeep: { value: new THREE.Color(...(o.deep || [.03, .16, .17])) }, uChop: { value: o.chop ?? .22 } } });
}
// soft dark spot under hands and bodies
export function shadowMat() { return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, uniforms: { uA: { value: .5 } }, vertexShader: `in float ia; out vec2 q; out float a; void main(){ q = uv * 2. - 1.; a = ia; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }`, fragmentShader: `precision highp float; in vec2 q; in float a; out vec4 o; void main(){ float r = dot(q, q); if (r > 1.) discard; float k = (1. - r); o = vec4(0., 0., 0., k * k * a); }` }); }
