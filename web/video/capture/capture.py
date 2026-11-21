"""Scripted, cursor-free browser capture for the demo composition (Playwright + CDP screencast).

Usage (from web/video/):
    WEB_BASE=https://demoyk.com DSF=2 FPS=30 python3 capture/capture.py claim flood story23 news live method challenge
    python3 capture/capture.py --list

Output per scenario: public/capture/<scenario>/
    video.mp4      constant-frame-rate H.264, viewport * DSF pixels (3840x2160 at DSF=2)
    timeline.json  cursor paths, clicks, typing (per-key times), scrolls, named focus boxes and marks,
                   in seconds from the first frame of video.mp4 and in CSS px of the 1920x1080 viewport

Why a screencast instead of record_video: record_video is capped at viewport size and encodes low-bitrate
VP8; CDP Page.startScreencast hands over each compositor frame at device-pixel resolution, so zooms stay sharp.
Headless Chrome draws no cursor. The composition renders one from the logged paths (src/lib/timeline.ts
replays exactly the curves below), which is what makes it smooth.

Human motion, so nothing is a perfectly linear move:
  * every move is a cubic Bezier with randomised bow, a min-jerk speed profile skewed so the hand is quick at
    the start and slow on approach (variable speed), then a short overshoot and a corrective settle;
  * typing has a per-key lognormal cadence, longer after spaces and commas, and rare hesitations;
  * scrolling eases in and out.
Selectors use roles and visible text, not CSS classes, so a restyle does not break the capture.
"""
import base64
import json
import math
import os
import random
import re
import shutil
import subprocess
import sys
import time

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
VIDEO_ROOT = os.path.dirname(HERE)
WEB = os.environ.get("WEB_BASE", "https://demoyk.com")
DSF = float(os.environ.get("DSF", "2"))
FPS = int(os.environ.get("FPS", "30"))
JPEG_Q = int(os.environ.get("JPEG_Q", "85"))  # higher = sharper but slower frames at DSF 2
SEED = int(os.environ.get("SEED", "301"))
VW, VH = 1920, 1080

CLAIM = "Was Jensen Huang's mistress a Chinese spy?"
LIVE_CLAIM = "Is the Fed about to cut interest rates again?"


# ---- motion model (mirrored in src/lib/timeline.ts: keep the two in sync) ------------------------
def min_jerk(u):
    return 10 * u ** 3 - 15 * u ** 4 + 6 * u ** 5


def speed_curve(tau, k):
    """Progress 0..1 for time fraction tau; k < 1 front-loads the speed (quick start, slow approach)."""
    return min_jerk(max(0.0, min(1.0, tau)) ** k)


def bezier(p0, c1, c2, p1, s):
    m = 1 - s
    return (m ** 3 * p0[0] + 3 * m * m * s * c1[0] + 3 * m * s * s * c2[0] + s ** 3 * p1[0],
            m ** 3 * p0[1] + 3 * m * m * s * c1[1] + 3 * m * s * s * c2[1] + s ** 3 * p1[1])


def seg_pos(seg, tau):
    return bezier(seg["p0"], seg["c1"], seg["c2"], seg["p1"], speed_curve(tau, seg["k"]))


def plan_move(rng, start, target):
    """A hand-like path: bowed Bezier to a point slightly past the target, then a short corrective settle."""
    sx, sy = start
    tx, ty = target
    dx, dy = tx - sx, ty - sy
    dist = math.hypot(dx, dy)
    if dist < 6:
        return [{"p0": [sx, sy], "c1": [sx, sy], "c2": [tx, ty], "p1": [tx, ty], "k": 1.0, "dur": 0.12}]
    ux, uy = dx / dist, dy / dist
    nx, ny = -uy, ux
    over = min(26.0, max(5.0, dist * rng.uniform(0.025, 0.07))) if dist > 80 else 0.0
    side = rng.choice([-1, 1])
    ox = tx + ux * over + nx * side * rng.uniform(0, over * 0.5)
    oy = ty + uy * over + ny * side * rng.uniform(0, over * 0.5)
    bow1 = side * dist * rng.uniform(0.03, 0.09)
    bow2 = side * dist * rng.uniform(-0.02, 0.06)
    c1 = [sx + dx * 0.28 + nx * bow1, sy + dy * 0.28 + ny * bow1]
    c2 = [sx + dx * 0.74 + nx * bow2, sy + dy * 0.74 + ny * bow2]
    dur = max(0.42, min(1.15, 0.38 + dist / 1900 + rng.uniform(-0.05, 0.12)))
    segs = [{"p0": [round(sx, 1), round(sy, 1)], "c1": [round(v, 1) for v in c1], "c2": [round(v, 1) for v in c2],
             "p1": [round(ox, 1), round(oy, 1)], "k": round(rng.uniform(0.78, 0.95), 3), "dur": round(dur, 3)}]
    if over > 0:
        mid = [(ox + tx) / 2 + nx * 0.8, (oy + ty) / 2 + ny * 0.8]
        segs.append({"p0": [round(ox, 1), round(oy, 1)], "c1": [round(v, 1) for v in mid], "c2": [round(v, 1) for v in mid],
                     "p1": [round(tx, 1), round(ty, 1)], "k": 1.0, "dur": round(rng.uniform(0.13, 0.22), 3)})
    else:
        segs[0]["p1"] = [round(tx, 1), round(ty, 1)]
    return segs


