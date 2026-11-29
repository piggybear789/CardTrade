"""Swap the hook paragraph of the assembled voice-over for a new take, keeping the rest.

The full-script takes (take*.mp3) are not in git, so assemble.py cannot rebuild vo.wav
from a fresh clone. This cuts the hook from CHOICE["hook"] the same way assemble.py
does (cut_paragraph: pauses re-timed, BEATS applied), matches its loudness to the old
hook, and replaces everything before the reveal paragraph's clip. Later word and
paragraph times shift by the change in length.

Usage (after a new hook take from make-para.mjs, before retime.py if that is needed):
    uv run --with numpy python splice_hook.py
"""
import json
import wave

import numpy as np

import assemble as A

HERE = A.HERE
SR = A.SR


def main():
    with wave.open(str(HERE / "vo.wav")) as f:
        vo = np.frombuffer(f.readframes(f.getnframes()), "<i2").astype(np.float64) / 32767
    tl = json.loads((HERE / "timeline.json").read_text())
    old = next(p for p in tl["paragraphs"] if p["id"] == "hook")
    rev = next(p for p in tl["paragraphs"] if p["id"] == "reveal")

    tk = A.CHOICE["hook"]
    audio = A.load(HERE / f"{tk}.mp3")
    allw = json.loads((HERE / f"{tk}.words.json").read_text())
    clip, rel = A.cut_paragraph(audio, allw, 0, "hook")

    # same loudness as the hook it replaces (RMS over the spoken part)
    def rms(x):
        return np.sqrt(np.mean(x ** 2))
    old_spoken = vo[int(old["t0"] * SR):int(old["t1"] * SR)]
    new_spoken = clip[int(rel[0][1] * SR):int(rel[-1][2] * SR)]
    clip = clip * (rms(old_spoken) / rms(new_spoken))

    lead = np.zeros(int(A.LEAD_IN * SR))
    t_last = A.LEAD_IN + rel[-1][2]
    gap = max(0.0, A.PARA_GAP["hook"] - (len(clip) / SR - rel[-1][2]))
    head = np.concatenate([lead, clip, np.zeros(int(round(gap * SR)))])
    # the reveal clip starts at the same distance after the hook's last word as before
    cut = int(round(rev["clip0"] * SR))
    shift = len(head) / SR - rev["clip0"]
    y = np.concatenate([head, vo[cut:]])
    if np.max(np.abs(y)) > 0.99:
        y = y / np.max(np.abs(y)) * 0.89

    words = [{"p": "hook", "w": w, "t0": round(A.LEAD_IN + t0, 3), "t1": round(A.LEAD_IN + t1, 3)} for w, t0, t1 in rel]
    for w in tl["words"]:
        if w["p"] != "hook":
            words.append({**w, "t0": round(w["t0"] + shift, 3), "t1": round(w["t1"] + shift, 3)})
    paras = [{"id": "hook", "t0": words[0]["t0"], "t1": round(t_last, 3), "clip0": round(A.LEAD_IN, 3),
              "clip1": round(A.LEAD_IN + len(clip) / SR, 3), "take": tk}]
    for p in tl["paragraphs"]:
        if p["id"] != "hook":
            paras.append({**p, **{k: round(p[k] + shift, 3) for k in ("t0", "t1", "clip0", "clip1")}})
    tl = {"duration": round(len(y) / SR, 3), "words": words, "paragraphs": paras}
    with wave.open(str(HERE / "vo.wav"), "wb") as f:
        f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR)
        f.writeframes((np.clip(y, -1, 1) * 32767).astype("<i2").tobytes())
    (HERE / "timeline.json").write_text(json.dumps(tl, indent=1))
    print("\n".join(e for e in A.EDITS if e.startswith("hook")))
    print(f"hook {old['t1'] - old['t0']:.2f} s -> {t_last - words[0]['t0']:.2f} s, later words shift {shift:+.2f} s, total {tl['duration']:.3f} s")


if __name__ == "__main__":
    main()
