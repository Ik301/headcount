"""ElevenLabs Music candidates for the demo bed. Usage: python3 music/gen_music.py            (generates A and B)
Reads ELEVENLABS_API_KEY from ~/.hermes/.env (never printed). Writes public/music/cand-{a,b}.mp3 + .json.
Plan note: Creator plan, API access yes, individual use only, online commercial use permitted (not film/TV/radio),
no attribution required (music-terms Exhibit A, checked Nov 15 2026)."""
import json, os, sys, urllib.request, urllib.error
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(os.path.dirname(HERE), "public", "music")
COMMON = ("Instrumental underscore for a documentary about reading data. About 80 bpm, steady and understated, "
          "dry close-mic'd room sound with a little tape warmth. Sparse arrangement with lots of space between notes. "
          "One slow evolving idea, no chorus, no build, no risers, no drop, no cymbal swells, no synth pads, no electronic drums, "
          "no vocals, no choir. Stays quiet enough to sit under a narrator.")
CANDS = {
  "a": "Nylon-string guitar playing a simple fingerpicked pattern in a minor-leaning key, soft brushed snare, a single upright bass note every bar. " + COMMON,
  "b": "Felt-muted upright piano with a few unhurried chords and sparse single-note melody, soft brushes on a snare, warm low double bass. " + COMMON,
}
def key():
    for l in open(os.path.expanduser("~/.hermes/.env")):
        if l.startswith("ELEVENLABS_API_KEY="): return l.split("=",1)[1].strip().strip("'\"")
    sys.exit("no key")
def gen(name, prompt, ms=135000, model="music_v2_5"):
    body = {"prompt": prompt, "music_length_ms": ms, "model_id": model, "force_instrumental": True}
    req = urllib.request.Request("https://api.elevenlabs.io/v1/music?output_format=mp3_44100_192", data=json.dumps(body).encode(), method="POST",
        headers={"xi-api-key": key(), "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=280) as r:
            audio = r.read(); hdr = {k: v for k, v in r.headers.items() if k.lower().startswith(("x-", "song"))}
    except urllib.error.HTTPError as e:
        sys.exit(f"{name}: HTTP {e.code} {e.read()[:500]!r}")
    os.makedirs(OUT, exist_ok=True)
    open(os.path.join(OUT, f"cand-{name}.mp3"), "wb").write(audio)
    json.dump({"prompt": prompt, "ms": ms, "model": model, "headers": hdr}, open(os.path.join(OUT, f"cand-{name}.json"), "w"), indent=1)
    print(name, len(audio), "bytes", hdr)
if __name__ == "__main__":
    for n in (sys.argv[1:] or CANDS): gen(n, CANDS[n])
