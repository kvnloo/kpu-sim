import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
const v = (...p) => new T.Vector3(...p),
  Y = v(0, 1, 0),
  diag = Math.PI / 4;
// Baked per-vertex surface code: pcb, titanium, ceramic, die, blue, amber,
// glass, optical fiber, milky diffuser, nickel, cyan enamel, overglass.
export function fabric(r) {
  const group = new T.Group(),
    pick = [],
    batches = new Map(),
    s = r.scale;
  const pos = (p, x, y, z, a = 0) => p.clone().add(v(x * s, y * s, z * s).applyAxisAngle(Y, a));
  function add(layer, g, finish, seed = 0) {
    if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
    const t = new Float32Array(g.attributes.position.count * 2);
    for (let i = 0; i < t.length; i += 2) {
      t[i] = finish;
      t[i + 1] = seed;
    }
    g.setAttribute('coat', new T.BufferAttribute(t, 2));
    if (!batches.has(layer)) batches.set(layer, []);
    batches.get(layer).push(g);
  }
  function box(layer, p, w, h, d, coat, rad = 0, a = diag, seed = 0) {
    const g = rad
      ? new RoundedBoxGeometry(w * s, h * s, d * s, 1, rad * s)
      : new T.BoxGeometry(w * s, h * s, d * s);
    add(layer, g.rotateY(a).translate(...p.toArray()), coat, seed);
  }
  function proxy(item, w, h, d, a) {
    const o = new T.Mesh(new T.BoxGeometry(s * w, s * h, s * d));
    o.position.copy(item.pos);
    o.rotation.y = a;
    o.userData.id = item.id;
    o.updateMatrixWorld();
    pick.push(o);
  }
  const plate = r.anchor.clone();
  plate.y = 0;
  box('pcb', v(0, -85 * s, 0), 11200, 12, 11200, 0, 0, 0);
  for (const [w, y, h, m, b] of [
    [871, -55, 45, 2, 8],
    [869, -32, 5, 10, 2],
    [855, -22, 16, 1, 4],
    [846, -13, 4, 5, 1.7],
    [842, -6, 12, 2, 4],
    [829, -1, 4, 0, 1],
  ])
    box('carrier', pos(plate, 0, y, 0), w, h, w, m, b);
  for (let i = 0; i < 4; i++) {
    const a = diag + (i * Math.PI) / 2;
    for (const [z, w, material] of [
      [409, 1.8, 10],
      [404, 1, 9],
      [401, 1.3, 5],
    ])
      box('carrier', pos(plate, 0, 1.5, z, a), 2 * z, 1, w, material, 0, a);
    for (let j = -19; j <= 19; j++) {
      box('carrier', pos(plate, j * 20, -21, 427, a), 13, 7, 2, 2, 0, a);
      box('carrier', pos(plate, j * 20, -21, 428, a), 10, 2, 1, 9, 0, a);
      if (j % 3 === 0) {
        box('pcb', pos(plate, j * 37, -72, 515 + (j % 2) * 30, a), 45, 14, 31, 2, 2, a);
        for (let k = -3; k <= 3; k++)
          box('pcb', pos(plate, j * 37 + k * 5, -75, 532 + (j % 2) * 30, a), 2, 5, 9, 1, 0, a);
      }
    }
  }
  for (const t of r.tiles) {
    const at = (x, y, z) => pos(t.pos, x, y, z, diag),
      seed = (t.i * 7 + t.j) / 49;
    for (const [w, y, h, m, b] of [
      [98, -27, 3, 2, 1],
      [91, -23, 6, 1, 2],
      [87, -17, 7, 2, 2],
      [84, -12, 3, 5, 1],
      [83, -8, 7, 1, 2],
      [76, -4, 4, 2, 1],
      [70, -1, 3, 3, 1],
    ])
      box('chips', at(0, y, 0), w, h, w, m, b, diag, seed);
    for (let i = -7; i <= 7; i++)
      for (const f of [-1, 1])
        for (const axis of [0, 1]) {
          const d = i * 5.3;
          box('chips', at(axis ? d : f * 45, -16, axis ? f * 45 : d), axis ? 2.6 : 8, 6, axis ? 8 : 2.6, 9);
        }
    proxy(t, 90, 32, 90, diag);
  }
  // Extruded, soft-edged three-lobed reservoir with a separate illuminated lip.
  const cloud = new T.Shape();
  cloud.moveTo(-52, -31);
  cloud.bezierCurveTo(-83, -31, -83, 18, -47, 19);
  cloud.bezierCurveTo(-35, 69, 25, 69, 32, 25);
  cloud.bezierCurveTo(53, 35, 62, 15, 60, 10);
  cloud.bezierCurveTo(89, 7, 82, -31, 56, -31);
  cloud.closePath();
  for (const h of r.heads) {
    const a = -h.side * diag; // local forward points inward
    const at = (x, y, z) => pos(h.pos, x, y, z, a);
    const cloudCenter = h.cloud.pos;
    const hull = new T.ExtrudeGeometry(cloud, {
      depth: 25,
      curveSegments: 14,
      bevelThickness: 5,
      bevelSize: 5,
      bevelSegments: 4,
    });
    hull
      .translate(0, 0, -12)
      .scale(s, s, s)
      .rotateY(-h.side * 0.52)
      .translate(...cloudCenter.toArray());
    add('source', hull, 8);
    for (const z of [-18, 18]) {
      const pts = cloud
        .getSpacedPoints(110)
        .slice(0, -1)
        .map((t) => pos(cloudCenter, t.x, t.y, z, -h.side * 0.52));
      add('source', new T.TubeGeometry(new T.CatmullRomCurve3(pts, true), 110, 2.7 * s, 8, true), 5);
    }
    const height = h.pos.y / s + 79;
    box('gateway', at(0, -height / 2, 0), 89, height, 94, 2, 6, a);
    box('gateway', at(0, -height / 2, 0), 79, height - 7, 99, 4, 3, a);
    for (let j = 0; j < 4; j++) box('gateway', at(0, -42 - 9 * j, 0), 96, 2, 101, 9, 0, a);
    for (const [x, y, z, w, d, th, coat, b] of [
      [0, -8, 0, 118, 133, 59, 1, 7],
      [0, 20, 0, 120, 130, 8, 9, 4],
      [0, 25, 0, 110, 120, 5, 1, 2],
      [0, 28, 0, 89, 113, 1, 2, 0],
    ])
      box('gateway', at(x, y, z), w, th, d, coat, b, a);
    for (const k of [-1, 1]) {
      box('gateway', at(0, 0, k * 67), 107, 45, 11, 2, 3, a);
      for (let j = -6; j <= 6; j++)
        box('gateway', at(j * 7.6, 0, k * 73), 5.4, 39, 20, Math.abs(j) < 3 ? 5 : 4, 1.6, a);
      for (let j = -4; j <= 4; j++) box('gateway', at(j * 10, 29, k * 42), 7, 2.4, 16, 9, 0, a);
    }
    for (let j = -5; j <= 5; j++) box('gateway', at(j * 8.3, 29, 0), 6, 2, 58, 1, 0, a);
    proxy(h, 118, 68, 134, a);
  }
  for (const w of r.runs) {
    // Stepped ferrule: die contact, retaining ring, optical rim, captive bolts.
    for (const [rad, h, y, code] of [
      [29, 4, 2, 2],
      [27, 2, 5, 9],
      [24, 6, 8, 1],
      [22, 2, 12, 5],
    ]) {
      const g = new T.CylinderGeometry(rad * s, (rad + 0.45) * s, h * s, 48);
      add('socket', g.translate(...pos(w.tile.pos, 0, y, 0).toArray()), code);
    }
    for (let j = 0; j < 8; j++) {
      const a = j * Math.PI * 0.25;
      add(
        'socket',
        new T.CylinderGeometry(s * 1.5, s * 1.5, 2.4 * s, 6).translate(
          ...pos(w.tile.pos, 26 * Math.cos(a), 6, 26 * Math.sin(a)).toArray(),
        ),
        2,
      );
    }
  }
  for (const [k, w] of r.runs.entries())
    for (const curve of [w.inlet, w.curve]) {
      const steps = curve === w.inlet ? 34 : 128,
        seed = k * 0.165;
      // Separate optical cores, ring-like cladding and highlight filaments follow
      // parallel-transport frames rather than offsetting in screen coordinates.
      const frames = curve.computeFrenetFrames(steps, false),
        pts = curve.getSpacedPoints(steps);
      add('overglass', new T.TubeGeometry(curve, steps, 20 * s, 24, false), 11, seed);
      add('ribbon', new T.TubeGeometry(curve, steps, 11.5 * s, 16, false), 7, seed);
      for (let j = 0; j < 12; j++) {
        const fiber = pts.map((p, i) => {
          const theta = (j * Math.PI) / 6 + Math.sin((i / steps) * Math.PI) * 0.45;
          return p
            .clone()
            .addScaledVector(frames.normals[i], Math.sin(theta) * 15.6 * s)
            .addScaledVector(frames.binormals[i], Math.cos(theta) * 15.6 * s);
        });
        add(
          'ribbon',
          new T.TubeGeometry(new T.CatmullRomCurve3(fiber), steps, (j % 3 === 0 ? 1.6 : 0.93) * s, 6, false),
          j % 3 === 0 ? 5 : 6,
          seed,
        );
      }
    }
  for (const [key, arr] of batches) {
    const geometry = mergeGeometries(arr);
    const m = new T.Mesh(geometry);
    m.name = key;
    group.add(m);
    for (const g of arr) g.dispose();
  }
  return { group, pick };
}
