import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rig, project } from '../src/rig.mjs';
import { scope, snapshot, span } from '../src/clock.mjs';
const s = JSON.parse(readFileSync(new URL('../src/scene.json', import.meta.url)));
for (const view of ['film', 'illustration']) {
  const r = rig(view);
  assert.equal(r.heads.length, 6);
  assert.equal(r.tiles.length, 33);
  assert.equal(r.runs.length, 6);
  assert.equal(Object.keys(r.ports).length, 8);
  for (const o of [...r.heads, ...r.tiles])
    assert.ok(Math.hypot(...project(o.pos).map((x, i) => x - o.uv[i])) < 0.001);
  for (const w of r.runs) {
    assert.ok(w.curve.getPoint(0).distanceTo(w.head.pos) < 0.01);
    assert.ok(w.curve.getPoint(1).distanceTo(w.tile.pos) < 0.01);
    assert.ok(w.curve.getLength() > 200);
    assert.ok(w.curve.getPoints(100).every((v) => v.y > 0));
  }
  let codes = new Set();
  for (const e of s.events) {
    let path = r.path(e);
    assert.ok(path.getLength() > 20);
    codes.add(`${e.kind}:${e.from}>${e.to}`);
    if (e.kind === 'MESH') {
      assert.ok(path.getPoint(0).distanceTo(r.ports[e.from]) < 1e-5);
      assert.ok(path.getPoint(1).distanceTo(r.ports[e.to]) < 1e-5);
    }
    if (e.kind === 'STREAM') assert.ok(path.getPoint(1).distanceTo(r.ports[e.to]) < 1e-5);
    if (e.kind === 'DRAIN') assert.ok(path.getPoint(0).distanceTo(r.ports[e.from]) < 1e-5);
  }
  assert.equal(codes.size, 27);
  const routing = JSON.parse(readFileSync(new URL('./routes.json', import.meta.url))).paths;
  assert.equal(Object.keys(routing).length, 29);
  for (const key in routing) {
    const [kind, link] = key.split(':'),
      [from, to] = link.split('>');
    assert.ok(r.path({ kind, from, to }).getLength() > 20, key);
  }
  let ss = snapshot(scope(s, 'run'), 510000);
  assert.equal(ss.spans.length, 5);
  assert.ok(ss.spans.every(span));
  assert.equal(new Set(ss.spans.map((e) => r.path(e).getPointAt(0.43).toArray().join())).size, 5);
  console.log(
    view,
    '6 bundles, 33 illustrated processors,',
    codes.size,
    'routes,',
    s.events.length,
    'mapped records; 5 distinct simultaneous paths.',
  );
}