class Recorder:
    """Drives the page and logs every action against the screencast clock."""

    def __init__(self, page, cdp, frames_dir):
        self.pg, self.cdp, self.frames_dir = page, cdp, frames_dir
        self.rng = random.Random(SEED)
        self.frames = []  # (epoch_seconds, path)
        self.events = []
        self.x, self.y = VW * 0.66, VH * 0.74  # where the cursor rests before the first move
        cdp.on("Page.screencastFrame", self._on_frame)

    # ---- screencast -------------------------------------------------------------------
    def _on_frame(self, ev):
        ts = ev["metadata"].get("timestamp") or time.time()
        path = os.path.join(self.frames_dir, f"{len(self.frames):06d}.jpg")
        with open(path, "wb") as f:
            f.write(base64.b64decode(ev["data"]))
        self.frames.append((ts, path))
        try:
            self.cdp.send("Page.screencastFrameAck", {"sessionId": ev["sessionId"]})
        except Exception:
            pass

    def start(self):
        self.cdp.send("Page.startScreencast", {
            "format": "jpeg", "quality": JPEG_Q, "everyNthFrame": 1,
            "maxWidth": int(VW * DSF), "maxHeight": int(VH * DSF),
        })
        deadline = time.time() + 10
        while not self.frames and time.time() < deadline:
            self.pg.wait_for_timeout(50)
        self.t0 = self.frames[0][0] if self.frames else time.time()
        self.log("cursor", x=self.x, y=self.y)

    def stop(self):
        self.pg.wait_for_timeout(300)
        self.cdp.send("Page.stopScreencast")

    def now(self):
        return round(time.time() - self.t0, 3)

    def log(self, kind, **kw):
        self.events.append({"t": self.now(), "type": kind, **kw})

    # ---- actions ----------------------------------------------------------------------
    def wait(self, ms):
        self.pg.wait_for_timeout(ms)

    def loc(self, target):
        return self.pg.locator(target).first if isinstance(target, str) else target

    def box(self, target):
        loc = self.loc(target)
        loc.wait_for(state="visible", timeout=30000)
        b = loc.bounding_box()
        return {k: round(b[k], 1) for k in ("x", "y", "width", "height")}

    def focus(self, label, target, pad=24):
        """Record a named region (CSS px, viewport coords at this moment) for zoom targets."""
        b = self.box(target)
        self.log("focus", label=label, box={"x": round(b["x"] - pad, 1), "y": round(b["y"] - pad, 1),
                                            "width": round(b["width"] + 2 * pad, 1), "height": round(b["height"] + 2 * pad, 1)})
        return b

    def move_to(self, target, anchor=None):
        """Move like a hand. `target` is a locator/selector or an (x, y) tuple. anchor=(fx, fy) inside the box;
        default is a slightly random point near the middle, never the exact centre."""
        if isinstance(target, tuple):
            tx, ty = target
        else:
            b = self.box(target)
            fx, fy = anchor or (self.rng.uniform(0.38, 0.62), self.rng.uniform(0.4, 0.6))
            tx, ty = b["x"] + b["width"] * fx, b["y"] + b["height"] * fy
        segs = plan_move(self.rng, (self.x, self.y), (tx, ty))
        t_start = self.now()
        for seg in segs:
            w0 = time.time()
            while True:  # time-based, so each segment takes exactly seg["dur"] even when CDP calls are slow
                raw = min(1.0, (time.time() - w0) / seg["dur"])
                px, py = seg_pos(seg, raw)
                self.pg.mouse.move(px, py)
                if raw >= 1.0:
                    break
                self.pg.wait_for_timeout(8)
        self.x, self.y = tx, ty
        self.events.append({"t": t_start, "type": "move", "t1": self.now(), "segs": segs,
                            "from": segs[0]["p0"], "to": [round(tx, 1), round(ty, 1)]})

    def click(self, target=None, anchor=None):
        if target is not None:
            self.move_to(target, anchor=anchor)
        self.pg.wait_for_timeout(int(self.rng.uniform(90, 190)))
        self.log("click", x=round(self.x, 1), y=round(self.y, 1))
        self.pg.mouse.down()
        self.pg.wait_for_timeout(int(self.rng.uniform(55, 95)))
        self.pg.mouse.up()

    def type(self, text, wpm_scale=1.0, target=None):
        """Per-key lognormal cadence; pauses after spaces/commas; a rare hesitation."""
        t_start = self.now()
        keys = []
        rng = self.rng
        self.pg.wait_for_timeout(int(rng.uniform(180, 320)))
        sched = time.time()  # keys fire on a schedule, so CDP latency doesn't stretch the cadence
        t_first = sched
        for i, ch in enumerate(text):
            d = rng.lognormvariate(math.log(52), 0.30) * wpm_scale
            if ch == " ":
                d += rng.uniform(20, 70)
            if i > 0 and text[i - 1] in ",;":
                d += rng.uniform(90, 170)
            if i > 2 and rng.random() < 0.06:
                d += rng.uniform(140, 260)
            self.pg.keyboard.type(ch)
            keys.append(self.now())
            sched += d / 1000
            lag = sched - time.time()
            if lag > 0:
                self.pg.wait_for_timeout(int(lag * 1000))
        ev = {"t": t_start, "type": "type", "t1": self.now(), "text": text, "keys": keys}
        if target is not None:
            ev["box"] = self.box(target)
        self.events.append(ev)

    def scroll(self, dy, duration_ms=1100):
        """Eased wheel scroll: time-based, in-out, so the page glides rather than steps."""
        t_start = self.now()
        w0 = time.time()
        done = 0.0
        dur = duration_ms / 1000
        while True:
            raw = min(1.0, (time.time() - w0) / dur)
            s = min_jerk(raw)
            step = dy * s - done
            if abs(step) >= 0.5:
                self.pg.mouse.wheel(0, step)
                done += step
            if raw >= 1.0:
                break
            self.pg.wait_for_timeout(12)
        self.events.append({"t": t_start, "type": "scroll", "t1": self.now(), "dy": dy})

    def mark(self, label):
        """Free-form marker the edit can refer to (e.g. 'result')."""
        self.log("mark", label=label)


