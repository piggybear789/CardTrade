"""Audio for the Remotion film (v2 script, Mike's voice): voice, music cut to the edit,
sound effects anchored to words. Same for both formats.

    uv run --with numpy --with scipy --with pyloudnorm python mix2.py

music2.mp3 is exactly 120 bpm with downbeats at 0.012 + 2n s and a clean stop at 88.012:
  0 -> logo          its dark intro under the hook
  logo -> stamp      the groove from 16.012; at 86.012 it jumps back to 32.012 (27 bars,
                     same bar phase) so it never reaches the stop; low-pass sweep and dip
                     in the 2.4 s before "banned."
  stamp -> close     the 32.012 phrase (opens on a crash) restarts on the BANNED stamp
  close -> end       from 79.012, so the stop lands about 9 s into the end card
Writes audio/out/film_mix.wav at -14 LUFS, peaks under -1.5 dBFS.
"""
import json
import math
import re
import subprocess
import wave
from pathlib import Path

import numpy as np
import pyloudnorm as pyln
from scipy.ndimage import minimum_filter1d
from scipy.signal import butter, sosfilt, sosfilt_zi

HERE = Path(__file__).parent
ROOT = HERE.parent
SR = 48000
TL = json.loads((ROOT / 'vo' / 'timeline.json').read_text(encoding='utf-8'))
DUR = TL['duration']
N = int(round(DUR * SR))


def A(pid, word, off=0.0, nth=1):
    norm = lambda s: re.sub(r"[^a-z0-9'-]", '', s.lower())
    ws = [w for w in TL['words'] if w['p'] == pid and w['w'].lower() == word.lower()]
    if len(ws) < nth:
        ws = [w for w in TL['words'] if w['p'] == pid and norm(w['w']) == norm(word)]
    return ws[nth - 1]['t0'] + off


def load(path):
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', str(path), '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64).reshape(-1, 2)


meter = pyln.Meter(SR)
lufs = lambda x: meter.integrated_loudness(x)
at = lambda t: int(round(t * SR))

vo = load(ROOT / 'vo' / 'vo.wav')[:N]
vo = np.pad(vo, ((0, N - len(vo)), (0, 0)))
vo *= 10 ** ((-16.0 - lufs(vo)) / 20)

LOGO = A('reveal', "That's", -0.5)
STAMP = A('ban', 'banned.')
CLOSE = A('close', 'Buy,', -0.45)
# v9: two tracks. A (cinematic) builds under the hook, its riser peaking exactly on
# "That's why we built NoDitto", where it cuts hard to B (indie electronic, the
# solution): B enters at 32.0 (bass in) and lifts again at 48.0, under selling.
A_ = load(HERE / 'opt_a_cinematic.mp3')
B_ = load(HERE / 'opt_b_indie.mp3')
bed = np.zeros((N, 2))
def put(src, v0, v1, m0, fi, fo):
    a_, b_ = at(v0), min(N, at(v1))
    seg = src[at(m0):at(m0) + (b_ - a_)]
    seg = np.pad(seg, ((0, (b_ - a_) - len(seg)), (0, 0)))
    env = np.ones(len(seg))
    k = at(fi); env[:k] = np.sin(np.linspace(0, np.pi / 2, k)) ** 2
    k = at(fo); env[len(env) - k:] *= np.cos(np.linspace(0, np.pi / 2, k)) ** 2
    bed[a_:b_] += seg * env[:, None]
# v10: A's riser peaks just after the hook's last word, then dead silence until the voice
# says "That's why we built NoDitto"; B comes in with that line, 5 dB quieter (B_GAIN).
HUSH = [w for w in TL['words'] if w['p'] == 'hook'][-1]['t1'] + 0.35
REVEAL = A('reveal', "That's", -0.05)
put(A_, 0.0, HUSH, max(0.0, 32.0 - HUSH), 0.4, 0.02)
put(B_, REVEAL, DUR, 32.0, 0.25, 2.5)
B_GAIN = 10 ** (-5 / 20)
STAMP_SWEEP = False
# the sweep before the stamp
s0, s1 = (at(STAMP - 2.4), at(STAMP)) if STAMP_SWEEP else (0, 0)
zi = None
for i in range(s0, s1, 256):
    j = min(s1, i + 256)
    x = (i - s0) / (s1 - s0)
    sos = butter(2, 16000 * (280 / 16000) ** (x ** 0.8) / (SR / 2), btype='low', output='sos')
    if zi is None:
        zi = np.stack([sosfilt_zi(sos) * bed[i, c] for c in range(2)], -1)
    out = np.empty((j - i, 2))
    for c in range(2):
        out[:, c], zi[:, :, c] = sosfilt(sos, bed[i:j, c], zi=zi[:, :, c])
    bed[i:j] = out * (1 - 0.5 * x)
