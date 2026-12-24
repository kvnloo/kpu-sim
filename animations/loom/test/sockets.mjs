import assert from 'node:assert/strict';
import { rig } from '../src/rig.mjs';
import { fabric } from '../src/fabric.mjs';
for (const key of ['film', 'illustration']) {
  const r = rig(key),
    o = fabric(r);
  const sockets = o.group.children.find((m) => m.name === 'socket');
  assert.ok(sockets, 'missing annular grounding collars');
  const p = sockets.geometry.attributes.position;
  for (const { tile } of r.runs) {
    let count = 0;
    for (let j = 0; j < p.count; j++) {
      const dx = (p.getX(j) - tile.pos.x) / r.scale,
        dz = (p.getZ(j) - tile.pos.z) / r.scale,
        dy = (p.getY(j) - tile.pos.y) / r.scale;
      if (Math.hypot(dx, dz) < 31 && dy >= -1 && dy < 14) count++;
    }
    assert.ok(count > 200, count);
  }
  console.log(key, 'all six tube footprints have docking collars');
}
