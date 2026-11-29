"""Open pauses inside an assembled voice-over without re-cutting the takes.

Inserts silence at the quietest point after a word (only where the track is really
silent) and shifts every later word and paragraph time. Reads and writes vo.wav and
timeline.json, so run it once on the assembled track, after assemble.py.

v3: room between the private-deal steps (chat, price, link) so the picture can follow.
Usage: uv run --with numpy python retime.py
"""
import json
import wave
from pathlib import Path

import numpy as np

HERE = Path(__file__).parent
SR = 48000
QUIET_DB = -48
# (paragraph, word as written) -> wanted gap after it, in seconds
GAPS = {("deal", "Instagram?"): 0.80, ("deal", "deal,"): 0.55, ("deal", "price,"): 0.55, ("deal", "link."): 0.80}


def quietest(x, a, b, w=0.012):
    ia, ib, n = int(a * SR), int(b * SR), int(w * SR)
    c = np.concatenate([[0.0], np.cumsum(x[ia:ib] ** 2)])
    s = np.arange(0, (ib - ia) - n, int(0.001 * SR))
    e = (c[s + n] - c[s]) / n
    k = int(np.argmin(e))
    return ia + int(s[k]) + n // 2, 10 * np.log10(e[k] + 1e-18)


def main():
    with wave.open(str(HERE / "vo.wav")) as f:
        assert f.getframerate() == SR and f.getnchannels() == 1
        x = np.frombuffer(f.readframes(f.getnframes()), "<i2").astype(np.float64) / 32767
    tl = json.loads((HERE / "timeline.json").read_text())
    ws = tl["words"]
    inserts = []  # (sample index, seconds, time)
    for k in range(len(ws) - 1):
        want = GAPS.get((ws[k]["p"], ws[k]["w"]))
        if want is None:
            continue
        gap = ws[k + 1]["t0"] - ws[k]["t1"]
        if want - gap < 0.03:
            continue
        i, db = quietest(x, ws[k]["t1"] - 0.05, ws[k + 1]["t0"] + 0.05)
        if db > QUIET_DB:
            print(f"{ws[k]['w']}: gap {gap:.2f} kept, no silence ({db:.0f} dB)")
            continue
        inserts.append((i, want - gap, i / SR))
        print(f"{ws[k]['w']}: gap {gap:.2f} -> {want:.2f} at {i / SR:.3f} s ({db:.0f} dB)")
    pieces, start = [], 0
    for i, d, _ in inserts:
        pieces += [x[start:i], np.zeros(int(round(d * SR)))]
        start = i
    pieces.append(x[start:])
    y = np.concatenate(pieces)

    def sh(t):
        return round(t + sum(d for _, d, at in inserts if at < t), 3)

    for w in ws:
        w["t0"], w["t1"] = sh(w["t0"]), sh(w["t1"])
    for p in tl["paragraphs"]:
        for key in ("t0", "t1", "clip0", "clip1"):
            p[key] = sh(p[key])
    tl["duration"] = round(len(y) / SR, 3)
    with wave.open(str(HERE / "vo.wav"), "wb") as f:
        f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR)
        f.writeframes((np.clip(y, -1, 1) * 32767).astype("<i2").tobytes())
    (HERE / "timeline.json").write_text(json.dumps(tl, indent=1))
    print(f"added {sum(d for _, d, _ in inserts):.2f} s, total {tl['duration']:.3f} s")


if __name__ == "__main__":
    main()
