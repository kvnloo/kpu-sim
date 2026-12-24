import assert from 'node:assert/strict';
import { rig } from '../src/rig.mjs';
import { fabric } from '../src/fabric.mjs';
for (const name of ['film', 'illustration']) {
  const r = rig(name),
    o = fabric(r);
  let triangles = 0,
    classes = new Set();
  for (const mesh of o.group.children) {
    const g = mesh.geometry;
    g.computeBoundingBox();
    assert.ok(Number.isFinite(g.boundingBox.max.x));
    triangles += (g.index?.count || g.attributes.position.count) / 3;
    classes.add(mesh.name);
  }
  for (const layer of ['carrier', 'chips', 'ribbon', 'source', 'gateway', 'pcb'])
    assert.ok(classes.has(layer), layer);
  assert.ok(triangles > 20000 && triangles < 850000);
  assert.ok(o.group.children.length < 32);
  assert.equal(o.pick.length, 39);
  for (const [k, v] of Object.entries(r.ports))
    assert.ok(o.pick.some((p) => p.userData.id === k && p.position.distanceTo(v) < 20));
  console.log(
    name,
    o.group.children.length,
    'batches',
    triangles,
    'triangles',
    o.pick.length,
    'selectable components',
  );
}