# ---- scenarios ------------------------------------------------------------------------
# Each scenario is one continuous take. The edit cuts segments out of it by mark/focus/click refs.
def button(pg, pattern):
    return pg.get_by_role("button", name=re.compile(pattern)).first


def check_button(pg):
    return pg.get_by_role("button", name=re.compile(r"^Check")).first


def sorter(pg):
    # the "Volume vs. voices" block: heading + step buttons + the dots
    return pg.locator("section", has=pg.get_by_role("heading", name=re.compile("Volume vs. voices"))).first


def scenario_claim(r):
    """Home -> type the flagship claim -> Check -> result -> scroll to the dot sorter -> steps 1..4."""
    pg = r.pg
    pg.goto(WEB + "/", wait_until="networkidle")
    r.start()
    r.mark("home")
    r.wait(700)
    r.focus("form", pg.locator("textarea"), pad=40)
    r.click(pg.locator("textarea"), anchor=(0.3, 0.3))
    r.mark("typing")
    r.type(CLAIM, target="textarea")
    r.wait(420)
    r.click(check_button(pg))
    pg.wait_for_url(re.compile(r".*/claim/[0-9a-f]+"), timeout=90000)
    h1 = pg.locator("h1", has_text="Bluesky posts make this claim")
    h1.wait_for(state="visible", timeout=90000)
    r.wait(1100)  # the headline counts up to 443
    r.mark("result")
    r.focus("headline", h1)
    r.move_to((VW * 0.80, VH * 0.34))  # park the cursor off the text
    r.wait(1900)
    r.mark("scroll-start")
    r.scroll(520, duration_ms=1300)
    r.wait(300)
    hb = r.box(pg.get_by_role("heading", name=re.compile("Volume vs. voices")).first)
    r.log("focus", label="sorter", box={"x": 380, "y": round(hb["y"] - 20, 1), "width": 1160, "height": 560})
    r.mark("sorter")
    r.wait(700)
    for i, name in enumerate(["Volume", "Narratives", "Likely automated", "Without them"]):
        r.click(button(pg, name))
        r.mark(f"step-{i + 1}")
        r.wait(1900)
    r.mark("end")


