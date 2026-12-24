export const span = (e) => ['MESH', 'STREAM', 'DRAIN'].includes(e.kind);
export function scope(r, k) {
  const events = r.events.filter((e) =>
    k === 'input' ? e.tile === 'A[0,0]' : k === 'output' ? e.tile.startsWith('C') : true,
  );
  const end = Math.max(...events.map((e) => e.end)),
    start = k === 'output' ? Math.min(...events.filter(span).map((e) => e.start)) : 0;
  return {
    events,
    end,
    start,
    stops: [...new Set([start, end, ...events.flatMap((e) => (span(e) ? [e.start, e.end] : [e.end]))])].sort(
      (a, b) => a - b,
    ),
  };
}
export function snapshot(q, t) {
  let spans = [],
    marks = [],
    writes = 0,
    latest = null;
  for (const e of q.events) {
    if (e.end <= t) {
      latest = e;
      if (e.dst === 'dram') writes++;
      if (t - e.end < 50000) marks.push(e);
    } else if (span(e) && e.start <= t) spans.push(e);
  }
  return { spans, marks, writes, latest };
}
