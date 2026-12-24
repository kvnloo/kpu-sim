import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { rig, axis, ORBIT } from './rig.mjs';
import { fabric } from './fabric.mjs';
import { optics, vertexShader, fragmentShader } from './optics.mjs';
import { tone, state } from './replay.js';
const v = (...p) => new T.Vector3(...p);
export const isShot = (k) => ['film', 'illustration', 'orbit'].includes(k);
export async function buildShot(renderer, onChange) {
  const cam = new T.OrthographicCamera(-640, 640, 360, -360, 0.1, 6500),
    ctl = new OrbitControls(cam, renderer.domElement);
  const world = new T.Scene(),
    compose = optics(renderer),
    loader = new T.TextureLoader(),
    fixed = cam.clone();
  fixed.position.copy(axis).multiplyScalar(2600);
  fixed.lookAt(0, 0, 0);
  fixed.updateMatrixWorld();
  const projector = new T.Matrix4().multiplyMatrices(fixed.projectionMatrix, fixed.matrixWorldInverse);
  const maps = await Promise.all(
    ['film.png', 'art.jpg', 'plate.jpg'].map(async (f) => {
      const tex = await loader.loadAsync('assets/' + f);
      tex.colorSpace = T.SRGBColorSpace;
      return tex;
    }),
  );
  maps[2].wrapS = maps[2].wrapT = T.RepeatWrapping;
  maps[2].anisotropy = 4;
  const lightCam = new T.OrthographicCamera(-1050, 1050, 1050, -1050, 1, 4600);
  lightCam.position.set(-770, 1920, 645);
  lightCam.lookAt(0, 0, 110);
  lightCam.updateMatrixWorld();
  const keyProjection = new T.Matrix4().multiplyMatrices(
    lightCam.projectionMatrix,
    lightCam.matrixWorldInverse,
  );
  const shadow = new T.WebGLRenderTarget(2048, 2048, { depthTexture: new T.DepthTexture(2048, 2048) });
  const uni = {
    keyProjection: { value: keyProjection },
    shadowAtlas: { value: shadow.depthTexture },
    source: { value: maps[0] },
    plate: { value: maps[2] },
    clock: { value: 0 },
    depthRef: { value: null },
    eye: { value: axis.clone() },
    center: { value: v() },
    scaleF: { value: 1 },
    projector: { value: projector },
    registration: { value: 1 },
  };
  const mat = new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: uni });
  const shell = new T.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: uni,
    transparent: true,
    depthWrite: false,
  });
  const zMaterial = new T.MeshDepthMaterial(),
    zBuffer = new T.WebGLRenderTarget(1920, 1080, { depthTexture: new T.DepthTexture(1920, 1080) });
  const storage = new Map();
  let active,
    mode,
    manual = false,
    reg = 1;
  function geometry(name) {
    if (active?.r.view === name) return;
    if (active) world.remove(active.group);
    if (!storage.has(name)) {
      const r = rig(name),
        obj = fabric(r);
      for (const m of obj.group.children) {
        m.material.dispose();
        m.material = m.name === 'overglass' ? shell : mat;
      }
      storage.set(name, { ...obj, r });
    }
    active = storage.get(name);
    world.add(active.group);
    uni.scaleF.value = active.r.scale;
    uni.source.value = maps[name === 'film' ? 0 : 1];
    uni.center.value.copy(active.r.anchor);
    // Exclude movable packets from the fixed visibility atlas.
    packets.visible = outline.visible = false;
    world.overrideMaterial = zMaterial;
    renderer.setRenderTarget(zBuffer);
    renderer.render(world, fixed);
    renderer.setRenderTarget(shadow);
    renderer.render(world, lightCam);
    renderer.setRenderTarget(null);
    world.overrideMaterial = null;
    packets.visible = true;
    uni.depthRef.value = zBuffer.depthTexture;
  }
  const packets = new T.Group();
  world.add(packets);
  const halo = document.createElement('canvas');
  halo.width = halo.height = 96;
  const ctx = halo.getContext('2d'),
    g = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
  for (const [x, y] of [
    [0, 1],
    [0.14, 0.58],
    [0.44, 0.16],
    [1, 0],
  ])
    g.addColorStop(x, `rgba(255,255,255,${y})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 96, 96);
  const glowMap = new T.CanvasTexture(halo);
  const outline = new T.Box3Helper(new T.Box3(), 0xffcb73);
  outline.visible = false;
  world.add(outline);
  const sphere = new T.SphereGeometry(1, 12, 8),
    standard = { transparent: true, blending: T.AdditiveBlending, depthWrite: false, depthTest: false };
  const pool = [];
  function signal(i) {
    if (pool[i]) return pool[i];
    const container = new T.Group();
    packets.add(container);
    const flare = new T.Sprite(new T.SpriteMaterial({ ...standard, map: glowMap }));
    container.add(flare);
    const trail = Array.from({ length: 16 }, (_, i) => {
      const o = new T.Mesh(sphere, new T.MeshBasicMaterial(standard));
      container.add(o);
      return o;
    });
    return (pool[i] = { container, trail, flare });
  }
  let count = 0;
  function update(ss) {
    for (const o of pool) o.container.visible = false;
    const r = active.r;
    count = ss.spans.length;
    uni.clock.value = state.time / 245000;
    let idx = 0;
    function animate(e, progress, opacity) {
      const { container, trail, flare } = signal(idx++),
        curve = r.path(e),
        col = new T.Color(tone(e));
      container.visible = true;
      const intensity = progress === null ? 0.92 : 1,
        at = progress ?? 1;
      curve.getPointAt(at, flare.position);
      flare.scale.setScalar(49 * r.scale);
      flare.material.color.copy(col);
      flare.material.opacity = opacity * 0.88;
      for (let i = 0; i < trail.length; i++) {
        const o = trail[i],
          p = at - (i * 4.1 * r.scale) / curve.getLength();
        o.visible = p >= 0 && (progress !== null || i === 0);
        if (!o.visible) continue;
        curve.getPointAt(p, o.position);
        o.scale.setScalar((i ? 4.9 : 6.1) * r.scale * (1 - (0.72 * i) / 16));
        o.material.color.copy(col);
        o.material.opacity = opacity * intensity * (1 - i / 16) * 0.48;
      }
    }
    for (const e of ss.spans) animate(e, (state.time - e.start) / (e.end - e.start), 1);
    for (const e of ss.marks) animate(e, null, Math.max(0, 1 - (state.time - e.end) / 50000));
    onChange();
  }
  function size() {
    const w = renderer.domElement.clientWidth,
      h = renderer.domElement.clientHeight;
    if (!w || !h) return;
    const aspect = w / h,
      cover = mode === 'orbit' ? Math.max(720, 1280 / aspect) : 720;
    cam.left = -cover * aspect * 0.5;
    cam.right = -cam.left;
    cam.top = cover * 0.5;
    cam.bottom = -cam.top;
    cam.updateProjectionMatrix();
    onChange();
  }
  ctl.enableDamping = true;
  ctl.dampingFactor = 0.13;
  ctl.maxPolarAngle = 1.39;
  ctl.minPolarAngle = 0.04;
  ctl.minZoom = 0.72;
  ctl.maxZoom = 4.5;
  ctl.enablePan = false;
  ctl.rotateSpeed = 0.53;
  ctl.addEventListener('change', onChange);
  ctl.addEventListener('start', () => {
    manual = true;
  });
  function set(k) {
    mode = k;
    ctl.enabled = isShot(k);
    outline.visible = false;
    if (!ctl.enabled) return;
    geometry(k === 'illustration' ? k : 'film');
    manual = false;
    ctl.enableDamping = false;
    ctl.update();
    ctl.target.set(0, 0, 0);
    cam.zoom = k === 'orbit' ? ORBIT.zoom : 1;
    cam.position.copy(k === 'orbit' ? v(...ORBIT.eye).normalize() : axis).multiplyScalar(2600);
    size();
    ctl.update();
    ctl.enableDamping = true;
  }
  function draw() {
    cam.updateMatrixWorld();
    const dir = uni.eye.value.copy(cam.position).normalize(),
      dist = dir.distanceTo(axis);
    reg =
      mode === 'orbit'
        ? 0
        : (1 - T.MathUtils.smoothstep(dist, 0.0001, 0.058)) * T.MathUtils.smoothstep(cam.zoom, 0.953, 1);
    uni.registration.value = reg;
    compose(world, cam, reg);
  }
  function pick(ray) {
    const obj = ray.intersectObjects(active.pick, false)[0]?.object;
    if (!obj) return null;
    outline.box.setFromObject(obj);
    outline.visible = true;
    return obj.userData.id;
  }
  function screen(k) {
    const p = active.r.ports[k].clone().project(cam),
      b = renderer.domElement.getBoundingClientRect();
    return [((1 + p.x) * b.width) / 2 + b.left, ((1 - p.y) * b.height) / 2 + b.top];
  }
  return {
    set,
    update,
    size,
    cam,
    ctl,
    draw,
    pick,
    screen,
    outline,
    stats: () => ({
      registration: reg,
      arcs: count,
      zoom: cam.zoom,
      position: cam.position.toArray(),
      manual,
      tri: active.group.children.reduce((sum, o) => sum + o.geometry.index.count / 3, 0),
    }),
  };
}
