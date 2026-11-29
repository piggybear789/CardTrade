"""Score the voice takes: per paragraph, transcription accuracy (faster-whisper),
speaking rate and pauses (from ElevenLabs character alignment).

Usage: uv run --project c:/dev/demo-video-skill --extra stt python analyze.py take1 take2 take3
Writes <take>.words.json (word timings, paragraph index) and prints a table.
"""
import json
import re
import sys
from difflib import SequenceMatcher
from pathlib import Path

HERE = Path(__file__).parent


def words_from_alignment(al):
    """[(word, t0, t1, para)] from character alignment; paragraphs split on blank lines."""
    chars, t0s, t1s = al["characters"], al["character_start_times_seconds"], al["character_end_times_seconds"]
    out, cur, start, para, nl = [], "", None, 0, 0
    for c, a, b in zip(chars, t0s, t1s):
        if c == "\n":
            nl += 1
            if cur:
                out.append((cur, start, last_end, para)); cur = ""
            continue
        if nl >= 2:
            para += 1
        nl = 0
        if c.isspace():
            if cur:
                out.append((cur, start, last_end, para)); cur = ""
            continue
        if not cur:
            start = a
        cur += c
        last_end = b
    if cur:
        out.append((cur, start, last_end, para))
    return out


def norm(s):
    return re.sub(r"[^a-z0-9' ]+", " ", s.lower().replace("\u2019", "'")).split()


def main(takes):
    from faster_whisper import WhisperModel
    model = WhisperModel("small.en", device="cpu", compute_type="int8")
    script = json.loads((HERE.parent / "script.json").read_text(encoding="utf-8"))
    paras = [p["id"] for p in script["paragraphs"]]
    for name in takes:
        d = json.loads((HERE / f"{name}.json").read_text(encoding="utf-8"))
        words = words_from_alignment(d["alignment"])
        (HERE / f"{name}.words.json").write_text(json.dumps([{"w": w, "t0": round(a, 3), "t1": round(b, 3), "p": p} for w, a, b, p in words]))
        import subprocess
        import numpy as np
        raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(HERE / f"{name}.mp3"), "-f", "f32le", "-ac", "1", "-ar", "16000", "-"],
                             capture_output=True, check=True).stdout
        audio = np.frombuffer(raw, np.float32)
        segs, _ = model.transcribe(audio, language="en", word_timestamps=True, vad_filter=False)
        heard = [(w.word.strip(), w.start, w.end) for s in segs for w in s.words]
        print(f"\n== {name}")
        print(f"{'para':<8}{'dur':>6}{'cps':>6}{'maxgap':>8}{'gaps>0.6':>9}{'match':>7}  notes")
        for i, pid in enumerate(paras):
            pw = [x for x in words if x[3] == i]
            if not pw:
                print(f"{pid:<8} MISSING"); continue
            t0, t1 = pw[0][1], pw[-1][2]
            text = " ".join(x[0] for x in pw)
            gaps = [(pw[k + 1][1] - pw[k][2], pw[k][0]) for k in range(len(pw) - 1)]
            maxgap = max((g for g, _ in gaps), default=0)
            longgaps = [f"{w}+{g:.2f}" for g, w in gaps if g > 0.6]
            hw = [w for w, a, b in heard if a >= t0 - 0.3 and b <= t1 + 0.3]
            ref, hyp = norm(text), norm(" ".join(hw))
            match = SequenceMatcher(None, ref, hyp).ratio()
            notes = []
            if match < 0.92:
                notes.append("heard: " + " ".join(hyp)[:90])
            if longgaps:
                notes.append("long gaps: " + ", ".join(longgaps))
            chars = sum(len(x[0]) + 1 for x in pw)
            print(f"{pid:<8}{t1 - t0:6.2f}{chars / max(t1 - t0, 0.01):6.1f}{maxgap:8.2f}{len(longgaps):9d}{match:7.2f}  {'; '.join(notes)}")
        between = []
        for i in range(1, len(paras)):
            a = [x for x in words if x[3] == i - 1]
            b = [x for x in words if x[3] == i]
            if a and b:
                between.append(f"{b[0][1] - a[-1][2]:.2f}")
        print("paragraph gaps: " + " ".join(between))


if __name__ == "__main__":
    main(sys.argv[1:])
