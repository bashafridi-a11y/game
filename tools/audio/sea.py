"""Synthesise the submarine war's sounds (original, no samples): a torpedo leaving its tube, a blast in deep
water, and a sonar ping.

Usage: python3 tools/audio/sea.py   (needs ffmpeg; writes torpedo, waterblast and sonar.mp3 in public/audio/sfx)
"""
import array
import math
import pathlib
import random
import subprocess

RATE = 44100
DEST = pathlib.Path(__file__).resolve().parents[2] / 'public/audio/sfx'
rnd = random.Random(11)


def save(name: str, out: list[float], loud: float = 0.85) -> None:
    fade = int(0.08 * RATE)
    for k in range(fade):
        out[-1 - k] *= k / fade
    peak = max(abs(v) for v in out)
    pcm = array.array('h', (int(v / peak * loud * 32767) for v in out)).tobytes()
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-b:a', '96k', str(DEST / f'{name}.mp3')], input=pcm, check=True)


def bubbles(out: list[float], count: int, start: float, end: float, amp: float) -> None:
    """Short sine blips that rise in pitch, as bubbles do."""
    for _ in range(count):
        at = int(rnd.uniform(start, end) * RATE)
        f = rnd.uniform(280, 900)
        a = amp * rnd.uniform(0.3, 1)
        length = int(rnd.uniform(0.02, 0.06) * RATE)
        phase = 0.0
        for k in range(length):
            if at + k >= len(out):
                break
            phase += 2 * math.pi * f * (1 + 0.7 * k / length) / RATE
            out[at + k] += a * math.sin(phase) * math.sin(math.pi * k / length)


def torpedo() -> None:
    n = int(RATE * 1.3)
    out = [0.0] * n
    low = 0.0
    for i in range(n):
        t = i / RATE
        # A thump of compressed air, then a propeller whirring away.
        low += (rnd.uniform(-1, 1) - low) * (0.03 + 0.12 * math.exp(-t * 9))
        whoosh = low * 2.4 * min(1.0, t / 0.02) * math.exp(-t * 3.2)
        whirr = 0.16 * math.sin(2 * math.pi * 92 * t) * (0.6 + 0.4 * math.sin(2 * math.pi * 23 * t)) * min(1.0, t / 0.2) * math.exp(-t * 1.8)
        out[i] = whoosh + whirr + 0.7 * math.sin(2 * math.pi * 70 * t * math.exp(-t * 2)) * math.exp(-t * 16)
    bubbles(out, 45, 0.05, 1.0, 0.13)
    save('torpedo', out)


def waterblast() -> None:
    n = int(RATE * 2.0)
    out = [0.0] * n
    low = mid = 0.0
    for i in range(n):
        t = i / RATE
        white = rnd.uniform(-1, 1)
        low += (white - low) * (0.012 + 0.08 * math.exp(-t * 7))
        mid += (white - mid) * 0.35
        boom = math.sin(2 * math.pi * (34 * t + 9 * (1 - math.exp(-t * 7)))) * math.exp(-t * 3.4)
        # The column of water falling back.
        rain = mid * 0.16 * min(1.0, max(0.0, t - 0.18) / 0.25) * math.exp(-max(0.0, t - 0.4) * 2.6)
        out[i] = boom + low * 4.5 * min(1.0, t / 0.008) * math.exp(-t * 2.8) + rain
    bubbles(out, 60, 0.3, 1.7, 0.09)
    save('waterblast', out, 0.9)


def sonar() -> None:
    n = int(RATE * 1.9)
    out = [0.0] * n
    for delay, amp in ((0.0, 1.0), (0.42, 0.22), (0.86, 0.07)):
        at = int(delay * RATE)
        for i in range(at, n):
            t = (i - at) / RATE
            tone = math.sin(2 * math.pi * 1120 * t) + 0.18 * math.sin(2 * math.pi * 2246 * t) * math.exp(-t * 9)
            out[i] += amp * tone * min(1.0, t / 0.006) * math.exp(-t * 4.6)
    save('sonar', out, 0.7)


torpedo()
waterblast()
sonar()
