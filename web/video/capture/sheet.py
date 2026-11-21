"""Contact sheet of a capture: python3 capture/sheet.py <scenario> [n]  -> $TMPDIR/sheet_<scenario>.png"""
import json, os, subprocess, sys
from PIL import Image
name = sys.argv[1]; n = int(sys.argv[2]) if len(sys.argv) > 2 else 6
d = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "capture", name)
dur = json.load(open(d + "/timeline.json"))["duration"]; tmp = os.environ.get("TMPDIR", "/tmp")
ims = []
for i in range(n):
    t = dur * (i + 0.5) / n; p = f"{tmp}/s_{name}_{i}.png"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", f"{t:.2f}", "-i", d + "/video.mp4", "-frames:v", "1", "-vf", "scale=800:-1", p], check=True)
    ims.append(Image.open(p))
w, h = ims[0].size; cols = 2; rows = (n + 1) // 2
m = Image.new("RGB", (w * cols, h * rows), "white")
for i, im in enumerate(ims): m.paste(im, ((i % cols) * w, (i // cols) * h))
out = f"{tmp}/sheet_{name}.png"; m.save(out); print(out)
