"""Build the voice-over track from the chosen paragraph takes.

- each paragraph is cut from its take, with the pauses after sentence ends (and the
  named dramatic beats) opened up to a target length at the quietest point of the gap;
- paragraphs are laid on the master timeline with chosen gaps;
- a gentle pitch-preserving slow-down (rubberband) is applied per paragraph.

Writes vo.wav (48 kHz mono) and timeline.json (absolute word times, paragraph spans).
Usage: uv run --project c:/dev/demo-video-skill python assemble.py
"""
import json
import subprocess
from pathlib import Path

import numpy as np

HERE = Path(__file__).parent
SR = 48000

# Mike (Voice Library), eleven_v4, stability 0.35. One take throughout: splicing takes
# changes his pitch by up to 25 Hz between paragraphs.
CHOICE = {p: "take2" for p in ["reveal", "sell", "buy", "meet", "trade", "deal", "refs", "dispute", "ban", "close"]}
CHOICE["hook"] = "hook6_2"   # v8 hook, recorded alone by make-para.mjs
TEMPO = 1.0                       # no time-stretch: it adds artefacts that read as synthetic
SENTENCE_GAP = 0.40               # pause after . ? ! (only ever lengthened)
COMMA_GAP = 0.0                   # leave commas as spoken
# Pauses after specific words (paragraph id, word as written incl. punctuation) -> seconds
BEATS = {
    ("hook", "gram."): 0.45, ("hook", "noticed."): 0.85, ("hook", "this."): 0.55, ("hook", "check."): 0.40, ("hook", "photos."): 0.40,
    ("hook", "card."): 0.70, ("hook", "pay."): 0.60, ("hook", "disappear."): 0.45,
    ("reveal", "NoDitto."): 0.40,
    ("sell", "Identity."): 0.40, ("sell", "minute."): 0.35, ("sell", "matches."): 0.45, ("sell", "through."): 0.30,
    ("buy", "tracking."): 0.35, ("buy", "out."): 0.40,
    ("meet", "instead?"): 0.38, ("meet", "deal."): 0.38,
    ("trade", "safely."): 0.42, ("trade", "ID-verified."): 0.42, ("trade", "check-in."): 0.55, ("trade", "handover."): 0.45,
    ("deal", "Instagram?"): 0.55, ("deal", "deal,"): 0.30, ("deal", "price,"): 0.30, ("deal", "link."): 0.50,
    ("dispute", "first."): 0.40,
    ("ban", "do."): 0.50, ("ban", "banned."): 0.50, ("ban", "good."): 0.75, ("ban", "happened."): 0.50,
    ("close", "sweat."): 0.60,
}
LEAD_IN = 0.55                    # silence before the first word
# gap AFTER each paragraph (seconds of silence before the next one starts)
PARA_GAP = {"hook": 3.20,   # v10: dead silence before "That's why we built NoDitto"
            "reveal": 0.70, "sell": 0.80, "buy": 0.80, "meet": 0.80, "trade": 0.90,
            "deal": 0.70, "refs": 0.60, "dispute": 0.80, "ban": 1.00, "close": 2.40}


def load(p):
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(p), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64)


def stretch(x, tempo):
    if abs(tempo - 1) < 1e-3:
        return x
    p = subprocess.run(["ffmpeg", "-loglevel", "error", "-f", "f64le", "-ar", str(SR), "-ac", "1", "-i", "-",
                        "-af", f"rubberband=tempo={tempo}:pitch=1:transients=smooth:formant=preserved",
                        "-f", "f64le", "-ar", str(SR), "-ac", "1", "-"], input=x.astype(np.float64).tobytes(),
                       capture_output=True, check=True)
    return np.frombuffer(p.stdout, np.float64)


def quietest(x, a, b):
    """Sample index of the quietest 10 ms window between times a and b."""
    ia, ib = int(a * SR), int(b * SR)
    if ib - ia < int(0.012 * SR):
        return (ia + ib) // 2
    w = int(0.01 * SR)
    best, bi = None, (ia + ib) // 2
    for i in range(ia, ib - w, int(0.002 * SR)):
        e = float(np.mean(x[i:i + w] ** 2))
        if best is None or e < best:
            best, bi = e, i + w // 2
    return bi


