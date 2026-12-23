// The six places, and how you get from one to the next. Every one of them has a way out that is part of the building.
import * as THREE from 'three';
import { U } from './gfx/material.js';
import { endless, pane, gate, plate } from './bits.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0), Z = V(0, 0, 1), Q = (a, b) => new THREE.Quaternion().setFromAxisAngle(a, b); const { clamp } = THREE.MathUtils;
const rnd = (a, b) => a + Math.random() * (b - a);
// a tube that cannot make up its mind. people who asked for gentle lights get a slow swell instead
const flicker = g => { const t = g.time, n = Math.sin(t * 7.1) * Math.sin(t * 3.3 + 1) + Math.sin(t * 17.3) * .4; return g.set.flick ? n > .35 ? .04 : n > .20 ? .5 : 1 : .8 + .2 * Math.sin(t * 1.1); };
const inBox = (p, d) => p.x > d.lo[0] && p.x < d.hi[0] && p.y > d.lo[1] && p.y < d.hi[1] && p.z > d.lo[2] && p.z < d.hi[2];
export { inBox };
// a printed sign on a wall that says where a way out goes
const sign = (g, text, p, n, w = .9, o = {}) => g.decals.add(g.level, w, w * (o.k || .22), plate(text, { W: 512, H: Math.round(512 * (o.k || .22)), center: true, k: .62, ...o }), p, n, Y, { rough: .5, spec: .5 });

