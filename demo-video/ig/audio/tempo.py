"""Estimate tempo and beat phase of a music take (spectral-flux onsets + autocorrelation)."""
import subprocess
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).parent
SR = 22050
HOP = 220  # 10 ms


def onsets(x):
    win = 1024
    frames = np.lib.stride_tricks.sliding_window_view(np.pad(x, (0, win)), win)[::HOP]
    spec = np.abs(np.fft.rfft(frames * np.hanning(win), axis=1))
    flux = np.maximum(np.diff(np.log1p(spec), axis=0), 0).sum(axis=1)
    flux = flux - np.convolve(flux, np.ones(50) / 50, mode="same")
    return np.maximum(flux, 0)


for name in sys.argv[1:]:
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(HERE / name), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"],
                         capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).astype(np.float64)
    o = onsets(x)
    fps = SR / HOP
    seg = o[int(14 * fps):int(86 * fps)]
    ac = np.correlate(seg, seg, "full")[len(seg) - 1:]
    lags = np.arange(len(ac)) / fps
    ok = (lags > 0.35) & (lags < 0.95)
    best = lags[ok][np.argmax(ac[ok])]
    # refine phase on the whole groove
    period = best
    phases = np.linspace(0, period, 120, endpoint=False)
    score = [sum(o[int((p + k * period) * fps)] for k in range(int(14 / period), int(86 / period)) if int((p + k * period) * fps) < len(o)) for p in phases]
    ph = phases[int(np.argmax(score))]
    print(f"{name}: beat {period:.3f}s = {60 / period:.1f} bpm, phase {ph:.3f}s; bar(4) {4 * period:.3f}s")
    beats = [ph + k * period for k in range(int(80 / period), int(92 / period))]
    print("  beats 80-92s: " + " ".join(f"{b:.2f}" for b in beats))
