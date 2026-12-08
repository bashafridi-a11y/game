"""Cut ElevenLabs takes into game clips.

Voices: each take holds every line of one voice group and era band, read in
order with pauses between them (see prompts.ts). This finds the pauses, cuts
the take into one clip per line, trims and levels each clip and writes
public/audio/voice/<group>/<band>/<event>-<n>.mp3.

Effects: trims silence, levels and writes public/audio/sfx/<id>.mp3.

Usage:
  node --experimental-strip-types tools/audio/prompts.ts > /tmp/prompts.json
  python3 tools/audio/build.py /tmp/prompts.json <takes-dir> public
<takes-dir> holds voice takes named <group>_<band>.mp3 (e.g. worker_1.mp3,
hero-ashen_x.mp3) and effects named sfx_<id>.mp3.
Needs ffmpeg and numpy.
"""
import json
import os
import subprocess
import sys

import numpy as np

RATE = 44100


def decode(path):
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"],
        check=True, capture_output=True,
    ).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()


def encode(samples, path, bitrate):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-",
         "-codec:a", "libmp3lame", "-b:a", bitrate, path],
        input=samples.astype(np.float32).tobytes(), check=True,
    )


def frames_db(x, hop):
    n = len(x) // hop
    fr = x[: n * hop].reshape(n, hop)
    rms = np.sqrt((fr ** 2).mean(axis=1) + 1e-12)
    return 20 * np.log10(rms)


def gaps(x, hop, thresh_db):
    """Silent runs as (start_frame, end_frame)."""
    db = frames_db(x, hop)
    quiet = db < thresh_db
    out, start = [], None
    for i, q in enumerate(quiet):
        if q and start is None:
            start = i
        elif not q and start is not None:
            out.append((start, i))
            start = None
    if start is not None:
        out.append((start, len(quiet)))
    return out, len(quiet)


def split(x, count):
    hop = RATE // 100  # 10 ms
    peak_db = 20 * np.log10(np.abs(x).max() + 1e-9)
    found, n = gaps(x, hop, peak_db - 38)
    inner = [g for g in found if g[0] > 0 and g[1] < n and g[1] - g[0] >= 15]
    if len(inner) < count - 1:
        raise ValueError(f"found {len(inner) + 1} lines, expected {count}")
    # The count-1 longest pauses are the breaks between lines.
    cuts = sorted(sorted(inner, key=lambda g: g[1] - g[0], reverse=True)[: count - 1])
    bounds, prev = [], 0
    for a, b in cuts:
        bounds.append((prev, a))
        prev = b
    bounds.append((prev, n))
    return [x[a * hop: b * hop] for a, b in bounds]


def tidy(seg, lead_ms=30, tail_ms=80, peak=0.89):
    hop = RATE // 100
    db = frames_db(seg, hop)
    loud = np.where(db > db.max() - 45)[0]
    if len(loud):
        a = max(0, loud[0] * hop - lead_ms * RATE // 1000)
        b = min(len(seg), (loud[-1] + 1) * hop + tail_ms * RATE // 1000)
        seg = seg[a:b]
    fade = min(len(seg) // 4, RATE // 100)
    if fade > 0:
        seg = seg.copy()
        seg[:fade] *= np.linspace(0, 1, fade)
        seg[-fade:] *= np.linspace(1, 0, fade)
    m = np.abs(seg).max()
    return seg * (peak / m) if m > 0 else seg


# Longest playable length per effect (seconds); the tail fades out.
CAPS = {
    "rocket": 3.0, "tank_move": 4.5, "heli": 5.0, "jet": 4.6, "collapse": 5.0, "cannon": 4.0,
    "expl_large": 5.0, "expl_small": 2.5, "gallop": 3.5, "hammer": 2.5, "harvest": 2.0,
    "siren": 6.0, "horse_whinny": 3.0, "boulder": 3.0, "railgun": 2.5, "sling": 1.5,
    "musket": 2.0, "rifle": 2.0, "catapult": 2.3, "bow": 1.4, "arrow_hit": 1.0, "club_hit": 1.2,
    "chop": 1.5, "mine": 1.5,
}


def cap(seg, seconds):
    n = int(seconds * RATE)
    if len(seg) <= n:
        return seg
    seg = seg[:n].copy()
    f = int(n * 0.3)
    seg[-f:] *= np.linspace(1, 0, f) ** 2
    return seg


def main():
    prompts_path, takes, public = sys.argv[1:4]
    prompts = json.load(open(prompts_path))
    for key, p in prompts.items():
        group, band = key.split("/")
        src = os.path.join(takes, f"{group}_{band}.mp3")
        if not os.path.exists(src):
            print("missing take", src)
            continue
        segs = split(decode(src), len(p["paths"]))
        for seg, rel in zip(segs, p["paths"]):
            encode(tidy(seg), os.path.join(public, rel), "96k")
        print(f"{key}: {len(segs)} clips")
    for name in sorted(os.listdir(takes)):
        if name.startswith("sfx_") and name.endswith(".mp3"):
            sid = name[4:-4]
            x = decode(os.path.join(takes, name))
            x = tidy(x, lead_ms=5, tail_ms=250, peak=0.95)
            encode(cap(x, CAPS.get(sid, 99)), os.path.join(public, "audio", "sfx", sid + ".mp3"), "128k")
            print("sfx", sid)



if __name__ == "__main__":
    main()
