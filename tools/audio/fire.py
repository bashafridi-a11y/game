"""Synthesise the fire tower's roar (original, no samples): a gust of low filtered noise with crackle.

Usage: python3 tools/audio/fire.py   (needs ffmpeg; writes public/audio/sfx/fire.mp3)
"""
import array
import math
import pathlib
import random
import subprocess

RATE = 44100
LENGTH = 1.1
rnd = random.Random(7)

n = int(RATE * LENGTH)
out = [0.0] * n
low = mid = 0.0
for i in range(n):
    t = i / RATE
    white = rnd.uniform(-1, 1)
    # Two one-pole low-passes: a deep roar and a brighter hiss that dies sooner.
    cut = 0.02 + 0.09 * math.exp(-t * 4)
    low += (white - low) * cut
    mid += (white - mid) * 0.3
    swell = min(1.0, t / 0.06) * math.exp(-max(0.0, t - 0.15) * 3.6)
    flutter = 1 + 0.25 * math.sin(2 * math.pi * 17 * t + 2 * math.sin(2 * math.pi * 3 * t))
    out[i] = (low * 3.2 * flutter + mid * 0.22 * math.exp(-t * 5)) * swell
# Crackles.
for _ in range(16):
    at = int(rnd.uniform(0.1, 0.9) * RATE)
    amp = rnd.uniform(0.08, 0.25)
    for k in range(260):
        if at + k < n:
            out[at + k] += amp * rnd.uniform(-1, 1) * math.exp(-k / 45)
fade = int(0.1 * RATE)
for k in range(fade):
    out[-1 - k] *= k / fade
peak = max(abs(v) for v in out)
pcm = array.array('h', (int(v / peak * 0.85 * 32767) for v in out)).tobytes()
dest = pathlib.Path(__file__).resolve().parents[2] / 'public/audio/sfx/fire.mp3'
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-b:a', '96k', str(dest)], input=pcm, check=True)
