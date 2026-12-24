import r from './scene.json';
import { scope, snapshot, span } from './clock.mjs';
const $ = (s) => document.getElementById(s),
  ns = (n) => (n / 1000).toLocaleString('en-US', { maximumFractionDigits: 3 }) + ' ns',
  node = (k) => k.match(/\[(\d+)/)?.[1];
export const tone = (e) => (e.tile[0] === 'C' ? 0xcaa0ff : e.kind === 'STREAM' ? 0x55edff : 0xffac42);
export const state = {
  mode: 'input',
  time: 218000,
  playing: false,
  q: scope(r, 'input'),
  changed: true,
  refresh: () => {},
};
const labels = { MESH: 'Mesh hop', BLOCK_MOVE: 'Block move', DMA: 'DMA', STREAM: 'Stream', DRAIN: 'Drain' };
function tell(s) {
  let q = state.q,
    t = state.time;
  if (state.mode === 'input') {
    if (t < 171875)
      return [
        'Loading A[0,0]',
        'The first input tile is requested from DRAM. The load completes at 171.875 ns.',
      ];
    if (t < 178000)
      return ['Node 0 receives A[0,0]', 'The tile is in L3. The eastbound transfer starts at 178 ns.'];
    if (t < 268000)
      return [
        'One tile, two destinations',
        'Node 0 keeps A[0,0] and sends a copy east to node 1. The hop runs from 178 to 268 ns.',
      ];
    if (t < 348000)
      return [
        'Both L3 buffers have a copy',
        'The copy reached node 1 at 268 ns. Each block mover will feed its local L2.',
      ];
    if (t < 399000)
      return ['The first L2 transfer is complete', 'Node 0 has its tile in L2. Node 1 follows at 399 ns.'];
    if (t < 442000)
      return [
        'Both L2 feeds are complete',
        'Node 1 will begin streaming first, even though its copy arrived second.',
      ];
    if (t < 539000)
      return [
        'Node 1 streams first',
        'From 442 to 539 ns, node 1 feeds L1 from L2. Node 0 has yet to start.',
      ];
    if (t < 602000)
      return ['Node 1 finishes its stream', 'The next recorded stream of A[0,0] starts on node 0 at 602 ns.'];
    if (t < 699000)
      return [
        'Node 0 streams 160 ns later',
        'Its copy arrived first. Its streamer feeds L1 from 602 to 699 ns.',
      ];
    return [
      'Two streams complete',
      'That is one input tile. Select Full run to follow the remaining work through the last write.',
    ];
  }
  const e = s.spans.find((a) => a.kind === 'MESH') || s.spans[0] || s.latest;
  if (t >= q.end)
    return [
      'All four results stored',
      'C[1,0] reaches memory at 3,840.625 ns. The simulator reports 3,841 cycles.',
    ];
  if (!e)
    return ['Matrix multiply · INT8', 'Inputs A and B enter the mesh. Output C is accumulated in INT32.'];
  const a = node(e.from),
    b = node(e.to),
    done = e.end <= t,
    k = e.kind;
  let msg = {
    STREAM: `Node ${a} · L2 to L1`,
    DRAIN: `Node ${a} · accumulator to L2`,
    MESH: `L3 at node ${a} to L3 at node ${b}`,
    BLOCK_MOVE: `Node ${a} · ${e.src.toUpperCase()} to ${e.dst.toUpperCase()}`,
    DMA: e.dst === 'dram' ? `Node ${a} to DRAM` : `DRAM to node ${b}`,
  }[k];
  return [
    `${e.tile} · ${labels[k]}${done ? ' complete' : ''}`,
    msg +
      (done ? ' · completed at ' + ns(e.end) : ' · ' + ns(e.start) + ' to ' + ns(e.end)) +
      (s.spans.length > 1 ? ' · ' + s.spans.length + ' intervals active' : ''),
  ];
}
export function refresh() {
  const { q, time, playing } = state,
    ss = snapshot(q, time),
    [h, d] = tell(ss);
  $('status').textContent = h;
  $('note').textContent = d;
  $('play').textContent = playing ? 'Pause' : time === q.end ? 'Replay' : 'Play';
  $('pos').value = time;
  $('pos').setAttribute('aria-valuetext', ns(time));
  $('hand').style.left = (100 * (time - q.start)) / (q.end - q.start) + '%';
  $('now').textContent = ns(time);
  $('smallTime').textContent = $('progress').textContent =
    state.mode === 'input' ? 'A[0,0] · 64 × 64' : ss.writes + ' / 4 writes';
  state.changed = true;
  state.refresh(ss);
}
export function seek(t, p = false) {
  state.playing = p;
  state.time = Math.max(state.q.start, Math.min(Math.round(t), state.q.end));
  if (state.time === state.q.end) state.playing = false;
  refresh();
}
export function select(mode, initial) {
  state.mode = mode;
  const q = (state.q = scope(r, mode));
  $('pos').min = q.start;
  $('pos').max = q.end;
  document
    .querySelectorAll('[data-mode]')
    .forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === mode));
  let pct = (x) => (100 * (x - q.start)) / (q.end - q.start);
  $('track').innerHTML = q.events
    .map(
      (e) =>
        `<i class="mark" style="top:${e.tile[0] === 'C' ? 23 : e.kind === 'STREAM' ? 3 : 13}px;left:${pct(span(e) ? e.start : e.end)}%;width:${span(e) ? pct(e.end) - pct(e.start) : 0}%;background:#${tone(e).toString(16)}"></i>`,
    )
    .join('');
  seek(initial ?? q.start);
}
export function tick(dt) {
  if (state.playing)
    seek(
      state.time +
        (Math.min(110, dt) * +$('speed').value * (state.q.end - state.q.start)) /
          (state.mode === 'input' ? 9600 : 18800),
      true,
    );
}
function step(forward) {
  let stops = state.q.stops;
  seek(
    forward
      ? (stops.find((k) => k > state.time) ?? state.q.end)
      : ([...stops].reverse().find((k) => k < state.time) ?? state.q.start),
  );
}
$('prev').onclick = () => step(false);
$('next').onclick = () => step(true);
$('pos').oninput = () => seek(+$('pos').value);
$('reset').onclick = () => seek(state.q.start);
$('play').onclick = () => seek(state.time === state.q.end ? state.q.start : state.time, !state.playing);
document.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => select(b.dataset.mode)));
$('info').onclick = () => {
  seek(state.time);
  $('about').showModal();
};
$('close').onclick = () => $('about').close();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) seek(state.time);
});
window.addEventListener('keydown', (e) => {
  if ($('about').open || /INPUT|BUTTON|SELECT|A/.test(e.target.tagName)) return;
  if (e.code === 'Space') {
    e.preventDefault();
    $('play').click();
  }
  if (e.key === 'ArrowRight') step(true);
  if (e.key === 'ArrowLeft') step(false);
});
$('sources').innerHTML = [
  'docs/01-architecture/kpu-execution-model.md',
  'tests/program/deploy/kpu_dmm_2x2.json',
  'docs/getting-started/matmul/README.md',
]
  .map(
    (p, i) =>
      `<a target="_blank" rel="noopener" href="https://github.com/stillwater-sc/kpu-sim/blob/${r.revision}/${p}">${['Execution model', 'Mesh configuration', 'Matmul guide'][i]} ↗</a>`,
  )
  .concat(
    '<a target="_blank" rel="noopener" href="https://github.com/kvnloo/kpu-sim/tree/main/animations/loom">Edit this demo ↗</a>',
  )
  .join(' &nbsp; ');
$('export').onclick = () => {
  let a = document.createElement('a');
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify({ timeUnit: 'ps', ...r }, null, 2)], { type: 'application/json' }),
  );
  a.download = 'KPU-DMM-2x2.json';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
};
select('input', 218000);
window.__seek = (t) => seek(t * 1000);
