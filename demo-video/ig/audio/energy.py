"""Loudness per second of each music take, to see whether the sections land on the edit."""
import subprocess
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).parent
SR = 22050
MARKS = {12.6: "slam", 13.4: "logo", 47.3: "dm2", 67.3: "flow", 70.7: "banIn", 72.7: "BAN", 83.7: "close"}

for name in sys.argv[1:]:
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(HERE / name), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"],
                         capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32)
    sec = len(x) // SR
    db = [20 * np.log10(np.sqrt(np.mean(x[i * SR:(i + 1) * SR] ** 2)) + 1e-9) for i in range(sec)]
    line = []
    for i, d in enumerate(db):
        m = next((v for k, v in MARKS.items() if int(k) == i), "")
        line.append(f"{i}:{d:.0f}{'[' + m + ']' if m else ''}")
    print(name)
    for k in range(0, len(line), 16):
        print("  " + " ".join(line[k:k + 16]))

