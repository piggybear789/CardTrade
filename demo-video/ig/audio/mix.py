"""Final audio for one format: voice-over, a music bed cut to the picture, sound effects.

    uv run --with numpy --with scipy --with pyloudnorm python mix.py desk|phone

Music (music2.mp3, exactly 120 bpm, downbeats at 0.012 + 2n s, clean stop at 88.012):
  0      - 12.57  its dark intro under the hook
  12.57  - 13.42  silence for "Sent A$1,200. Got nothing." (the impact plays alone)
  13.42  - 72.74  the groove, entering on the 16.012 downbeat with the logo; from 70.3
                  it is swept through a low-pass and dipped under "And scammers?"
  72.74  - 83.74  the 32.012 phrase (it opens on a crash) restarts on the BANNED stamp
  83.74  - end    a jump to 79.012 (same beat slot) so the 88.012 stop lands at 92.74,
                  just after "NoDitto dot app", and its cymbal rings out to the end
The music is ducked under the voice. Output: audio/out/<fmt>_mix.wav (48 kHz stereo).
"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
import pyloudnorm as pyln
from scipy.signal import butter, sosfilt, sosfilt_zi

HERE = Path(__file__).parent
ROOT = HERE.parent
SR = 48000
fmt = sys.argv[1]
tl = json.loads((ROOT / 'comp' / f'{fmt}.timeline.json').read_text(encoding='utf-8'))
DUR = tl['duration']
N = int(round(DUR * SR))


def load(path, stereo=True):
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', str(path), '-f', 'f32le', '-ac', '2' if stereo else '1', '-ar', str(SR), '-'],
                         capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).astype(np.float64)
    return x.reshape(-1, 2) if stereo else x


meter = pyln.Meter(SR)


def lufs(x):
    return meter.integrated_loudness(x if x.ndim == 2 else np.stack([x, x], 1))


def at(t):
    return int(round(t * SR))


# ---------------------------------------------------------------- voice
vo = load(ROOT / 'vo' / 'vo.wav', stereo=False)[:N]
vo = np.pad(vo, (0, N - len(vo)))
vo *= 10 ** ((-16.0 - lufs(vo)) / 20)
VO = np.stack([vo, vo], 1)

# ---------------------------------------------------------------- music bed
music = load(HERE / 'music2.mp3')
bed = np.zeros((N, 2))
SEGS = [  # video from, video to, music from, fade in, fade out (s); fades sit inside the span
    (0.0, 12.57, 0.012, 0.0, 0.03),         # hard stop on the slam
    (13.42, 72.74, 16.012, 0.004, 0.012),   # hard start on the logo, hard stop on the stamp
    (72.74, 83.78, 32.012, 0.004, 0.04),    # overlaps the next by 40 ms: a crossfade on the beat
    (83.74, DUR, 79.012, 0.04, 0.45),
]
for v0, v1, m0, fi, fo in SEGS:
    a, b = at(v0), min(N, at(v1))
    seg = music[at(m0):at(m0) + (b - a)].copy()
    seg = np.pad(seg, ((0, (b - a) - len(seg)), (0, 0)))
    n = len(seg)
    env = np.ones(n)
    if fi > 0:
        k = min(n, at(fi)); env[:k] = np.sin(np.linspace(0, np.pi / 2, k)) ** 2
    if fo > 0:
        k = min(n, at(fo)); env[n - k:] *= np.cos(np.linspace(0, np.pi / 2, k)) ** 2
    bed[a:b] += seg * env[:, None]
# the pre-ban sweep: low-pass 16 kHz -> 280 Hz and a 6 dB dip, 70.3 -> 72.74
s0, s1 = at(70.3), at(72.74)
blk = 256
zi = None
for i in range(s0, s1, blk):
    j = min(s1, i + blk)
    x = (i - s0) / (s1 - s0)
    fc = 16000 * (280 / 16000) ** (x ** 0.8)
    sos = butter(2, fc / (SR / 2), btype='low', output='sos')
    if zi is None:
        zi = np.stack([sosfilt_zi(sos) * bed[i, c] for c in range(2)], -1)
    out = np.empty((j - i, 2))
    for c in range(2):
        out[:, c], zi[:, :, c] = sosfilt(sos, bed[i:j, c], zi=zi[:, :, c])
    bed[i:j] = out * (1 - 0.5 * x)
# level: the bed sits at -23 LUFS before ducking; the ban phrase is pushed 2 dB
bed *= 10 ** ((-23.0 - lufs(bed)) / 20)
bed[at(72.74):at(83.74)] *= 10 ** (2 / 20)

# ducking under the voice: 8 dB, 40 ms attack, 350 ms release
hop = 240
fr = np.sqrt(np.mean(vo[:len(vo) // hop * hop].reshape(-1, hop) ** 2, axis=1))
active = (20 * np.log10(fr + 1e-9) > -42).astype(float)
g = np.zeros_like(active)
aa, rr = np.exp(-hop / SR / 0.04), np.exp(-hop / SR / 0.35)
for i in range(len(active)):
    prev = g[i - 1] if i else 0
    g[i] = (aa if active[i] > prev else rr) * prev + (1 - (aa if active[i] > prev else rr)) * active[i]
duck = 10 ** (-8 * np.repeat(g, hop) / 20)
duck = np.pad(duck, (0, N - len(duck)), constant_values=1.0)[:N]
bed *= duck[:, None]

# ---------------------------------------------------------------- sound effects
FX = {}
def fx(name):
    if name not in FX:
        p = HERE / f'{name}.mp3'
        if not p.exists():
            p = ROOT.parent / 'sounds' / f'{name}.mp3'
        x = load(p)
        FX[name] = x / (np.abs(x).max() + 1e-9) * 0.5
    return FX[name]
cues = [(c['name'], c['t'], c['gain']) for c in tl['cues']['sfx']]
for s in tl['shots']:
    for c in s.get('sfx') or []:
        cues.append((c['name'], c['t'], 0.42))
sfx = np.zeros((N, 2))
for name, t, gain in cues:
    x = fx(name)
    a = at(t)
    if a < 0 or a >= N:
        continue
    k = min(len(x), N - a)
    sfx[a:a + k] += x[:k] * gain

mix = VO + bed + sfx
pk = np.abs(mix).max(axis=1)
loud = sorted(((pk[i:i + SR // 10].max(), i / SR) for i in range(0, N, SR // 10)), reverse=True)[:6]
print(f'{fmt}: voice {lufs(VO):.1f} LUFS, bed {lufs(bed):.1f}, sfx cues {len(cues)}, mix {lufs(mix):.1f} LUFS, peak {20 * np.log10(pk.max()):.1f} dBFS')
print('  loudest 100 ms: ' + ', '.join(f'{t:.1f}s {20 * np.log10(v):.1f}' for v, t in loud))


# ---------------------------------------------------------------- master: -14 LUFS, peaks under -1.5 dBFS
def limit(x, ceiling, look=0.005, release=0.08):
    need = np.minimum(1.0, ceiling / (np.abs(x).max(axis=1) + 1e-12))
    w = int(look * SR)
    # running minimum over the look-ahead window, so gain is already down when the peak arrives
    from scipy.ndimage import minimum_filter1d
    g = minimum_filter1d(need, size=2 * w + 1, mode='nearest')
    r = np.exp(-1 / (release * SR))
    out = np.empty_like(g)
    cur = 1.0
    for i in range(len(g)):  # instant attack (already looked ahead), smooth release
        cur = g[i] if g[i] < cur else r * cur + (1 - r) * g[i]
        out[i] = cur
    return x * out[:, None]


ceiling = 10 ** (-1.5 / 20)
y = mix.copy()
for _ in range(3):
    y = y * 10 ** ((-14.0 - lufs(y)) / 20)
    y = limit(y, ceiling)
out = HERE / 'out'
out.mkdir(exist_ok=True)
wav = out / f'{fmt}_mix.wav'
import wave
with wave.open(str(wav), 'wb') as w:
    w.setnchannels(2); w.setsampwidth(3); w.setframerate(SR)
    q = np.clip(np.round(y * (2 ** 23 - 1)), -2 ** 23, 2 ** 23 - 1).astype(np.int32)
    b = q.astype('<i4').tobytes()
    w.writeframes(b''.join(b[i:i + 3] for i in range(0, len(b), 4)) if False else np.frombuffer(b, np.uint8).reshape(-1, 4)[:, :3].tobytes())
print(f'  master {lufs(y):.2f} LUFS, peak {20 * np.log10(np.abs(y).max()):.2f} dBFS -> {wav}')
