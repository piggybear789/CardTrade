"""STT check of the assembled vo.wav against the script, and a compact word list."""
import json
import re
import subprocess
from difflib import SequenceMatcher
from pathlib import Path

import numpy as np

HERE = Path(__file__).parent


def norm(s):
    return re.sub(r"[^a-z0-9' ]+", " ", s.lower().replace("\u2019", "'")).split()


tl = json.loads((HERE / "timeline.json").read_text())
from faster_whisper import WhisperModel
m = WhisperModel("small.en", device="cpu", compute_type="int8")
raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(HERE / "vo.wav"), "-f", "f32le", "-ac", "1", "-ar", "16000", "-"],
                     capture_output=True, check=True).stdout
segs, _ = m.transcribe(np.frombuffer(raw, np.float32), language="en", word_timestamps=True)
heard = [(w.word.strip(), w.start, w.end) for s in segs for w in s.words]
for p in tl["paragraphs"]:
    ref = norm(" ".join(w["w"] for w in tl["words"] if w["p"] == p["id"]))
    hyp = norm(" ".join(w for w, a, b in heard if a >= p["t0"] - 0.3 and b <= p["t1"] + 0.3))
    r = SequenceMatcher(None, ref, hyp).ratio()
    print(f"{p['id']:<8} match {r:.2f}" + ("" if r > 0.92 else "  heard: " + " ".join(hyp)[:100]))
with open(HERE / "words.txt", "w", encoding="utf-8") as f:
    for p in tl["paragraphs"]:
        f.write(p["id"] + ": " + " ".join(f"{w['w']}@{w['t0']:.2f}" for w in tl["words"] if w["p"] == p["id"]) + "\n")
print("wrote words.txt")
