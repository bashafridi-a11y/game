"""Synthesise the town alarm bell (original, no samples): four quick strikes of a bronze bell.

Usage: python3 tools/audio/bell.py   (needs ffmpeg; writes public/audio/sfx/bell.mp3)
"""
import array
import math
import pathlib
import subprocess

RATE = 44100
LENGTH = 3.2
STRIKES = [0.0, 0.42, 0.84, 1.26]
# Bell partials: (ratio to the strike note, loudness, decay in seconds).
PARTIALS = [(0.5, 0.35, 1.5), (1.0, 0.6, 1.1), (1.19, 0.45, 0.9), (1.5, 0.3, 0.7), (2.0, 0.5, 0.6), (2.74, 0.25, 0.35), (3.76, 0.15, 0.2), (5.4, 0.1, 0.1)]
NOTE = 523.0

out = [0.0] * int(RATE * LENGTH)
for start in STRIKES:
    first = int(start * RATE)
    for i in range(first, len(out)):
        t = (i - first) / RATE
        v = sum(a * math.exp(-t / d) * math.sin(2 * math.pi * NOTE * r * t) for r, a, d in PARTIALS)
        out[i] += v * min(1.0, t / 0.002)
fade = int(0.4 * RATE)
for k in range(fade):
    out[-1 - k] *= k / fade
peak = max(abs(v) for v in out)
pcm = array.array('h', (int(v / peak * 0.85 * 32767) for v in out)).tobytes()
dest = pathlib.Path(__file__).resolve().parents[2] / 'public/audio/sfx/bell.mp3'
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-b:a', '96k', str(dest)], input=pcm, check=True)