# v11: each track levelled on its own. The voice is -16 LUFS; A builds at -24 under the hook,
# B sits at -30 under the explanation (B_GAIN no longer used). The old way levelled A's
# quiet riser and pushed B far above the voice.
bed[:at(HUSH)] *= 10 ** ((-24.0 - lufs(bed[:at(HUSH)])) / 20)
bed[at(REVEAL):] *= 10 ** ((-30.0 - lufs(bed[at(REVEAL):])) / 20)
bed[at(STAMP):at(CLOSE)] *= 10 ** (2 / 20)
# duck 8 dB under the voice
hop = 240
m = vo[:, 0]
fr = np.sqrt(np.mean(m[:len(m) // hop * hop].reshape(-1, hop) ** 2, axis=1))
act = (20 * np.log10(fr + 1e-9) > -42).astype(float)
g = np.zeros_like(act)
aa, rr = np.exp(-hop / SR / 0.04), np.exp(-hop / SR / 0.35)
for i in range(len(act)):
    pv = g[i - 1] if i else 0
    c = aa if act[i] > pv else rr
    g[i] = c * pv + (1 - c) * act[i]
duck = np.pad(10 ** (-8 * np.repeat(g, hop) / 20), (0, N), constant_values=1.0)[:N]
bed *= duck[:, None]

# sound effects, anchored to words (the same cues the picture uses)
FX = {}
def fx(name):
    if name not in FX:
        p = HERE / f'{name}.mp3'
        if not p.exists():
            p = ROOT.parent / 'sounds' / f'{name}.mp3'
        x = load(p)
        FX[name] = x / (np.abs(x).max() + 1e-9) * 0.5
    return FX[name]


CUES = [
    ('pop', A('hook', 'profile', -0.25), 0.3), ('pop', A('hook', 'vouches', -0.25), 0.3), ('pop', A('hook', 'Random', -0.1), 0.3), ('pop', A('hook', 'pay.', -0.15), 0.3), ('stamp', A('hook', 'fake,', -0.05), 0.5),
    ('glitch', A('hook', 'disappear.'), 0.5), 
    ('chime', A('sell', 'matches.', -0.05), 0.3), ('glitch', A('sell', 'through.', -0.1), 0.4), ('stamp', A('sell', 'anyone', 0.05, 2), 0.45),
    ('lock', A('buy', 'money', -0.1), 0.42), ('lock', A('trade', 'hold', -0.1), 0.42),
    ('pop', A('deal', 'Already', 0.1), 0.3), ('send', A('deal', 'Instagram?', 0.15), 0.36),
    ('chime', A('dispute', 'money', -0.15), 0.32),
    ('riser', STAMP - 2.2, 0.38), ('impact', STAMP, 0.9), ('stamp', STAMP, 0.75), ('stamp', A('ban', 'For'), 0.45),
    ('thud', A('ban', 'ID', -0.05), 0.3), ('thud', A('ban', 'everything', -0.02), 0.3), ('thud', A('ban', 'everything', 0.25), 0.3), ('thud', A('ban', 'everything', 0.52), 0.3),
    ('stamp', A('ban', 'happened.', 0.35), 0.55), ('glitch', A('ban', 'start', -0.05), 0.5),
    ('swoosh', CLOSE - 0.1, 0.32), ('chime', A('close', 'NoDitto', -0.05), 0.3),
]
sfx = np.zeros((N, 2))
for name, t, gain in CUES:
    x, a = fx(name), at(t)
    k = min(len(x), N - a)
    sfx[a:a + k] += x[:k] * gain

print(f'LEVELS: voice {lufs(vo):.1f} LUFS, music under the hook {lufs(bed[:at(HUSH)]):.1f}, music after the reveal {lufs(bed[at(REVEAL):]):.1f} (after ducking)')
mix = vo + bed + sfx


def limit(x, ceiling, look=0.005, release=0.08):
    need = np.minimum(1.0, ceiling / (np.abs(x).max(axis=1) + 1e-12))
    g = minimum_filter1d(need, size=2 * int(look * SR) + 1, mode='nearest')
    r = np.exp(-1 / (release * SR))
    out = np.empty_like(g); cur = 1.0
    for i in range(len(g)):
        cur = g[i] if g[i] < cur else r * cur + (1 - r) * g[i]
        out[i] = cur
    return x * out[:, None]


y = mix
for _ in range(3):
    y = limit(y * 10 ** ((-14.0 - lufs(y)) / 20), 10 ** (-1.5 / 20))
(HERE / 'out').mkdir(exist_ok=True)
wav = HERE / 'out' / 'film_mix.wav'
with wave.open(str(wav), 'wb') as w:
    w.setnchannels(2); w.setsampwidth(3); w.setframerate(SR)
    q = np.clip(np.round(y * (2 ** 23 - 1)), -2 ** 23, 2 ** 23 - 1).astype('<i4')
    w.writeframes(q.view(np.uint8).reshape(-1, 4)[:, :3].tobytes())
print(f'master {lufs(y):.2f} LUFS, peak {20 * np.log10(np.abs(y).max()):.2f} dBFS, {DUR:.2f}s -> {wav}')
