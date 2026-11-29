"""Precise beat grid of a music take from its kick (low-band onsets): best period and phase
over a span, then the downbeats nearest to given times. Usage: grid.py <file> <from> <to> [t ...]"""
import subprocess
import sys
from pathlib import Path
import numpy as np

HERE = Path(__file__).parent
SR = 22050
WIN = 1024
HOP = 110  # 5 ms

name, a, b = sys.argv[1], float(sys.argv[2]), float(sys.argv[3])
ts = [float(v) for v in sys.argv[4:]]
raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(HERE / name), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"],
                     capture_output=True, check=True).stdout
x = np.frombuffer(raw, np.float32).astype(np.float64)
frames = np.lib.stride_tricks.sliding_window_view(np.pad(x, (0, WIN)), WIN)[::HOP]
spec = np.abs(np.fft.rfft(frames * np.hanning(WIN), axis=1))
freqs = np.fft.rfftfreq(WIN, 1 / SR)
fps = SR / HOP
low = np.log1p(spec[:, (freqs > 30) & (freqs < 120)].sum(axis=1))
kick = np.maximum(np.diff(low, prepend=low[0]), 0)
allb = np.maximum(np.diff(np.log1p(spec), axis=0, prepend=np.log1p(spec[:1])), 0).sum(axis=1)


def score(env, period, phase):
    k0, k1 = int(np.ceil((a - phase) / period)), int((b - phase) / period)
    idx = (phase + np.arange(k0, k1 + 1) * period) * fps
    idx = idx[(idx >= 0) & (idx < len(env) - 1)].astype(int)
    return env[idx].sum() + env[np.minimum(idx + 1, len(env) - 1)].sum()


best = (0, 0, 0)
for period in np.arange(0.490, 0.510, 0.0002):
    for phase in np.arange(0, period, 0.005):
        s = score(kick, period, phase)
        if s > best[0]:
            best = (s, period, phase)
_, P, PH = best
# refine
for period in np.arange(P - 0.0004, P + 0.0004, 0.00002):
    for phase in np.arange(PH - 0.01, PH + 0.01, 0.001):
        s = score(kick, period, phase)
        if s > best[0]:
            best = (s, period, phase)
_, P, PH = best
print(f"{name}: beat {P:.5f}s ({60 / P:.2f} bpm), kick phase {PH:.3f}s, bar {4 * P:.4f}s")
# which of the 4 beat positions carries the accents (crash / big onsets) -> downbeat
acc = [0.0] * 4
for k in range(int((a - PH) / P), int((b - PH) / P)):
    t = PH + k * P
    i = int(t * fps)
    acc[k % 4] += allb[max(0, i - 2):i + 3].max()
down = int(np.argmax(acc))
print("  accent per beat slot:", " ".join(f"{v:.0f}" for v in acc), f"-> downbeats at beat slot {down}")
for t in ts:
    k = round((t - PH) / P)
    while k % 4 != down:
        k += 1 if ((t - PH) / P) > k else -1
    print(f"  near {t:.2f}: beat {PH + round((t - PH) / P) * P:.3f}, downbeat {PH + k * P:.3f}")
