"""Print a capture's marks/clicks/typing: python3 capture/events.py claim"""
import json, sys, os
d = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "capture", sys.argv[1], "timeline.json")
tl = json.load(open(d)); print(sys.argv[1], "duration", tl["duration"], tl["stats"])
for e in tl["events"]:
    k = e["type"]
    if k in ("mark", "click"): print(f'{e["t"]:7.2f}  {k:6} {e.get("label","")}')
    elif k in ("type", "scroll"): print(f'{e["t"]:7.2f}  {k:6} -> {e["t1"]:.2f}')
    elif k == "move": print(f'{e["t"]:7.2f}  move   -> {e["t1"]:.2f}  {len(e.get("segs",[]))} seg')
