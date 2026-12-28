"""Mixes the crowd's cheering, clapping and murmur into public/crowd/ (stereo AAC loops).

    KOKORO_DIR=<model folder> env/bin/python tools/make-crowd.py

Every voice is spoken by Kokoro-82M (Apache-2.0), then pushed up to a shout, and hundreds of them are
laid over one another. The claps, the whistles and the room are synthesised here. Needs ffmpeg on PATH.
"""
import os
import subprocess
import sys

import numpy as np
from kokoro_onnx import Kokoro

RATE = 44100
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "crowd")
SHOUTS = ["Wooo!", "Wooooo hooo!", "Yeah!", "Yeaaah!", "Yes!", "Whoa!", "Aaaah!", "Let's go!", "Woo! Woo!", "Come on!"]
TALK = [
    "I think it is coming down now, look over there.",
    "Can you see it yet? I can't see anything.",
    "Wait, wait, that must be it, right above the tower.",
    "They said about a minute, so any second now.",
]
rng = np.random.default_rng(16)


def resample(x, factor):
    """Plays x faster by `factor`: higher and shorter, as a raised voice is."""
    n = int(len(x) / factor)
    return np.interp(np.arange(n) * factor, np.arange(len(x)), x)


def band(x, low, high, soft=0.35):
    """A gentle band-pass by FFT, along the last axis."""
    f = np.fft.rfftfreq(x.shape[-1], 1 / RATE)
    f[0] = 1e-3
    g = 1 / np.sqrt(1 + (low / f) ** (2 / soft)) / np.sqrt(1 + (f / high) ** (2 / soft))
    return np.fft.irfft(np.fft.rfft(x) * g, x.shape[-1])


def trim(x):
    loud = np.flatnonzero(np.abs(x) > np.abs(x).max() * 0.04)
    return x[loud[0] : loud[-1] + 1]


def lay(bus, x, at, pan, gain):
    """Adds x to a loop, wrapping at its end so that the seam cannot be heard."""
    n = bus.shape[1]
    where = (int(at * RATE) + np.arange(len(x))) % n
    # A little later and duller at the far ear.
    late = int(abs(pan) * 0.0006 * RATE)
    for ear, side in ((0, -1), (1, 1)):
        g = gain * np.sqrt(0.5 * (1 + side * pan))
        np.add.at(bus[ear], (where + (late if side * pan < 0 else 0)) % n, x * g)


def room(bus, seconds, wet):
    """The hall's tail, wrapped round the loop as well."""
    n = bus.shape[1]
    t = np.arange(int(seconds * 3 * RATE)) / RATE
    out = bus.copy()
    for ear in range(2):
        tail = np.zeros(n)
        ir = rng.standard_normal(len(t)) * np.exp(-6.9 * t / seconds) * np.minimum(1, t / 0.012)
        tail[: min(n, len(ir))] = ir[:n]
        tail = band(tail, 180, 4200)
        tail /= np.sqrt(np.sum(tail**2))
        out[ear] += wet * np.fft.irfft(np.fft.rfft(bus[ear]) * np.fft.rfft(tail), n)
    return out


def level(bus, rms):
    bus = bus * rms / np.sqrt(np.mean(bus**2))
    return np.tanh(bus * 1.1) / 1.1


