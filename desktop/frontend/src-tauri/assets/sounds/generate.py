#!/usr/bin/env python3
"""Generate the lpm notification chimes as 44.1kHz mono 16-bit WAVs.

The default chimes reproduce the original frontend Web Audio tones (sounds.ts
playTone): a sine per tone whose gain starts at 0.15 and exponentially decays to
0.001 over the tone's duration. Tones are summed at their start offsets.

The sets a project can sound with instead (bell/, marimba/, soft/) each have the
same three events, so a project keeps "needs you" and "finished" apart while
sounding unlike every other project. Stdlib only.
"""
import math
import struct
import wave

SR = 44100
PEAK = 0.15
FLOOR = 0.001

# name -> list of (frequency_hz, start_s, duration_s) — matches sounds.ts.
CHIMES = {
    "done": [(880, 0.0, 0.15), (1320, 0.120, 0.20)],
    "waiting": [(660, 0.0, 0.12), (660, 0.200, 0.12)],
    "error": [(440, 0.0, 0.15), (330, 0.150, 0.25)],
}


def render(tones):
    total = max(start + dur for _, start, dur in tones)
    n = int(math.ceil(total * SR))
    buf = [0.0] * n
    for freq, start, dur in tones:
        s0 = int(start * SR)
        for i in range(int(dur * SR)):
            tau = i / SR
            env = PEAK * (FLOOR / PEAK) ** (tau / dur)
            buf[s0 + i] += env * math.sin(2 * math.pi * freq * tau)
    return buf


# set -> (partials as (ratio, gain, decay_s), attack_s, peak, events), where each
# event is a list of (frequency_hz, start_s, duration_s).
SETS = {
    "bell": (
        [(1.0, 1.0, 0.55), (2.0, 0.55, 0.32), (3.01, 0.3, 0.2), (4.17, 0.16, 0.12), (5.43, 0.08, 0.08)],
        0.002,
        0.3,
        {
            "done": [(987.77, 0.0, 0.9), (1318.51, 0.14, 1.0)],
            "waiting": [(880.0, 0.0, 0.7), (880.0, 0.24, 0.8)],
            "error": [(659.26, 0.0, 0.8), (523.25, 0.17, 1.0)],
        },
    ),
    "marimba": (
        [(1.0, 1.0, 0.26), (3.93, 0.32, 0.07), (9.2, 0.07, 0.025)],
        0.003,
        0.32,
        {
            "done": [(523.25, 0.0, 0.5), (659.26, 0.09, 0.5), (783.99, 0.18, 0.6)],
            "waiting": [(783.99, 0.0, 0.45), (783.99, 0.16, 0.55)],
            "error": [(392.0, 0.0, 0.5), (329.63, 0.15, 0.65)],
        },
    ),
    "soft": (
        [(1.0, 1.0, 0.32), (2.0, 0.07, 0.18)],
        0.045,
        0.2,
        {
            "done": [(440.0, 0.0, 0.6), (659.26, 0.17, 0.75)],
            "waiting": [(587.33, 0.0, 0.5), (587.33, 0.3, 0.6)],
            "error": [(349.23, 0.0, 0.6), (293.66, 0.19, 0.8)],
        },
    ),
}


def render_set(partials, attack, peak, notes):
    total = max(start + dur for _, start, dur in notes)
    n = int(math.ceil(total * SR))
    buf = [0.0] * n
    for freq, start, dur in notes:
        s0 = int(start * SR)
        length = min(int(dur * SR), n - s0)
        fade = int(0.012 * SR)
        for i in range(length):
            tau = i / SR
            env = min(1.0, tau / attack) if attack > 0 else 1.0
            if attack >= 0.01:
                env = 0.5 - 0.5 * math.cos(math.pi * env)
            if i > length - fade:
                env *= (length - i) / fade
            v = 0.0
            for ratio, gain, decay in partials:
                v += gain * math.exp(-tau / decay) * math.sin(2 * math.pi * freq * ratio * tau)
            buf[s0 + i] += env * v
    top = max(abs(x) for x in buf) or 1.0
    return [x * peak / top for x in buf]


def write_wav(path, samples):
    with wave.open(path, "w") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        frames = bytearray()
        for s in samples:
            v = max(-1.0, min(1.0, s))
            frames += struct.pack("<h", int(v * 32767))
        w.writeframes(bytes(frames))


if __name__ == "__main__":
    import os

    here = os.path.dirname(os.path.abspath(__file__))
    for name, tones in CHIMES.items():
        out = os.path.join(here, f"{name}.wav")
        write_wav(out, render(tones))
        print(f"wrote {out}")
    for name, (partials, attack, peak, events) in SETS.items():
        os.makedirs(os.path.join(here, name), exist_ok=True)
        for event, notes in events.items():
            out = os.path.join(here, name, f"{event}.wav")
            write_wav(out, render_set(partials, attack, peak, notes))
            print(f"wrote {out}")
