"""Score the test takes: transcription match, length, words per second, longest pause,
and pitch spread (a rough measure of how lively the delivery is)."""
import re
import subprocess
from difflib import SequenceMatcher
from pathlib import Path

import numpy as np
from faster_whisper import WhisperModel

HERE = Path(__file__).parent / "tests"
SR = 16000
ref_text = (HERE / "excerpt.txt").read_text(encoding="utf-8")


def norm(s):
    return re.sub(r"[^a-z0-9' ]+", " ", s.lower().replace("\u2019", "'").replace("-", " ")).split()


def load(p):
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(p), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64)


def pitch_spread(x):
    hop, win = int(0.01 * SR), int(0.04 * SR)
    lo, hi = int(SR / 300), int(SR / 70)
    f0 = []
    for i in range(0, len(x) - win, hop * 2):
        f = x[i:i + win] * np.hanning(win)
        if np.sqrt(np.mean(f ** 2)) < 0.01:
            continue
        ac = np.correlate(f, f, "full")[win - 1:]
        ac /= ac[0] + 1e-12
        k = lo + int(np.argmax(ac[lo:hi]))
        if ac[k] > 0.45:
            f0.append(SR / k)
    st = 12 * np.log2(np.array(f0) / np.median(f0))
    return float(np.std(st)), float(np.median(f0))


m = WhisperModel("small.en", device="cpu", compute_type="int8")
ref = norm(ref_text)
print(f"{'take':<15}{'secs':>6}{'w/s':>6}{'match':>7}{'longest pause':>15}{'pitch spread':>14}")
for f in sorted(HERE.glob("*.mp3")):
    x = load(f)
    segs, _ = m.transcribe(x.astype(np.float32), language="en", word_timestamps=True)
    ws = [w for s in segs for w in s.words]
    hyp = norm(" ".join(w.word for w in ws))
    r = SequenceMatcher(None, ref, hyp).ratio()
    gaps = [(ws[i + 1].start - ws[i].end, ws[i].word.strip()) for i in range(len(ws) - 1)]
    g, after = max(gaps)
    spread, med = pitch_spread(x)
    speech = ws[-1].end - ws[0].start
    print(f"{f.stem:<15}{len(x) / SR:6.1f}{len(ref) / speech:6.2f}{r:7.2f}{g:9.2f} after '{after}'"[:62].ljust(62) + f"{spread:6.2f} st @ {med:.0f} Hz")
    if r < 0.95:
        print("   heard: " + " ".join(hyp)[:220])