def scenario_flood(r):
    """Story chapter 1: the replay of the week, posts per hour. Mostly a held shot so the zoom can move."""
    pg = r.pg
    pg.goto(WEB + "/story?ch=1", wait_until="networkidle")
    r.start()
    r.mark("story1")
    r.wait(400)
    h1 = pg.get_by_role("heading", level=1).first
    r.focus("headline", h1)
    r.log("focus", label="replay", box={"x": 380, "y": 330, "width": 1160, "height": 650})
    r.move_to((VW * 0.86, VH * 0.58))
    r.wait(3000)
    r.mark("replay-run")
    r.wait(11000)
    r.mark("end")


def scenario_story23(r):
    """Chapter 2 (4.5%, one in 22) then chapter 3 (narratives: 7.7% board/succession, 4.8% defending Huang)."""
    pg = r.pg
    pg.goto(WEB + "/story?ch=2", wait_until="networkidle")
    r.start()
    r.mark("story2")
    r.wait(500)
    r.focus("headline2", pg.get_by_role("heading", level=1).first)
    r.log("focus", label="est", box={"x": 380, "y": 360, "width": 1160, "height": 470})
    r.move_to((VW * 0.78, VH * 0.62))
    r.wait(5200)
    r.mark("to-ch3")
    r.click(pg.get_by_role("link", name=re.compile("Where it was")).first)
    pg.get_by_role("heading", level=1).filter(has_text="Posts relaying the news").wait_for(state="visible", timeout=20000)
    r.wait(900)
    r.mark("story3")
    r.focus("headline3", pg.get_by_role("heading", level=1).first)
    top = pg.get_by_role("button", name=re.compile(r"^7\.7%")).first.bounding_box()
    bot = pg.get_by_role("button", name=re.compile(r"^0\.4%")).first.bounding_box()
    r.log("focus", label="bars-all", box={"x": 382, "y": round(top["y"] - 70, 1), "width": 1196,
                                          "height": round(bot["y"] + bot["height"] - top["y"] + 120, 1)})
    r.log("focus", label="rows-low", box={"x": 382, "y": 750, "width": 1196, "height": 270})
    r.wait(800)
    r.mark("bars")
    r.move_to(pg.get_by_role("button", name=re.compile(r"^7\.7%")).first, anchor=(1.6, 0.5))
    r.wait(1500)
    r.mark("defending")
    r.move_to(pg.get_by_role("button", name=re.compile(r"^4\.8%")).first, anchor=(1.6, 0.5))
    r.wait(3200)
    r.mark("end")


def scenario_news(r):
    """Chapter 4: hedging share, newsroom headlines 54%, link shares 50%, own words 29%."""
    pg = r.pg
    pg.goto(WEB + "/story?ch=4", wait_until="networkidle")
    r.start()
    r.mark("story4")
    r.wait(600)
    r.focus("headline4", pg.get_by_role("heading", level=1).first)
    r.focus("hedge", pg.locator("text=Newsroom headlines").first.locator("xpath=ancestor::div[contains(@class,'g-hedge')][1]"), pad=30)
    r.move_to((VW * 0.90, VH * 0.82))
    r.wait(2400)
    r.mark("bars")
    r.wait(9000)
    r.mark("end")


def scenario_live(r):
    """A story that is not cached: type, Check, the real progress steps, the result. ~20 s of waiting is sped up in the edit."""
    pg = r.pg
    pg.goto(WEB + "/", wait_until="networkidle")
    r.start()
    r.mark("home")
    r.wait(500)
    r.click(pg.locator("textarea"), anchor=(0.3, 0.3))
    r.type(LIVE_CLAIM, target="textarea")
    r.wait(380)
    r.click(check_button(pg))
    r.mark("submitted")
    pg.get_by_role("heading", name=re.compile("Checking Bluesky")).wait_for(state="visible", timeout=15000)
    r.mark("progress")
    r.focus("steps", pg.locator("ol").first, pad=40)
    r.move_to((VW * 0.80, VH * 0.45))
    h1 = pg.locator("h1", has_text="Bluesky posts make this claim")
    try:
        h1.wait_for(state="visible", timeout=120000)
    except Exception:
        h1 = pg.get_by_role("heading", level=1).first
        h1.wait_for(state="visible", timeout=20000)
    r.wait(500)
    r.mark("result")
    r.focus("headline", h1)
    r.wait(3800)
    r.mark("end")


