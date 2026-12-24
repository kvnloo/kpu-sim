import assert from 'node:assert/strict';
import * as T from 'three';
import { rig, ORBIT } from '../src/rig.mjs';
import { fabric } from '../src/fabric.mjs';
const { zoom, eye } = ORBIT;
const cam = new T.OrthographicCamera(-640, 640, 360, -360, 0.1, 6500);
cam.position
  .set(...eye)
  .normalize()
  .multiplyScalar(2600);
cam.zoom = zoom;
cam.updateProjectionMatrix();
cam.lookAt(0, 0, 0);
cam.updateMatrixWorld();
for (const mesh of fabric(rig('film')).group.children) {
  if (mesh.name === 'pcb') continue;
  const box = new T.Box3(),
    p = mesh.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) box.expandByPoint(new T.Vector3().fromBufferAttribute(p, i).project(cam));
  const bound = Math.max(
    ...box.min.toArray().slice(0, 2).map(Math.abs),
    ...box.max.toArray().slice(0, 2).map(Math.abs),
  );
  assert.ok(bound < 0.97, `${mesh.name} is cropped: ${bound}`);
}
console.log('All unprojected subject meshes fit the Orbit camera with clearance.');