def cut_point(x, a, b, w=0.02):
    """(sample index, dB) of the quietest w-second window between times a and b, on a
    1 ms grid. The ElevenLabs alignment can be ~0.1 s off on v4, so callers search a
    window around the word edges and check the dB before cutting."""
    ia, ib = max(0, int(a * SR)), min(len(x), int(b * SR))
    n = int(w * SR)
    if ib - ia <= n:
        i = (ia + ib) // 2
        return i, 20 * np.log10(np.sqrt(np.mean(x[max(0, i - n // 2):i + n // 2] ** 2)) + 1e-9)
    c = np.concatenate([[0.0], np.cumsum(x[ia:ib] ** 2)])
    starts = np.arange(0, (ib - ia) - n, int(0.001 * SR))
    e = (c[starts + n] - c[starts]) / n
    k = int(np.argmin(e))
    return ia + int(starts[k]) + n // 2, 10 * np.log10(e[k] + 1e-18)


QUIET_DB = -48   # a cut or an inserted pause only goes where the take is at least this quiet


def edge(seg, n):
    # fade both ends of a piece, however short
    m = min(n, len(seg) // 2)
    if m > 0:
        seg[:m] *= fade(m, True)
        seg[-m:] *= fade(m, False)
    return seg


def fade(n, up=True):
    r = np.linspace(0, 1, n) if up else np.linspace(1, 0, n)
    return np.sin(r * np.pi / 2) ** 2


EDITS = []


def cut_paragraph(audio, allw, pi, pid):
    """Cut paragraph `pi` out of a take and re-time its pauses.
    Returns (audio clip, [(word, t0, t1)] relative to the clip start)."""
    pw = [w for w in allw if w["p"] == pi]
    nxt = [w for w in allw if w["p"] == pi + 1]
    # Paragraph edges sit in the quietest spot between the last word of one paragraph
    # and the first of the next, searched a little past both (the alignment drifts).
    prv = [w for w in allw if w["p"] == pi - 1]
    if prv:
        ia, dba = cut_point(audio, prv[-1]["t1"] - 0.12, pw[0]["t0"] + 0.10)
        a = ia / SR
        EDITS.append(f"{pid}: starts at {a:.3f} ({dba:.0f} dB)" + ("  NOT SILENT" if dba > QUIET_DB else ""))
    else:
        a = max(0.0, pw[0]["t0"] - 0.08)
    if nxt:
        ib, dbb = cut_point(audio, pw[-1]["t1"] - 0.12, nxt[0]["t0"] + 0.10)
        b = ib / SR
        EDITS.append(f"{pid}: ends at {b:.3f} ({dbb:.0f} dB)" + ("  NOT SILENT" if dbb > QUIET_DB else ""))
    else:
        b = min(len(audio) / SR, pw[-1]["t1"] + 0.6)
    # Re-time every gap between words: open sentence ends and the named beats,
    # close hesitations inside a phrase and over-long comma pauses. Silence is only
    # ever removed where the audio really is quiet.
    cuts = []  # (sample index in take, delta seconds: + insert silence, - remove, word index)
    for k in range(len(pw) - 1):
        w = pw[k]["w"]
        gap = pw[k + 1]["t0"] - pw[k]["t1"]
        want = BEATS.get((pid, w))
        if want is None:
            if w.endswith("...") or w[-1:] in ".?!":
                want = min(max(gap, SENTENCE_GAP), 0.62)
            elif w[-1:] in ",;:":
                want = min(max(gap, 0.10), 0.30)
            else:
                want = min(gap, 0.09)
        delta = want - gap
        if abs(delta) < 0.03:
            continue
        mid, mdb = cut_point(audio, pw[k]["t1"] - 0.08, pw[k + 1]["t0"] + 0.08, 0.012)
        if not (a * SR < mid < b * SR):
            continue
        if delta > 0 and mdb > QUIET_DB:
            EDITS.append(f"{pid}:{w} gap {gap:.2f} keep (no silence to open, {mdb:.0f} dB)")
            continue
        if delta < 0:
            half = int(-delta * SR / 2)
            lo, hi = mid - half, mid + half
            seg = audio[max(lo, 0):hi]
            rms_db = 20 * np.log10(np.sqrt(np.mean(seg ** 2)) + 1e-9) if len(seg) else -99
            if rms_db > -42:
                EDITS.append(f"{pid}:{w} gap {gap:.2f} keep (not quiet, {rms_db:.0f} dB)")
                continue
            EDITS.append(f"{pid}:{w} gap {gap:.2f} -> {want:.2f}")
            cuts.append((mid, delta, k))
        else:
            EDITS.append(f"{pid}:{w} gap {gap:.2f} -> {want:.2f}")
            cuts.append((mid, delta, k))
    pieces, start = [], int(a * SR)
    shift_after = []  # (word index boundary, cumulative delta)
    extra_total = 0.0
    n_f = int(0.006 * SR)
    for idx, delta, k in cuts:
        if delta > 0:
            seg = edge(audio[start:idx].copy(), n_f)
            pieces.append(seg)
            pieces.append(np.zeros(int(delta * SR)))
            start = idx
        else:
            half = int(-delta * SR / 2)
            seg = edge(audio[start:max(start, idx - half)].copy(), n_f)
            pieces.append(seg)
            start = idx + half
        extra_total += delta
        shift_after.append((k, extra_total))
    tail = audio[start:int(b * SR)].copy()
    n = int(0.006 * SR)
    tail = edge(tail, n)
    pieces.append(tail)
    para_audio = np.concatenate(pieces)
    # word times relative to the paragraph clip, before stretching
    rel = []
    for k, w in enumerate(pw):
        sh = 0.0
        for kk, tot in shift_after:
            if k > kk:
                sh = tot
        rel.append((w["w"], w["t0"] - a + sh, w["t1"] - a + sh))
    return para_audio, rel


def build():
    script = json.loads((HERE.parent / "script.json").read_text(encoding="utf-8"))
    out = [np.zeros(int(LEAD_IN * SR))]
    t_master = LEAD_IN
    words_out, paras_out = [], []
    takes = {}
    for pi, para in enumerate(script["paragraphs"]):
        pid = para["id"]
        tk = CHOICE[pid]
        if tk not in takes:
            takes[tk] = (load(HERE / f"{tk}.mp3"), json.loads((HERE / f"{tk}.words.json").read_text()))
        audio, allw = takes[tk]
        para_audio, rel = cut_paragraph(audio, allw, pi, pid)
        para_audio = stretch(para_audio, TEMPO)
        scale = 1 / TEMPO
        for w, t0, t1 in rel:
            words_out.append({"p": pid, "w": w, "t0": round(t_master + t0 * scale, 3), "t1": round(t_master + t1 * scale, 3)})
        dur = len(para_audio) / SR
        paras_out.append({"id": pid, "t0": round(t_master + rel[0][1] * scale, 3), "t1": round(t_master + rel[-1][2] * scale, 3),
                          "clip0": round(t_master, 3), "clip1": round(t_master + dur, 3), "take": tk})
        out.append(para_audio)
        t_master += dur
        # paragraph gap measured from the last word's end
        last_end = paras_out[-1]["t1"]
        gap_needed = PARA_GAP[pid] - (t_master - last_end)
        if gap_needed > 0:
            out.append(np.zeros(int(gap_needed * SR)))
            t_master += gap_needed
    vo = np.concatenate(out)
    peak = np.max(np.abs(vo))
    vo = vo / peak * 0.89
    import wave
    with wave.open(str(HERE / "vo.wav"), "wb") as f:
        f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR)
        f.writeframes((np.clip(vo, -1, 1) * 32767).astype("<i2").tobytes())
    tl = {"duration": round(len(vo) / SR, 3), "words": words_out, "paragraphs": paras_out}
    (HERE / "timeline.json").write_text(json.dumps(tl, indent=1))
    for p in paras_out:
        print(f"{p['id']:<8} {p['t0']:7.2f} -> {p['t1']:7.2f}  ({p['t1'] - p['t0']:5.2f}s, {p['take']})")
    print(f"total {tl['duration']:.2f}s, {len(words_out)} words")
    (HERE / "edits.txt").write_text("\n".join(EDITS))


if __name__ == "__main__":
    build()
