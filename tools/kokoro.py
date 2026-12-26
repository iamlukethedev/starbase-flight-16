"""Speaks one line with Kokoro-82M: kokoro.py VOICE OUT TEXT (used by make-radio.mjs).

KOKORO_DIR must hold kokoro-v1.0.onnx and voices-v1.0.bin from the kokoro-onnx releases.
"""
import os
import sys

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro


def last_phrase(x, rate):
    """Everything after the first long pause; a later one may be the stop inside a word."""
    step = rate // 200
    level = np.array([np.sqrt(np.mean(x[i : i + step] ** 2)) for i in range(0, len(x) - step, step)])
    loud = np.flatnonzero(level > level.max() * 0.02)
    pauses = np.diff(loud)
    if pauses.max() < 30:
        sys.exit("No pause before the word; use a longer callout for this voice")
    cut = int(np.flatnonzero(pauses > pauses.max() * 0.6)[0])
    return x[max(0, loud[cut + 1] - 4) * step : (loud[-1] + 5) * step]


voice, out, text = sys.argv[1:4]
home = os.environ["KOKORO_DIR"]
kokoro = Kokoro(f"{home}/kokoro-v1.0.onnx", f"{home}/voices-v1.0.bin")
# Kokoro slurs a word spoken alone, so single words are said at the end of a sentence and cut out.
short = " " not in text
line = f"Please listen carefully to this word: {text}" if short else text
x, rate = kokoro.create(line, voice=voice, speed=1.0 if short else 1.08, lang="en-us", trim=False)
sf.write(out, last_phrase(x, rate) if short else x, rate, format="AIFF", subtype="PCM_16")
