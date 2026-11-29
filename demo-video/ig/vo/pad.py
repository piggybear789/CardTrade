"""Open extra pauses in the assembled voice-over, after it has been built by assemble.py.

    uv run --with numpy python pad.py

Each pause is inserted at the quietest 10 ms of the gap after a word, as digital silence,
and every later word in timeline.json moves by the same amount. The edit (remotion/src/edit.ts)
and the mix (audio/mix2.py) are anchored to words, so they follow.

Runs once: timeline.json records the pads it was given and the script refuses to pad twice.
To change the pads, restore vo.wav and timeline.json from git first.
"""
import json
import shutil
import wave
from pathlib import Path

import numpy as np

HERE = Path(__file__).parent
SR = 48000
# (paragraph, word as written, nth occurrence) -> extra seconds of silence after it
PADS = {
    # hook: room for the "you pay, they vanish" exchange before "Then they disappear.", and
    # for "Sent A$1,200. Got nothing." to be read. Keep the hook's total at exactly 2.0 s:
    # mix2.py repeats one 2 s bar of the intro music to cover it.
    ("hook", "photos.", 1): 1.50,
    ("hook", "disappear.", 1): 0.50,
    # private deals: one idea per beat, with time to read each screen
    ("deal", "Instagram?", 1): 0.60,
    ("deal", "price,", 1): 0.50,
    ("deal", "link.", 1): 0.80,
    ("deal", "protection,", 1): 0.60,
    ("deal", "public.", 1): 0.50,
}

tl_path = HERE / "timeline.json"
TL = json.loads(tl_path.read_text(encoding="utf-8"))
if TL.get("pads"):
    raise SystemExit("timeline.json is already padded; restore vo.wav and timeline.json from git first")

with wave.open(str(HERE / "vo.wav"), "rb") as w:
    assert w.getframerate() == SR and w.getnchannels() == 1 and w.getsampwidth() == 2
    x = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").copy()

words = TL["words"]
cuts = []  # (sample index, seconds, index of the first word after it)
for (pid, word, nth), extra in PADS.items():
    hits = [i for i, w in enumerate(words) if w["p"] == pid and w["w"] == word]
    i = hits[nth - 1]
    a, b = words[i]["t1"], (words[i + 1]["t0"] if i + 1 < len(words) else TL["duration"])
    ia, ib, win = int(a * SR), int(b * SR), int(0.01 * SR)
    seg = x[ia:ib].astype(np.float64)
    if len(seg) <= win:
        raise SystemExit(f"{pid}:{word} has no gap to open")
    rms = np.sqrt(np.convolve(seg ** 2, np.ones(win) / win, mode="valid"))
    k = ia + int(np.argmin(rms)) + win // 2
    db = 20 * np.log10(rms.min() / 32768 + 1e-12)
    print(f"{pid}:{word} gap {b - a:.2f}s, +{extra:.2f}s at {k / SR:.3f}s ({db:.0f} dBFS)")
    cuts.append((k, extra, i + 1))

cuts.sort()
out, last = [], 0
for k, extra, _ in cuts:
    out += [x[last:k], np.zeros(int(round(extra * SR)), dtype="<i2")]
    last = k
out.append(x[last:])
y = np.concatenate(out)

shift = np.zeros(len(words))
for _, extra, first in cuts:
    shift[first:] += extra
for w, s in zip(words, shift):
    w["t0"] = round(w["t0"] + s, 3)
    w["t1"] = round(w["t1"] + s, 3)
for para in TL.get("paragraphs", []):
    idx = [i for i, w in enumerate(words) if w["p"] == para["id"]]
    s0, s1 = shift[idx[0]], shift[idx[-1]]
    para["t0"], para["t1"] = words[idx[0]]["t0"], words[idx[-1]]["t1"]
    para["clip0"] = round(para["clip0"] + s0, 3)
    para["clip1"] = round(para["clip1"] + s1, 3)
total = sum(e for _, e, _ in cuts)
TL["duration"] = round(TL["duration"] + total, 3)
TL["pads"] = [{"p": p, "w": w, "nth": n, "s": s} for (p, w, n), s in PADS.items()]

with wave.open(str(HERE / "vo.wav"), "wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes(y.tobytes())
tl_path.write_text(json.dumps(TL), encoding="utf-8")
shutil.copy(tl_path, HERE.parent / "remotion" / "src" / "data" / "timeline.json")
print(f"+{total:.2f}s, {TL['duration']:.2f}s total; copied timeline.json to remotion/src/data/")