export const ORDER = ['lobby', 'pools', 'atrium', 'play', 'enclosure', 'forest'];
export const MAPS = {
  // ---------------------------------------------------------------- yellow rooms, a double-height hall, a flooded pit
  lobby: { n: 'Lobby', beast: 'flicker', floor: '1', about: 'Yellow rooms that keep going', level: 'lobby', dirty: 'fl', room: 'office', tones: { hum: .62 }, dust: .8, look: {}, start: V(6.5, 0, 34.2), face: V(8.5, 0, 29),
    // the round waits while you are still in the first room
    home: p => p.x > 1.9 && p.x < 11.1 && p.z > 28.9 && p.z < 38.2 && p.y < 3.2,
    ways: [{ lo: [43, -5, 37.2], hi: [50, -.6, 44.2], to: 'pools' }],
    async set(g) { const L = g.level; await g.sheet(43.2, 37.4, 49.8, 44, -.9, L.refl[2], L.envs?.[2]?.texture, { chop: .5 }); (await g.put('chair', 10.2, 0, 32.5, 4.4)).asleep = true; for (const [x, z, a] of [[24.5, 8.2, .6], [31.0, 19.4, 3.6], [15.4, 12.0, 1.2]]) await g.put('chair', x, 0, z, a); await g.put('sign', 43.6, 0, 36.6, .5); },
    step(g) { const e = g.eye; g.snd.room(e.x > 20.3 && e.x < 38 && e.z > 4 && e.z < 24 ? 'hall' : 'office'); if (e.x > 41 && e.z > 14) { const k = flicker(g); if (k < .3 && U.uG.value.x > .5) g.snd.play('tick', { p: V(46.2, 5, e.z + 4), v: .3 }); U.uG.value.x = k; } else U.uG.value.x = 1; } },

  // ---------------------------------------------------------------- white tile, warm water, no windows
  pools: { n: 'Pools', beast: 'floaty', mb: 1.8, floor: 'B2', about: 'White tile and warm water', level: 'pools', room: 'tile', tones: { pool: .55, hum: .1 }, dust: .35, look: { bloom: .07 }, start: V(0, 11.5, 0), face: V(0, 0, -10), drop: true,
    ways: [{ lo: [18.4, -16, -29], hi: [24.8, -11, -12], to: 'atrium', snd: 'drain' }],
    async set(g) {
      const L = g.level, E = i => L.envs?.[i]?.texture, S = (i, a, b, c, d) => g.sheet(a, b, c, d, 0, L.refl[i], E(i), { chop: .8 }); await S(0, -6, -6.3, 6, 6); await S(1, -15, -30.6, 15, -6.3); await S(2, -36.5, -23.6, -15, -13.6); await S(3, 15, -24.6, 27.6, -12.6);
      await g.put('beachball', -5.5, .2, -13.5); await g.put('beachball', 8.2, .2, -24.5); await g.put('ring', 3.1, .1, 1.8); await g.put('ring', -9.4, .1, -20.2); const [x, y, z] = L.marks.chain; await g.props.fixed('chain', V(x, y, z));
      // the grate over the drain hangs open
      const [gx, gy, gz] = L.marks.grate; for (const s of [-1, 1]) { const o = await g.props.fixed('grate', V(gx + s * 2.49, gy, gz), s > 0 ? Q(Y, Math.PI) : null); o.q.premultiply(Q(Z, s * 1.42)); } },
    step(g) { const e = g.eye; g.snd.room(e.x > 15.4 && e.y < -1.5 ? 'shaft' : 'tile'); } },

  // ---------------------------------------------------------------- a hotel that goes on in both directions
  atrium: { n: 'Atrium', beast: 'bellhop', mb: 6.8, floor: '\u221e', about: 'A hotel with no top or bottom', level: 'atrium', extra: 'atriumx', period: 34, room: 'atrium', tones: { muzak: .34, wind: .12 }, dust: .8, look: {}, fog: [.0135, [.105, .075, .040]], start: V(8.4, 3.4, 5.5), face: V(0, 0, 0),
    ways: [{ lo: [4.5, 24.7, -1.3], hi: [6.75, 27.4, 1.3], to: 'play', snd: 'door', wait: 1.0, on: g => { g.liftT = 1; g.snd.play('ding', { v: .6, delay: .5 }); } }],
    before(g) { g.floors = endless(g.level, 3.4, g.low || g.xr ? 9 : 13, 2); g.floors(0); g.tower = endless(g.extra, 34, 1, 1); g.tower(0); g.extra.repeat = 34; },
    async set(g) { const G = g.gate = g.own(gate(2.66, 2.46, 8)); G.position.set(6.985, 24.79, 1.33); G.rotation.y = Math.PI / 2; G.scale.x = .10; g.liftT = 0; await g.put('suitcase', -8.6, 3.4, 3.2, .4); await g.put('suitcase2', 8.7, 6.8, -5.1, 1.9); },
    step(g, dt) { const e = g.eye, v = g.vel.y; g.floors(e.y); g.tower(e.y); if (g.gate) { g.gate.position.y = 24.79 + g.rel(26, e.y) - 26; g.gate.scale.x += ((g.liftT ? 1 : .10) - g.gate.scale.x) * (1 - Math.exp(-dt * 6)); g.extra.ambient(_p.set(6.2, 26, 0), g.gate.material.uniforms.uAmb.value, 1); } const f = clamp((-v - 7) / 16, 0, 1); if (Math.abs(f - (g.gust || 0)) > .03) { g.gust = f; g.snd.loop('wind', .12 + f * .8, .15); } } },

  // ---------------------------------------------------------------- foam, nets and a ball pit, after closing
  play: { n: 'Play Place', beast: 'pitboss', mb: 7.1, floor: '3', about: 'Foam, nets and a ball pit, after closing', level: 'play', dirty: 'fl', room: 'play', tones: { playm: .26, drone: .22 }, dust: 1, look: { key: .17, bloom: .06, maxE: 3.4 }, emis: 7, start: V(-10.7, 0, -9.2), face: V(-3.8, 0, -1.9),
    ways: [{ lo: [15.4, -8, -7.2], hi: [20, 3, -4], to: 'enclosure', snd: 'mouth' }],
    async set(g) { for (const [x, y, z, c] of [[-6.6, .3, 5.2, [1, .25, .2]], [-8.2, .3, 7.0, [.2, .45, 1]], [-7.4, .3, 6.2, [1, .85, .2]], [-5.8, .3, 7.4, [.25, .8, .3]]]) await g.put('pitball', x, y, z, 0, c); await g.put('cube', -3.2, 0, -8.6, .4); await g.put('cyl', 1.0, 0, -8.8, .2); },
    step() {} },

  // ---------------------------------------------------------------- somebody used to watch you in here
  enclosure: { n: 'Enclosure', beast: 'keeper', mb: 9.4, floor: '4', about: 'Somebody used to watch you in here', level: 'enclosure', room: 'zoo', tones: { zoo: .42, hum: .12 }, dust: .7, look: { key: .17 }, start: V(-7.7, .2, 5.9), face: V(2, 0, -2),
    ways: [{ lo: [1.2, 9.35, -3], hi: [3.6, 13, -.5], to: 'forest', snd: 'panel' }],
    async set(g) { const [a, b, y0, y1, gz] = g.level.marks.glass; const P = g.own(pane(b - a, y1 - y0, g.level.envs?.[0]?.texture, g.level.refl[0])); P.position.set(0, (y0 + y1) / 2, gz - .01); P.rotation.y = Math.PI; await g.put('boomer', 4.2, .4, -2.6); await g.put('boomer', -3.0, .4, 1.4); },
    step(g) { g.snd.room(g.eye.y > 8.6 ? 'shaft' : 'zoo'); } },

  // ---------------------------------------------------------------- outside, if that is what this is
  forest: { n: 'Outside', mb: 8.6, floor: 'G', about: 'If that is what this is', level: 'forest', room: 'outside', tones: { forest: .75, wind: .1 }, dust: 1, look: { key: .19, sat: 1.05, bloom: .09 }, emis: 5, fog: [.011, [.30, .27, .22]], climbWood: true, start: V(1, -.56, 17.2), face: V(1, 0, 0),
    ways: [{ lo: [0, -2, 18.75], hi: [2, 1.7, 20.5], to: 'lobby', snd: 'door' }], async set() {},
    step(g, dt) { g.snd.room(g.eye.z > 14.8 ? 'shaft' : 'outside'); g.birds = (g.birds ?? 2) - dt; if (g.birds < 0) { g.birds = rnd(1.5, 6.5); g.snd.play('bird', { p: V(g.eye.x + rnd(-17, 17), rnd(5, 12), g.eye.z - Math.random() * 26), v: rnd(.3, .7), ref: 6 }); } } } };
export { sign };
const _p = V();