def scenario_method(r):
    """Chapter 6: the hand check (46 of 50). The held-out test sentence sits below the fold on purpose."""
    pg = r.pg
    pg.goto(WEB + "/story?ch=6", wait_until="networkidle")
    r.start()
    r.mark("story6")
    r.wait(600)
    r.focus("headline6", pg.get_by_role("heading", level=1).first)
    r.move_to((VW * 0.88, VH * 0.70))
    r.wait(2600)
    r.mark("squares")
    r.wait(9500)
    r.mark("end")


def scenario_challenge(r):
    """The game: public accounts only (each card is labelled 'Public account')."""
    pg = r.pg
    pg.goto(WEB + "/challenge", wait_until="networkidle")
    r.start()
    r.mark("challenge")
    r.wait(700)
    r.focus("question", pg.get_by_role("heading", name=re.compile("Is this account likely automated")).first, pad=60)
    r.move_to(button(pg, "Probably a person"))
    r.wait(600)
    r.click()
    r.mark("answered")
    r.wait(3200)
    r.mark("end")


SCENARIOS = {
    "claim": scenario_claim, "flood": scenario_flood, "story23": scenario_story23, "news": scenario_news,
    "live": scenario_live, "method": scenario_method, "challenge": scenario_challenge,
}


def encode(frames, t0, t_end, out_mp4, fps):
    """Resample variable-rate screencast frames onto a constant fps grid via the concat demuxer."""
    frames = sorted(frames)  # screencast frames can arrive slightly out of order
    lst = out_mp4 + ".txt"
    n = max(1, int(math.ceil((t_end - t0) * fps)))
    idx, chosen = 0, []
    for k in range(n):
        t = t0 + k / fps
        while idx + 1 < len(frames) and frames[idx + 1][0] <= t:
            idx += 1
        chosen.append(frames[idx][1])
    with open(lst, "w") as f:
        run_path, run_len = chosen[0], 0
        for p in chosen + [None]:
            if p == run_path:
                run_len += 1
                continue
            f.write(f"file '{run_path}'\nduration {run_len / fps:.6f}\n")
            run_path, run_len = p, 1
        f.write(f"file '{chosen[-1]}'\n")
    subprocess.run([
        "ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", lst,
        "-vf", f"fps={fps},format=yuv420p", "-c:v", "libx264", "-preset", "medium", "-crf", "14",
        "-movflags", "+faststart", out_mp4], check=True)
    os.remove(lst)
    return n / fps


def run(name):
    out_dir = os.path.join(VIDEO_ROOT, "public", "capture", name)
    frames_dir = os.path.join(os.environ.get("TMPDIR", "/tmp"), f"sbt_capture_{name}")
    shutil.rmtree(frames_dir, ignore_errors=True)
    os.makedirs(frames_dir)
    os.makedirs(out_dir, exist_ok=True)
    wall0 = time.time()
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", args=["--hide-scrollbars", "--force-color-profile=srgb",
                                                       # without this the screencast ships DIP-size (1920) frames
                                                       f"--force-device-scale-factor={DSF:g}"])
        ctx = b.new_context(viewport={"width": VW, "height": VH}, device_scale_factor=DSF)
        pg = ctx.new_page()
        cdp = ctx.new_cdp_session(pg)
        r = Recorder(pg, cdp, frames_dir)
        try:
            SCENARIOS[name](r)
            t_end = time.time()
            r.stop()
        finally:
            b.close()
    frames = r.frames
    duration = encode(frames, r.t0, t_end, os.path.join(out_dir, "video.mp4"), FPS)
    sf = sorted(frames)
    gaps = [b_[0] - a[0] for a, b_ in zip(sf, sf[1:])]
    timeline = {
        "scenario": name, "web": WEB, "viewport": {"width": VW, "height": VH}, "dsf": DSF,
        "fps": FPS, "duration": round(duration, 3), "events": r.events,
        "stats": {"frames": len(frames), "max_gap_s": round(max(gaps), 3) if gaps else None,
                  "capture_wall_s": round(time.time() - wall0, 1)},
    }
    with open(os.path.join(out_dir, "timeline.json"), "w") as f:
        json.dump(timeline, f, indent=1)
    shutil.rmtree(frames_dir, ignore_errors=True)
    print(json.dumps({"scenario": name, "duration": timeline["duration"], "events": len(r.events), **timeline["stats"]}))


def main():
    names = sys.argv[1:]
    if not names or names == ["--list"]:
        print("scenarios:", ", ".join(SCENARIOS))
        return
    for n in names:
        run(n)


if __name__ == "__main__":
    main()
