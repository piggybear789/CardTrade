"""How clean is each paragraph cut in vo.wav? Loudness of the first and last 40 ms of each
clip (a loud edge is a click or a clipped word) and of the take's audio just before the cut."""
import json
import subprocess
from pathlib import Path

import numpy as np

HERE = Path(__file__).parent
SR = 48000
raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(HERE / "vo.wav"), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"],
                     capture_output=True, check=True).stdout
x = np.frombuffer(raw, np.float32).astype(np.float64)
tl = json.loads((HERE / "timeline.json").read_text())


def db(a, b):
    seg = x[int(a * SR):int(b * SR)]
    return 20 * np.log10(np.sqrt(np.mean(seg ** 2)) + 1e-9) if len(seg) else -99


for p in tl["paragraphs"]:
    c0, c1 = p["clip0"], p["clip1"]
    s, e = db(c0, c0 + 0.04), db(c1 - 0.04, c1)
    flag = "  <- loud start" if s > -45 else ""
    flag += "  <- loud end" if e > -45 else ""
    print(f"{p['id']:<8} clip {c0:7.2f}-{c1:7.2f}  first 40 ms {s:5.0f} dB, last 40 ms {e:5.0f} dB, lead before first word {p['t0'] - c0:.2f}s{flag}")
