// What is solid in each map besides the baked geometry. The game and the route builder both use this.
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const FLOOR = 3.4, WRAP = 34;            // the atrium starts again every ten floors
export function solids(name, W, L, X) {
  W.clear(); W.add(L.col, L.meta.repeat || 0); if (X) W.add(X.col, WRAP); for (const w of L.meta.water || []) W.water.push({ ...w });
  for (const g of L.glass) W.addBox(V((g.lo[0] + g.hi[0]) / 2, (g.lo[1] + g.hi[1]) / 2, (g.lo[2] + g.hi[2]) / 2), g.hi.map((h, i) => Math.max(.05, (h - g.lo[i]) / 2 + .02)), 'glass');
  if (name === 'pools') { const [x, y, z] = L.marks.chain; W.chain = W.addBox(V(x, y - 3.05, z), [.05, 3.05, .05], 'rope'); }
  if (name === 'forest') { for (const [x, z, hx, hz] of [[0, -21.5, 26, .3], [0, 21.5, 26, .3], [-21.5, 0, .3, 26], [21.5, 0, .3, 26]]) W.addBox(V(x, 8, z), [hx, 14, hz], 'slick'); }
  return W; }
