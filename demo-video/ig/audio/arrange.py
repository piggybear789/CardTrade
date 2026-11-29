"""Per-2-second arrangement summary of a music take: loudness, bass, drums (onset strength)
and brightness, to find intros, drops, breaks and the ending without listening."""
import subprocess
import sys
from pathlib import Path
import numpy as np

HERE = Path(__file__).parent
SR = 22050
WIN = 2048
HOP = 512


def load(name):
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(HERE / name), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64)


for name in sys.argv[1:]:
    x = load(name)
    frames = np.lib.stride_tricks.sliding_window_view(np.pad(x, (0, WIN)), WIN)[::HOP]
    spec = np.abs(np.fft.rfft(frames * np.hanning(WIN), axis=1))
    freqs = np.fft.rfftfreq(WIN, 1 / SR)
    fps = SR / HOP
    bass = spec[:, freqs < 150].sum(axis=1)
    high = spec[:, freqs > 5000].sum(axis=1)
    tot = spec.sum(axis=1) + 1e-9
    cent = (spec * freqs).sum(axis=1) / tot
    flux = np.maximum(np.diff(np.log1p(spec), axis=0), 0).sum(axis=1)
    flux = np.concatenate([[0], flux])
    rms = np.sqrt(np.mean(frames ** 2, axis=1))
    dur = len(x) / SR
    print(f"{name}  ({dur:.1f}s)   t: dB  bass  hi  drums  centroid")
    step = 2.0
    ref_b = np.percentile(bass, 95) + 1e-9
    ref_h = np.percentile(high, 95) + 1e-9
    ref_f = np.percentile(flux, 95) + 1e-9
    rows = []
    for t0 in np.arange(0, dur, step):
        a, b = int(t0 * fps), int((t0 + step) * fps)
        if b <= a:
            continue
        db = 20 * np.log10(np.sqrt(np.mean(rms[a:b] ** 2)) + 1e-9)
        rows.append(f"{t0:5.0f}: {db:4.0f} {bass[a:b].mean() / ref_b:4.2f} {high[a:b].mean() / ref_h:4.2f} {flux[a:b].mean() / ref_f:4.2f} {cent[a:b].mean():5.0f}")
    for k in range(0, len(rows), 3):
        print("   " + "   |   ".join(rows[k:k + 3]))
