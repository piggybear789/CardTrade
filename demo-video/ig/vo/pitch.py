"""Per-paragraph pitch spread (expressiveness) and loudness for each take.
Autocorrelation F0 on 40 ms frames; spread = std of voiced F0 in semitones."""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).parent
SR = 16000


def load(p):
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(p), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64)


def f0_track(x):
    hop, win = int(0.01 * SR), int(0.04 * SR)
    lo, hi = int(SR / 300), int(SR / 70)
    out = []
    for i in range(0, len(x) - win, hop):
        f = x[i:i + win] * np.hanning(win)
        e = np.sqrt(np.mean(f ** 2))
        if e < 0.01:
            out.append((i / SR, np.nan, e)); continue
        ac = np.correlate(f, f, "full")[win - 1:]
        ac /= ac[0] + 1e-12
        k = lo + int(np.argmax(ac[lo:hi]))
        out.append((i / SR, SR / k if ac[k] > 0.45 else np.nan, e))
    return np.array(out)


def main(takes):
    script = json.loads((HERE.parent / "script.json").read_text(encoding="utf-8"))
    ids = [p["id"] for p in script["paragraphs"]]
    for name in takes:
        words = json.loads((HERE / f"{name}.words.json").read_text())
        tr = f0_track(load(HERE / f"{name}.mp3"))
        cells = []
        for i, pid in enumerate(ids):
            pw = [w for w in words if w["p"] == i]
            t0, t1 = pw[0]["t0"], pw[-1]["t1"]
            seg = tr[(tr[:, 0] >= t0) & (tr[:, 0] <= t1)]
            f = seg[:, 1][~np.isnan(seg[:, 1])]
            st = 12 * np.log2(f / np.median(f)) if len(f) else np.array([0])
            db = 20 * np.log10(np.mean(seg[:, 2]) + 1e-9)
            cells.append(f"{pid}:{np.median(f):.0f}Hz/{np.std(st):.1f}st/{db:.0f}dB")
        print(name + "  " + "  ".join(cells))


if __name__ == "__main__":
    main(sys.argv[1:])
