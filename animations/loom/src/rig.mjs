import { Vector3, CatmullRomCurve3 } from 'three';
// Drawing coordinates in a 1280 x 720 aperture. Heights are an inferred relief,
// not dimensions of hardware. x = screen right, y = height, z = toward the eye.
export const S = 0.475,
  C = Math.sqrt(1 - S * S),
  axis = new Vector3(0, S, C);
export const unproject = (u, v, h) => new Vector3(u - 640, h, (v - 360 + C * h) / S);
export const project = (p) => [p.x + 640, 360 + p.z * S - p.y * C];
const spline = (a) => new CatmullRomCurve3(a, false, 'centripetal');
export function rig(view) {
  const film = view === 'film',
    step = film ? 77 : 58,
    sy = step * S,
    scale = step / 77,
    base = film ? 662 : 635;
  const anchor = unproject(640, base - 6 * sy, 29 * scale),
    tiles = [],
    heads = [],
    runs = [],
    ports = {},
    clouds = [];
  const at = (x, y, h) => ({ uv: [x, y], pos: unproject(x, y, h) });
  for (let i = 0; i < 7; i++)
    for (let j = 0; j < 7; j++)
      if (i >= 4 || j >= 4) {
        const x = 640 + (i - j) * step,
          y = base + (i + j - 12) * sy;
        tiles.push({ ...at(x, y, 29 * scale), i, j, id: `cf[${(i > j ? 1 : 0) + (i + j > 8 ? 2 : 0)}]` });
      }
  for (const side of [-1, 1])
    for (let n = 0; n < 3; n++) {
      const u = (off, y, h) => unproject(640 + side * off, y, h * scale);
      const source = film ? [306 + n * 154, 77 + n * 60] : [244 + 116 * n, 78 + n * 63];
      const H = film ? 120 : 166,
        cp = u(...source, H),
        cloud = { pos: cp, side, n };
      clouds.push(cloud);
      const hx = film ? 151 + n * 153 : 121 + n * 116,
        hy = film ? 143 + 63 * n : 155 + n * 62;
      const head = { ...at(640 + side * hx, hy, H * scale), side, n, cloud };
      heads.push(head);
      // Outer heads feed far across the weave. Each connection has a switched
      // height at the center and a tangent-aligned final drop into the socket.
      const tile = tiles.find((t) => (side < 0 ? t.i === 4 && t.j === 3 - n : t.j === 4 && t.i === 3 - n));
      const t = tile.pos,
        high = (151 + n * 30 + (side > 0 ? 15 : 0)) * scale;
      const bend = film ? 305 : 323;
      const mid = unproject(640, bend + n * 8 + side * 6, high);
      const approach = t.clone();
      approach.y += Math.min(96 * scale, (tile.uv[1] - bend) * 0.63);
      const arc = [
        head.pos,
        u(hx - 63 * scale, hy + 28 * scale, H),
        u((film ? [58, 155, 270] : [47, 121, 200])[n], (film ? [223, 262, 310] : [225, 270, 323])[n], 161),
        mid,
        unproject(640 - side * step * (0.64 + n * 0.74), bend + 28 + n * 8, high - 17 * scale),
        approach,
        t,
      ];
      const curve = spline(arc),
        inlet = spline([cp, cp.clone().lerp(head.pos, 0.48), head.pos]);
      const node = (side > 0 ? 1 : 0) + (n === 2 ? 2 : 0);
      head.id = `l3[${node}]`;
      if (n !== 1) {
        ports[head.id] = head.pos;
        ports[`cf[${node}]`] = t;
        tile.id = `cf[${node}]`;
      }
      runs.push({ head, curve, tile, inlet, node });
    }
  // Resolve crossings along projection rays. Keep each terminal constrained,
  // smooth the depth field between contacts and check fitted curves separately.
  const count = 64;
  const chains = runs.map((w) => w.curve.getSpacedPoints(count));
  const neighbors = [];
  for (const [i, a] of chains.entries())
    for (const [j, b] of chains.slice(0, i).entries()) {
      for (const [u, p] of a.entries())
        for (const [k, q] of b.entries()) {
          const d = p.clone().sub(q),
            t = d.dot(axis),
            l = d.lengthSq() - t * t;
          if (l >= (49 * scale) ** 2) continue;
          const dir = ((i % 3) - (j % 3)) * 2 + (i > j ? 1 : -1) > 0 ? 1 : -1;
          neighbors.push({ i, j, u, k, min: Math.sqrt((49 * scale) ** 2 - l), dir });
        }
    }
  const diff = new Vector3();
  for (let it = 0; it < 65; it++) {
    for (const { i, j, u, k, min, dir } of neighbors) {
      let p = chains[i][u],
        q = chains[j][k];
      let deficit = min - dir * diff.subVectors(p, q).dot(axis);
      if (deficit > 0) {
        const fixedP = u < 3 || u > count - 3,
          fixedQ = k < 3 || k > count - 3;
        if (!fixedP) p.addScaledVector(axis, dir * deficit * (fixedQ ? 1 : 0.5));
        if (!fixedQ) q.addScaledVector(axis, -dir * deficit * (fixedP ? 1 : 0.5));
      }
    }
    for (const ps of chains)
      for (let i = 2; i < count - 1; i++) {
        const j = it % 2 ? count - i : i;
        ps[j].addScaledVector(
          axis,
          0.44 *
            diff
              .addVectors(ps[j - 1], ps[j + 1])
              .addScaledVector(ps[j], -2)
              .dot(axis),
        );
      }
  }
  runs.forEach((w, i) => (w.curve = spline(chains[i])));
  const runsByNode = [0, 1, 2, 3].map((j) => runs.find((b) => b.node === j && b.head.n !== 1));
  const id = (k) => Number(k.match(/\[(\d+)/)[1]),
    cache = new Map();
  function path(e) {
    const key = `${e.kind}:${e.from}>${e.to}`;
    if (cache.has(key)) return cache.get(key);
    const src = e.from.startsWith('mc') ? id(e.to) : id(e.from),
      a = runsByNode[src];
    let pts,
      flip = false;
    if (e.kind === 'MESH') {
      const b = runsByNode[id(e.to)];
      pts = a.curve.getPoints(32).slice(0, 16).concat(b.curve.getPoints(32).slice(0, 16).reverse());
    } else if (e.kind === 'DMA') {
      pts = a.inlet.getPoints(12);
      flip = e.to.startsWith('mc');
    } else {
      pts = a.curve.getPoints(60);
      if (e.kind === 'STREAM' || e.kind === 'DRAIN') pts = pts.slice(27);
      flip = e.kind === 'DRAIN' || (e.kind === 'BLOCK_MOVE' && e.from.startsWith('cf'));
    }
    const c = spline(flip ? pts.reverse() : pts);
    cache.set(key, c);
    return c;
  }
  return { tiles, heads, clouds, runs, path, ports, anchor, step, scale, view };
}

// Opening camera: direction from the model, and zoom. test/view.mjs checks nothing is cropped.
export const ORBIT = { eye: [0.59, 0.76, 0.86], zoom: 0.73 };
