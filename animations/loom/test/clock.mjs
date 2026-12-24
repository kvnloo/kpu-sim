import assert from 'node:assert/strict';
import fs from 'node:fs';
assert.ok(
  fs.existsSync(new URL('../src/clock.mjs', import.meta.url)),
  'The viewer must use the actual trace rather than fixed timing',
);
const { snapshot, scope } = await import('../src/clock.mjs');
const r = JSON.parse(fs.readFileSync(new URL('../src/scene.json', import.meta.url)));
const feed = scope(r, 'input'),
  all = scope(r, 'run'),
  out = scope(r, 'output');
assert.equal(feed.events.length, 6);
assert.equal(feed.end, 699000);
assert.equal(out.events.filter((e) => e.dst === 'dram').length, 4);
assert.equal(all.events.length, 74);
assert.equal(snapshot(feed, 0).spans.length, 0);
assert.equal(snapshot(feed, 178000).spans[0].kind, 'MESH');
assert.equal(snapshot(feed, 268000).spans.length, 0);
assert.equal(snapshot(feed, 500000).spans[0].from, 'cf[1]');
assert.equal(snapshot(feed, 602000).spans[0].from, 'cf[0]');
assert.equal(snapshot(feed, 699000).spans.length, 0);
assert.equal(snapshot(all, 3100000).writes, 1);
assert.equal(snapshot(all, all.end).writes, 4);
for (let i = 0; i < all.end; i += 500)
  assert.ok(!snapshot(all, i).spans.some((s) => ['DMA', 'BLOCK_MOVE'].includes(s.kind)));
console.log(
  'Timeline pass: true mesh and stream intervals, completion-only DMA and block movement, last store and replays.',
);
