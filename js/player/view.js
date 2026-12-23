// The part of yourself you can see: two arms hung from invisible shoulders.
import * as THREE from 'three';
import { Arms, FUR0, SKIN0, skinFor } from '../gfx/ape.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);

export class ArmsView {
  constructor(scene) { this.amb = Array.from({ length: 6 }, () => V(.4, .4, .4)); this.hot = { value: 0 }; this.furC = { value: V(...FUR0) }; this.skinC = { value: V(...SKIN0) }; this.arms = new Arms({ amb: this.amb, hot: this.hot, furC: this.furC, skinC: this.skinC }); this.g = new THREE.Group(); this.g.add(this.arms.mesh); scene.add(this.g); }
  set visible(v) { this.g.visible = v; }
  color(c) { this.furC.value.set(...c); skinFor(c, this.skinC.value); }
  update(P, yaw) {
    for (const [arm, sd, hp, hq, c] of [[this.arms.L, -1, P.lp, P.lq, P.lc], [this.arms.R, 1, P.rp, P.rq, P.rc]]) {
      const S = _s.set(sd * .255, -.27, .07).applyAxisAngle(UP, yaw).add(P.hp), u = typeof c === 'number' ? 0 : THREE.MathUtils.smoothstep(hp.y - S.y, -.35, .20), pole = _p.set(sd * (.80 - .35 * u), -.30 - .95 * u, .55 - .45 * u).applyAxisAngle(UP, yaw);      // a raised hand has its elbow under it
      for (let i = 0; i < 5; i++) arm.curl[i] = typeof c === 'number' ? (i === 4 ? c * .8 : c) : c[i]; arm.pose(S, hp, hq, pole); } }
}
const _s = V(), _p = V();
