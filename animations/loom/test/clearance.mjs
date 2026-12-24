import { rig, axis } from '../src/rig.mjs';
import assert from 'node:assert/strict';
for (const key of ['film', 'illustration']) {
  const r = rig(key),
    a = r.runs.map((x) => x.curve.getSpacedPoints(240));
  let min = Infinity,
    who;
  for (let i = 0; i < a.length; i++)
    for (let j = 0; j < i; j++)
      for (let p of a[i])
        for (let q of a[j]) {
          const gap = p.distanceTo(q) / r.scale;
          if (gap < min) {
            min = gap;
            who = [i, j];
          }
        }
  console.log(key, 'minimum centerline spacing', min, 'shell diameter 40', who);
  assert.ok(min > 40, 'no intersections between optical bundles');
  for (const h of r.heads)
    for (const t of r.tiles) {
      let u = h.pos.clone().sub(t.pos);
      assert.ok((Math.abs(u.x) + Math.abs(u.z)) / Math.SQRT2 > 97 * r.scale, `clear stand for head ${h.n}`);
    }
}
