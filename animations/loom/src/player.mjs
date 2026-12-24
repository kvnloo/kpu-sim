import * as T from 'three';
import { lens } from './lens.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { state, tone, refresh, seek, tick, select } from './replay.js';
import { span } from './clock.mjs';
import r from './scene.json';
import { buildShot, isShot } from './shot.mjs';
const $ = (s) => document.getElementById(s),
  v = (...a) => new T.Vector3(...a),
  stage = $('stage'),
  M = Math,
  parts = r.parts;
const pos = (key, h = 0.3) => {
  let [x, y, w, d] = parts[key].rect;
  return v(x + w * 0.5 - 5.33, h, 2.93 - y - d * 0.5);
};
const identity = {
  compute_tile: [
    'Compute tile',
    'A 64 × 64 processing array with four L2 banks and two L1 vectors. The texture marks the grid, not activity.',
  ],
  l3_tile: [
    'L3 holding tile',
    'Holds data for reuse. The block movers send copies to adjacent L3 tiles or to the local compute tile.',
  ],
  l3_bank: ['L3 bank', 'One of four holding banks for this node. Tiles remain available for reuse.'],
  l2_bank: ['L2 scratchpad', 'One of four banks. The streamer reads prearranged vectors from L2.'],
  l1_vector: ['L1 stream buffer', 'Turns incoming vectors into element streams for the edge of the array.'],
  block_mover: [
    'Block mover',
    'Moves a tile to a neighboring L3 or between local L3 and L2. Transfers require buffer credit.',
  ],
  register_file: [
    'Register file',
    'Local registers within a compute tile. No individual register activity is inferred.',
  ],
  dma_engine: [
    'DMA engine',
    'Transfers tiles between DRAM and L3. Transfer requests can wait; only completions flash.',
  ],
  memory_controller: [
    'Memory controller',
    'One of the two controllers in this deployment, with two DMA engines.',
  ],
  dram_phy: ['DRAM interface', 'Connects the memory controller to external LPDDR5X.'],
  noc_port: [
    'Mesh port',
    'An edge port of the on-chip network. Lines here represent logical links, not individual wires.',
  ],
  io: ['I/O', 'Model-estimated input/output region. The surface details are illustrative.'],
  die: ['Die', 'Estimated 10.66 × 5.86 mm die. Four clusters form a 2 × 2 logical mesh.'],
};
function signal(e) {
  let a = pos(e.from),
    b = pos(e.to);
  if (e.src === 'l2') a.add(v(-0.151, 0.002, 0.153));
  if (e.dst === 'l2') b.add(v(-0.151, 0.002, 0.153));
  if (e.dst === 'l1') b.add(v(0.264, 0, 0.153));
  if (e.src === 'acc') a.add(v(0.103, 0.001, -0.15));
  return [a, b];
}
async function boot() {
  const renderer = new T.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(M.min(1.75, devicePixelRatio));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.13;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(32, 1, 0.025, 105),
    canvas = renderer.domElement;
  cam.position.set(3, 5, 6);
  stage.insertBefore(canvas, stage.firstChild);
  canvas.setAttribute('aria-label', 'Orbit the KPU, or select a tile to inspect its role');
  scene.background = new T.Color(0x0b141f);
  scene.fog = new T.FogExp2(0x09111c, 0.019);
  const pm = new T.PMREMGenerator(renderer),
    room = new RoomEnvironment(),
    studio = pm.fromScene(room, 0.04);
  scene.environment = studio.texture;
  scene.environmentIntensity = 0.87;
  room.dispose();
  pm.dispose();
  const hemi = new T.HemisphereLight(0xe6f1ff, 0x6891ad, 0.62);
  scene.add(hemi);
  function light(c, power, position) {
    const l = new T.DirectionalLight(c, power);
    l.position.set(...position);
    scene.add(l);
    return l;
  }
  const sun = light(0xffede1, 2.25, [-3, 6, 3]);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { top: 5, bottom: -5, left: -7, right: 7, near: 0.05, far: 19 });
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.0015;
  sun.shadow.bias = -0.00005;
  sun.shadow.camera.updateProjectionMatrix();
  light(0x75caff, 1.85, [2, 2, -5]);
  light(0xffac68, 0.72, [-4, 1, -1]);
  const mesh = (await new GLTFLoader().loadAsync('assets/loom.glb')).scene,
    keys = new Map(),
    solid = [],
    objects = {};
  let tri = 0;
  mesh.traverse((o) => {
    if (!o.isMesh) return;
    const k = o.userData.name || o.name;
    let id = k.replace(/^(Bank |PE |Logic |Fabric )/, '');
    if (k === 'Die mask') id = 'die';
    if (parts[id]) {
      solid.push(o);
      keys.set(o, id);
      if (k === id) objects[id] = o;
    }
    o.receiveShadow = true;
    o.castShadow = !o.material.map && !k.startsWith('Detail');
    if (o.material.map) {
      o.material.map.anisotropy = M.min(8, renderer.capabilities.getMaxAnisotropy());
      o.material.map.needsUpdate = true;
    }
    tri += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3;
  });
  scene.add(mesh);
  const draw = lens(renderer, cam, scene);
  renderer.info.autoReset = false;
  const ctl = new OrbitControls(cam, canvas);
  ctl.enablePan = false;
  ctl.enableDamping = true;
  ctl.dampingFactor = 0.12;
  ctl.maxPolarAngle = 1.385;
  ctl.minPolarAngle = 0.003;
  ctl.minDistance = 0.68;
  ctl.maxDistance = 38;
  ctl.rotateSpeed = 0.52;
  ctl.zoomSpeed = 0.75;
  let activeView = 'orbit',
    show = true,
    manual = false,
    labels = [],
    chosen = null,
    ray = new T.Raycaster(),
    down,
    frames = 0,
    start = 0,
    redraw = true;
  const presets = {
    mesh: [[1.4, 0.23, 0], [0.39, 0.82, 1], 5.25, 3.08],
    die: [[0, 0.05, 0.2], [0.21, 0.94, 1], 17.05, 12.35],
    plan: [[1.4, 0.18, 0], [0, 1, 0.003], 5.12, 2.95],
    macro: [[2.9, 0.235, -0.52], [0.52, 0.53, 1], 1.95, 1.47],
  };
  const shot = await buildShot(renderer, () => (redraw = true));
  function view(k) {
    manual = false;
    activeView = k;
    const art = isShot(k);
    ctl.enabled = !art;
    shot.set(k);
    mesh.visible = !art;
    stage.classList.toggle('reg', art && k !== 'orbit');
    document.body.toggleAttribute('data-chip', !art);
    $('labels').hidden = art;
    document
      .querySelectorAll('[data-view]')
      .forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === k));
    $('guide').innerHTML = art
      ? '<b>Illustration</b> · Drag to orbit · Select a chip'
      : '<b>Estimated layout</b> · Drag to orbit';
    renderer.shadowMap.needsUpdate = true;
    redraw = true;
    refresh();
    if (art) {
      $('pins').replaceChildren();
      labels = [];
      resize();
      return;
    }
    const [target, dir, w, h] = presets[k];
    ctl.enableDamping = false;
    ctl.update();
    ctl.target.set(...target);
    let dist = M.max(h, w / cam.aspect) / (2 * M.tan((cam.fov * M.PI) / 360));
    ctl.maxDistance = M.max(38, dist * 1.2);
    cam.position.copy(ctl.target).addScaledVector(v(...dir).normalize(), dist);
    ctl.update();
    ctl.enableDamping = true;
    document
      .querySelectorAll('[data-view]')
      .forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === k));
    redraw = true;
    pinset();
  }
  function resize() {
    const h = stage.clientHeight;
    if (!h) return;
    stage.style.setProperty('--aperture', Math.round((h * 16) / 9) + 'px');
    const w = stage.clientWidth;
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    if (isShot(activeView)) shot.size();
    else if (!manual) view(activeView);
    redraw = true;
  }
  $('fill').onclick = () => {
    const on = document.body.classList.toggle('cinema');
    $('fill').setAttribute('aria-pressed', on);
    $('fill').textContent = on ? '↙' : '↗';
    resize();
  };
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.body.classList.contains('cinema') && !$('about').open)
      $('fill').click();
  });
  function pinset() {
    const txt =
      activeView === 'die'
        ? [
            ['io', 'I/O'],
            ['mc[1]', 'MC 1'],
            ['array', '2 × 2 mesh'],
            ['mc[0]', 'MC 0'],
          ]
        : activeView === 'macro'
          ? [
              ['cf[1]/l2[1]', 'L2'],
              ['cf[1]/l1[1]', 'L1'],
              ['cf[1]', 'Fabric 1'],
            ]
          : activeView === 'plan'
            ? [0, 1, 2, 3].flatMap((i) => [
                [`l3[${i}]`, 'L3 · ' + i],
                [`cf[${i}]`, 'CF · ' + i],
              ])
            : [
                ['l3[0]', 'L3 · 0'],
                ['l3[1]', 'L3 · 1'],
                ['cf[0]', 'Fabric 0'],
                ['cf[1]', 'Fabric 1'],
              ];
    $('pins').replaceChildren();
    labels = txt.map(([key, name]) => {
      const a = document.createElement('span');
      a.textContent = name;
      a.className = 'pin';
      $('pins').append(a);
      return [
        a,
        pos(key, 0.325).add(
          v(0, 0, key.startsWith('cf') && !key.includes('/') ? (activeView === 'mesh' ? -0.34 : -0.17) : 0),
        ),
      ];
    });
  }
  function project(point) {
    const q = point.clone().project(cam);
    return [(q.x + 1) * 0.5 * stage.clientWidth, (1 - q.y) * 0.5 * stage.clientHeight, q.z];
  }
  function place() {
    const used = [];
    for (const [el, pt] of labels) {
      let [x, y, z] = project(pt);
      let w = el.offsetWidth || 72;
      el.style.left = x + 'px';
      el.style.top = y + 'px';
      el.style.visibility =
        show &&
        z > 0 &&
        z < 1 &&
        x > w / 2 + 5 &&
        x < stage.clientWidth - 5 - w / 2 &&
        y > 60 &&
        y < stage.clientHeight - 52 &&
        !used.some(([a, b, c]) => M.abs(x - a) < (c + w) * 0.5 + 5 && M.abs(y - b) < 40)
          ? 'visible'
          : 'hidden';
      if (el.style.visibility === 'visible') used.push([x, y, w]);
    }
  }
  const mark = new T.Box3Helper(new T.Box3(), 0xffdb8a);
  mark.visible = false;
  scene.add(mark);
  function inspect(id) {
    chosen = id;
    mark.visible = !!id && !isShot(activeView);
    if (!id) shot.outline.visible = false;
    redraw = true;
    $('inspector').hidden = !id;
    if (!id) return;
    const {
        rect: [x, y, w, h],
        kind,
      } = parts[id],
      [title, body] = identity[kind];
    $('partName').textContent = title + ' · ' + id;
    $('partInfo').textContent = body + ` Model: ${+w.toFixed(4)} × ${+h.toFixed(4)} mm.`;
    if (isShot(activeView)) {
      $('partInfo').textContent = 'Illustrative grouping. ' + body;
      return;
    }
    const at = pos(id, 0.225);
    mark.box.setFromCenterAndSize(at, v(w + 0.008, 0.185, h + 0.008));
  }
  $('dismiss').onclick = () => inspect(null);
  canvas.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
  canvas.addEventListener('pointerup', (e) => {
    if (!down || M.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
    const b = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new T.Vector2((2 * (e.clientX - b.x)) / b.width - 1, 1 - (2 * (e.clientY - b.y)) / b.height),
      isShot(activeView) ? shot.cam : cam,
    );
    if (isShot(activeView)) {
      inspect(shot.pick(ray));
      return;
    }
    const hit = ray.intersectObjects(solid, false)[0];
    inspect(hit ? keys.get(hit.object) : null);
  });
  ctl.addEventListener('change', () => (redraw = true));
  ctl.addEventListener('start', () => (manual = true));
  document.querySelectorAll('[data-view]').forEach(
    (b) =>
      (b.onclick = () => {
        inspect(null);
        view(b.dataset.view);
      }),
  );
  $('labels').onclick = () => {
    show = !show;
    $('labels').setAttribute('aria-pressed', show);
    redraw = true;
  };
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = glowCanvas.height = 128;
  const ctx = glowCanvas.getContext('2d'),
    grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  [
    [0, 1],
    [0.12, 0.7],
    [0.34, 0.24],
    [0.7, 0.045],
    [1, 0],
  ].forEach(([x, a]) => grad.addColorStop(x, `rgba(255,255,255,${a})`));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const glow = new T.CanvasTexture(glowCanvas);
  const sphere = new T.SphereGeometry(1, 16, 12);
  const basic = (color, opacity) =>
    new T.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: T.AdditiveBlending,
      toneMapped: true,
    });
  function dot(color, sz) {
    const o = new T.Sprite(
      new T.SpriteMaterial({
        map: glow,
        color,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        toneMapped: true,
      }),
    );
    o.scale.setScalar(sz);
    return o;
  }
  function makePaths(art) {
    const paths = new Map(),
      linkFor = new Map(),
      rays = new T.Group();
    scene.add(rays);
    for (const e of r.events) {
      const code = e.kind + ':' + e.from + '>' + e.to;
      if (!paths.has(code)) {
        let curve;
        {
          const [a, b] = signal(e);
          const length = b.distanceTo(a),
            high = M.min(0.85, 0.105 + length * 0.235),
            u = a.clone().lerp(b, 0.2),
            w = a.clone().lerp(b, 0.8);
          u.y += high;
          w.y += high;
          curve = new T.CubicBezierCurve3(a, u, w, b);
        }
        const color = tone(e),
          g = new T.Group();
        rays.add(g);
        const strip = (width, op) => {
          const t = new T.Mesh(new T.TubeGeometry(curve, 52, width, 6, false), basic(color, op));
          g.add(t);
          return t;
        };
        const tube = strip(art ? 0.047 : 0.009, 0.48),
          halo = strip(art ? 0.114 : 0.028, 0.08);
        const point = new T.Mesh(sphere, basic(0xfffbdd, 1));
        point.scale.setScalar(art ? 0.124 : 0.034);
        point.add(dot(color, art ? 10 : 8));
        g.add(point);
        const pads = [curve.getPoint(0), curve.getPoint(1)].map((q) => {
          const o = dot(color, art ? 0.79 : 0.32);
          o.position.copy(q);
          g.add(o);
          return o;
        });
        const tail = Array.from({ length: 11 }, () => {
          const o = new T.Mesh(sphere, basic(color, 0.7));
          g.add(o);
          return o;
        });
        paths.set(code, { g, curve, point, pads, tube, halo, tail, color });
      }
      linkFor.set(e, paths.get(code));
    }
    return { paths, linkFor, rays };
  }
  const chipSignals = makePaths(false);
  const lamps = Array.from({ length: 5 }, () => {
    let l = new T.PointLight(0xffb362, 0, 0.7, 1.6);
    scene.add(l);
    return l;
  });
  function signals(ss) {
    if (isShot(activeView)) {
      shot.update(ss);
      return;
    }
    const art = false,
      { paths, linkFor } = chipSignals;
    let count = 0;
    for (const l of lamps) l.intensity = 0;
    for (const p of paths.values()) {
      p.g.visible = false;
      p.point.visible = false;
      for (const a of p.tail) a.visible = false;
    }
    const guide =
      state.mode === 'input'
        ? state.q.events.filter((e) => e.kind !== 'DMA')
        : state.q.events.filter((e) => e.kind === 'MESH');
    function link(e, op, prog = null) {
      const p = linkFor.get(e);
      p.g.visible = true;
      p.tube.material.opacity = op;
      p.halo.material.opacity = op * (art ? 0.26 : 0.16);
      p.pads.forEach((d) => (d.material.opacity = M.min(art ? 1 : 0.6, op * 0.88)));
      if (prog === null) return;
      p.point.visible = true;
      p.point.material.color.setRGB(2.2, 1.7, 0.76);
      p.curve.getPointAt(prog, p.point.position);
      p.tail.forEach((o, i) => {
        const at = prog - (i + 1) * 0.012;
        o.visible = at >= 0;
        if (o.visible) p.curve.getPointAt(at, o.position);
        o.scale.setScalar((art ? 0.088 : 0.022) * (1 - i / 12));
        o.material.opacity = 0.96 - i * 0.075;
      });
      if (count < lamps.length) {
        const light = lamps[count++];
        light.color.setHex(p.color);
        light.position.copy(p.point.position);
        light.distance = art ? 2.35 : 0.7;
        light.intensity = art ? 2.8 : 0.071;
      }
    }
    if (!art) for (const e of guide) link(e, state.mode === 'input' ? 0.24 : 0.105);
    for (const e of ss.marks) link(e, 0.82 * (1 - (state.time - e.end) / 50000) + 0.14);
    for (const e of ss.spans) link(e, 0.99, (state.time - e.start) / (e.end - e.start));
    redraw = true;
  }
  state.refresh = signals;
  view('orbit');
  select('run', 510000);
  new ResizeObserver(() => requestAnimationFrame(resize)).observe(stage);
  let last = performance.now();
  function loop(now) {
    const dt = now - last;
    last = now;
    tick(dt);
    if (isShot(activeView)) shot.ctl.update();
    else ctl.update();
    if (redraw) {
      cam.updateMatrixWorld();
      place();
      renderer.info.reset();
      if (isShot(activeView)) shot.draw();
      else draw(activeView);
      frames++;
      redraw = false;
    }
    requestAnimationFrame(loop);
  }
  window.__view = () => ({
    mode: state.mode,
    cam: activeView,
    position: cam.position.toArray(),
    time: state.time,
    playing: state.playing,
    frames,
    tri,
    parts: Object.keys(objects).length,
    calls: renderer.info.render.calls,
    selected: chosen,
    arcs: lamps.filter((l) => l.intensity > 0).length,
    graphic: renderer.getContext().getParameter(renderer.getContext().VERSION),
    ...(isShot(activeView) ? shot.stats() : {}),
  });
  window.__screen = (k) => {
    if (isShot(activeView)) return shot.screen(k);
    let [x, y] = project(pos(k));
    return [x + stage.getBoundingClientRect().x, y + stage.getBoundingClientRect().y];
  };
  loop(last);
  $('loading').hidden = $('still').hidden = true;
  document.body.dataset.ready = 'yes';
}
boot().catch((e) => {
  console.error(e);
  $('loading').textContent =
    'Static Blender render · 3D unavailable in this browser. Open in Chrome or Safari with WebGL 2.';
  $('still').hidden = false;
  document.querySelector('canvas')?.remove();
  document.querySelector('.views').hidden = true;
  document.querySelector('.hint').hidden = true;
  document.body.dataset.ready = 'fallback';
  let last = 0;
  function frame(t) {
    tick(t - last);
    last = t;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
});
