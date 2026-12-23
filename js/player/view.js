// The part of yourself you can see: two arms hung from invisible shoulders.
import * as THREE from 'three';
import { Arm, FUR0, SKIN0 } from '../gfx/ape.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);

export class ArmsView {
  constructor(scene, shells = 10) { this.amb = Array.from({ length: 6 }, () => V(.4, .4, .4)); this.hot = { value: 0 }; this.furC = { value: V(...FUR0) }; this.skinC = { value: V(...SKIN0) }; const o = { shells, amb: this.amb, ghost: { value: 1 }, hot: this.hot, furC: this.furC, skinC: this.skinC }; this.L = new Arm(-1, o); this.R = new Arm(1, o); this.g = new THREE.Group(); this.g.add(...this.L.meshes, ...this.R.meshes); scene.add(this.g); this.sw = V(); this.last = V(); }
  set visible(v) { this.g.visible = v; }
  setShells(n) { this.L.detail(0, 0, n); this.R.detail(0, 0, n); }
  color(c) { this.furC.value.set(...c); this.skinC.value.set(SKIN0[0] + c[0] * .10, SKIN0[1] + c[1] * .10, SKIN0[2] + c[2] * .10); }
  update(P, yaw, dt) {
    for (const [arm, sd, hp, hq, c] of [[this.L, -1, P.lp, P.lq, P.lc], [this.R, 1, P.rp, P.rq, P.rc]]) {
      const S = _s.set(sd * .255, -.27, .07).applyAxisAngle(UP, yaw).add(P.hp), u = typeof c === 'number' ? 0 : THREE.MathUtils.smoothstep(hp.y - S.y, -.35, .20), pole = _p.set(sd * (.80 - .35 * u), -.30 - .95 * u, .55 - .45 * u).applyAxisAngle(UP, yaw);      // a raised hand has its elbow under it
      for (let i = 0; i < 5; i++) arm.curl[i] = typeof c === 'number' ? (i === 4 ? c * .8 : c) : c[i];
      const w = arm.u.uWind.value; _v.copy(hp).sub(arm.lp ||= hp.clone()).multiplyScalar(1 / Math.max(dt, .004)); arm.lp.copy(hp); if (_v.length() < 14) w.lerp(_v.multiplyScalar(-.07), 1 - Math.exp(-dt * 9)); if (w.length() > .5) w.setLength(.5); arm.pose(S, hp, hq, pole); } }
}
const _s = V(), _p = V(), _v = V();
