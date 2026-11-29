"""Fine view (100 ms) of a music take between two times: loudness, bass, high band, onset.
Usage: detail.py <file> <from> <to>"""
import subprocess
import sys
from pathlib import Path
import numpy as np

HERE = Path(__file__).parent
SR = 22050
WIN = 1024
HOP = 220  # 10 ms

name, a, b = sys.argv[1], float(sys.argv[2]), float(sys.argv[3])
raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(HERE / name), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"],
                     capture_output=True, check=True).stdout
x = np.frombuffer(raw, np.float32).astype(np.float64)
frames = np.lib.stride_tricks.sliding_window_view(np.pad(x, (0, WIN)), WIN)[::HOP]
spec = np.abs(np.fft.rfft(frames * np.hanning(WIN), axis=1))
freqs = np.fft.rfftfreq(WIN, 1 / SR)
fps = SR / HOP
bass = spec[:, freqs < 150].sum(axis=1)
high = spec[:, freqs > 5000].sum(axis=1)
flux = np.concatenate([[0], np.maximum(np.diff(np.log1p(spec), axis=0), 0).sum(axis=1)])
rms = np.sqrt(np.mean(frames ** 2, axis=1))
rb, rh, rf = np.percentile(bass, 95), np.percentile(high, 95), np.percentile(flux, 99)
rows = []
for t in np.arange(a, b, 0.1):
    i, j = int(t * fps), int((t + 0.1) * fps)
    db = 20 * np.log10(np.sqrt(np.mean(rms[i:j] ** 2)) + 1e-9)
    bar = '#' * int(min(20, flux[i:j].max() / rf * 20))
    rows.append(f"{t:6.1f} {db:4.0f}dB b{bass[i:j].mean() / rb:4.2f} h{high[i:j].mean() / rh:4.2f} {bar}")
for k in range(0, len(rows), 2):
    print("   ".join(r.ljust(44) for r in rows[k:k + 2]))