def save(name, bus):
    data = np.clip(bus.T, -1, 1).astype("<f4").tobytes()
    path = os.path.join(OUT, name + ".m4a")
    subprocess.run(
        f"ffmpeg -v error -y -f f32le -ar {RATE} -ac 2 -i - -c:a aac -b:a 112k -movflags +faststart".split() + [path],
        input=data, check=True)
    print(name, f"{bus.shape[1] / RATE:.1f} s", os.path.getsize(path) // 1024, "KB", f"peak {np.abs(bus).max():.2f}")


def shout(x):
    """Harder at the throat, brighter, and held a little."""
    x = resample(x, rng.uniform(1.12, 1.5))
    x = np.tanh(x / (np.abs(x).max() + 1e-9) * rng.uniform(1.8, 3.4))
    return band(x, 330, 5200)


def whistle(length):
    t = np.arange(int(length * RATE)) / RATE
    base = rng.uniform(1900, 3000)
    bend = base * (1 + 0.22 * np.sin(np.pi * t / length) ** 2 * rng.choice([1, -1]))
    x = np.sin(2 * np.pi * np.cumsum(bend) / RATE) + 0.05 * rng.standard_normal(len(t))
    return x * np.minimum(1, np.minimum(t / 0.03, (length - t) / 0.06)) * 0.5


def clap():
    n = int(0.05 * RATE)
    t = np.arange(n) / RATE
    x = rng.standard_normal(n) * np.exp(-t / rng.uniform(0.004, 0.011))
    pitch = rng.uniform(750, 2100)
    x += 1.5 * np.sin(2 * np.pi * pitch * t + rng.uniform(0, 6)) * np.exp(-t / 0.007)
    return band(x, 420, 7000) * np.minimum(1, t / 0.0004)


def main():
    os.makedirs(OUT, exist_ok=True)
    home = os.environ["KOKORO_DIR"]
    kokoro = Kokoro(f"{home}/kokoro-v1.0.onnx", f"{home}/voices-v1.0.bin")
    voices = [v for v in kokoro.get_voices() if v[0] in "ab"]
    said, talk = [], []
    for i, voice in enumerate(voices):
        for text in [SHOUTS[(i * 3 + k) % len(SHOUTS)] for k in range(5)]:
            x, rate = kokoro.create(text, voice=voice, speed=rng.uniform(0.62, 0.95), lang="en-us")
            said.append(resample(trim(x), rate / RATE))
        x, rate = kokoro.create(TALK[i % len(TALK)], voice=voice, speed=1.0, lang="en-us")
        talk.append(resample(trim(x), rate / RATE))
        print(voice, end=" ", flush=True)
    print()

    # The cheer: a far mass of voices, a middle ground, and a few people close by.
    seconds = 13
    cheer = np.zeros((2, seconds * RATE))
    for count, gain, dull in ((900, 0.10, 2300), (260, 0.2, 3800), (46, 0.42, 6500)):
        layer = np.zeros_like(cheer)
        for _ in range(count):
            x = shout(said[rng.integers(len(said))])
            lay(layer, x, rng.uniform(0, seconds), rng.uniform(-0.95, 0.95), gain * rng.uniform(0.5, 1.2))
        cheer += band(layer, 200, dull)
    for _ in range(9):
        lay(cheer, whistle(rng.uniform(0.35, 0.9)), rng.uniform(0, seconds), rng.uniform(-0.9, 0.9), rng.uniform(0.08, 0.2))
    save("cheer", level(room(cheer, 1.1, 0.55), 0.17))

    seconds = 11
    claps = np.zeros((2, seconds * RATE))
    kinds = [clap() for _ in range(160)]
    for person in range(230):
        pace, near = rng.uniform(3.4, 5.2), rng.uniform() < 0.1
        pan, own = rng.uniform(-0.95, 0.95), kinds[rng.integers(len(kinds))]
        at = rng.uniform(0, 1)
        while at < seconds:
            lay(claps, own * rng.uniform(0.6, 1.1), at, pan, 0.5 if near else 0.16)
            at += rng.normal(1 / pace, 0.018)
    save("clap", level(room(claps, 0.9, 0.5), 0.1))

    seconds = 12
    murmur = np.zeros((2, seconds * RATE))
    for _ in range(90):
        x = resample(talk[rng.integers(len(talk))], rng.uniform(0.92, 1.12))
        lay(murmur, x, rng.uniform(0, seconds), rng.uniform(-0.95, 0.95), rng.uniform(0.1, 0.5) ** 1.6)
    save("murmur", level(room(band(murmur, 160, 2600), 0.6, 0.5), 0.08))


if __name__ == "__main__":
    sys.exit(main())
