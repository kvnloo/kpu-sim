"""Turn a kpu-run directory into src/scene.json, the viewer's only simulator input.

    python3 tools/import_run.py RUN_DIR --deploy tests/program/deploy/kpu_dmm_2x2.json

Needs tools/trace/dflow_mesh_check.py from this repository (pass --trace-tools to use another checkout).
The 3D layout is drawn for a 2x2 mesh with four compute tiles, so other meshes are refused.
"""
import argparse
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]


def strip_node(block_id):
    return block_id.split("/", 1)[1]


def endpoints(kind, src, src_id, dst_id, lane):
    """Name the two blocks a record connects, in floorplan ids."""
    node = lane.split("/")[0]
    index = re.search(r"\[([0-9]+)\]", node)[1]
    fabric = f"cf[{index}]"
    if kind == "DMA":
        return (lane, f"l3[{dst_id}]") if src == "dram" else (f"l3[{src_id}]", lane)
    if kind == "MESH":
        return f"l3[{src_id}]", f"l3[{dst_id}]"
    if kind == "BLOCK_MOVE":
        return (node, fabric) if src == "l3" else (fabric, node)
    if kind in ("STREAM", "DRAIN"):
        return node, node
    raise ValueError(f"unknown event kind {kind}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("run", type=Path)
    ap.add_argument("--deploy", type=Path, required=True)
    ap.add_argument("--trace-tools", type=Path, default=REPO / "tools/trace")
    ap.add_argument("--out", type=Path, default=HERE.parent / "src/scene.json")
    args = ap.parse_args()
    sys.path.insert(0, str(args.trace_tools))
    import dflow_mesh_check

    def load(path):
        return json.loads(path.read_text())

    structure, run, deck = load(args.run / "structure.json"), load(args.run / "run.json"), load(args.deploy)
    if run["device"] != deck["name"]:
        sys.exit(f"run is for {run['device']}, deployment is {deck['name']}")
    if not run["result"]["finished"] or run["result"]["data_errors"]:
        sys.exit("run did not finish cleanly")

    parts = {
        strip_node(b["id"]): {"rect": [round(x, 6) for x in b["rect"]], "kind": b["kind"]}
        for b in structure["blocks"]
        if b.get("rect")
    }
    if sum(k.startswith("cf[") and "/" not in k for k in parts) != 4:
        sys.exit("the viewer draws a 2x2 mesh only")

    meta, table = dflow_mesh_check.load(args.run / "dflow")
    if meta["time"]["unit"] != "ps":
        sys.exit("expected picosecond records")
    ev, tiles, events = table["events"], table["tiles"], []
    for j, code in enumerate(ev["kind"]):
        t = ev["tile"][j]
        operand = meta["operands"][tiles["operand"][t]]["name"]
        kind = meta["event_kinds"][code]
        lane = strip_node(meta["lanes"][ev["lane"][j]]["block"])
        src, dst = meta["layers"][ev["src"][j]], meta["layers"][ev["dst"][j]]
        a, b = endpoints(kind, src, ev["src_addr"][j] >> 32, ev["dst_addr"][j] >> 32, lane)
        events.append({"kind": kind, "tile": f"{operand}[{tiles['ti'][t]},{tiles['tj'][t]}]", "lane": lane,
                       "from": a, "to": b, "src": src, "dst": dst, "start": ev["cycle"][j], "end": ev["end"][j]})

    mesh = [
        {"a": strip_node(q["from"]), "b": strip_node(q["to"]), "points": q["points"]}
        for q in structure["networks"][0]["links"]
        if q["id"].startswith("mesh_") and "l3[" in q["to"] and "l3[" in q["from"]
    ]
    links = {(m["a"], m["b"]) for m in mesh}
    if not all((e["from"], e["to"]) in links for e in events if e["kind"] == "MESH"):
        sys.exit("a mesh hop uses a link the floorplan does not have")

    scene = {
        "parts": parts, "events": sorted(events, key=lambda e: e["end"]), "mesh": mesh,
        "cycles": run["result"]["kpu_cycles"], "end": meta["time"]["end_ps"],
        "estimated": structure["floorplan"]["estimated"], "revision": run["git"],
        "fabric": deck["cluster"]["compute_tile"]["fabric"], "units": structure["units"],
        "source": structure["provenance"]["details"]["layout"],
    }
    args.out.write_text(json.dumps(scene, separators=(",", ":")))
    print(f"{args.out}: {len(events)} records, {len(parts)} blocks, {scene['cycles']} cycles")


if __name__ == "__main__":
    main()
