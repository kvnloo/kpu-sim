# The Digital Loom

An interactive 3D replay of one simulated INT8 matrix multiply (128x192 by 192x128) on the 2x2 KPU mesh.
The moving signals come from `kpu-run` trace records. The artwork around them is illustrative.

Live: https://kpu-traces.vercel.app

## Change something

```sh
cd animations/loom
npm ci
npm run dev      # serves this folder and rebuilds on reload
npm test
npm run build    # writes viewer.js, commit it with your change
```

| To change | Edit |
|---|---|
| Wording, buttons | `index.html` |
| Look of the page | `viewer.css` |
| Event captions, playback | `src/replay.js` |
| Block descriptions, chip views and cameras | `src/player.mjs` |
| Opening camera | `ORBIT` in `src/rig.mjs` |
| Tube, tile and housing positions | `src/rig.mjs` |
| Shapes / materials | `src/fabric.mjs` / `src/optics.mjs` |

`viewer.js` is generated but committed, because the Pages workflow uploads `animations/` without a build step.

## Load another run

```sh
python3 tools/import_run.py RUN_DIR --deploy ../../tests/program/deploy/kpu_dmm_2x2.json
```

`RUN_DIR` is what `kpu-run --run-dir` writes. The importer uses `tools/trace/dflow_mesh_check.py`; if your checkout
predates it, pass `--trace-tools` from a newer one. The scene is drawn for a 2x2 mesh and other sizes are refused.
The `One tile` captions in `src/replay.js` and the run description in `index.html` are written for the bundled run,
and `test/clock.mjs` and `test/rig.mjs` check that run's numbers, so update those too.

## Rebuild the chip model

With Blender, NumPy and Pillow: `python3 tools/etch.py FONT.ttf`, then
`blender -b --factory-startup --python tools/build_blender.py`. This replaces `assets/loom.glb`.

## What is real

- Event order, times, endpoints and the 3,841-cycle total are from the simulator, at the revision in `src/scene.json`.
- Block positions in Mesh, Package, Plan and Detail use the simulator's estimated floorplan. Heights and finishes do not.
- The six feeds, clouds and small squares in Orbit, Film and Art are a visual analogy, not hardware counts.
- Film and Art project AI-generated concept images (`assets/film.png`, made with Veo, and `assets/art.jpg`) onto the model.
- Nothing here was measured on silicon.
