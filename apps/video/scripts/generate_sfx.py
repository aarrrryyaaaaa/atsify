"""Generate 4 warm, crisp procedural tactile UI SFX WAV files (48kHz stereo)
for AtsifyPromo animations.
"""
import os
import numpy as np
import soundfile as sf

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
SFX_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, "..", "public", "sfx"))
SR = 48000


def write_stereo(name: str, mono: np.ndarray) -> None:
    os.makedirs(SFX_DIR, exist_ok=True)
    peak = np.max(np.abs(mono)) + 1e-8
    norm = (mono / peak * 0.72).astype(np.float32)
    stereo = np.stack([norm, norm], axis=-1)
    sf.write(os.path.join(SFX_DIR, name), stereo, SR)


def make_shutter() -> np.ndarray:
    dur = 0.24
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    rng = np.random.default_rng(42)
    noise = rng.normal(0, 1, len(t))
    # One-pole sweep smoothing
    sweep_freq = 220 + 480 * (t / dur)
    carrier = np.sin(2 * np.pi * np.cumsum(sweep_freq) / SR)
    env = np.sin(np.pi * (t / dur)) ** 1.4
    raw = (0.55 * carrier + 0.45 * np.convolve(noise, np.ones(16) / 16, mode="same")) * env
    return raw


def make_click() -> np.ndarray:
    dur = 0.055
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    env = np.exp(-t * 95)
    sig = np.sin(2 * np.pi * 1350 * t) * 0.6 + np.sin(2 * np.pi * 420 * t) * 0.4
    return sig * env


def make_scan() -> np.ndarray:
    dur = 0.92
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    freq = 320 + 260 * np.sin(np.pi * t / dur)
    phase = 2 * np.pi * np.cumsum(freq) / SR
    env = np.sin(np.pi * t / dur) ** 0.7
    sig = (0.65 * np.sin(phase) + 0.25 * np.sin(2 * phase)) * env
    return sig


def make_stamp() -> np.ndarray:
    dur = 0.19
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    thud = np.sin(2 * np.pi * (170 * np.exp(-t * 14)) * t) * np.exp(-t * 22)
    latch = np.sin(2 * np.pi * 780 * t) * np.exp(-t * 48) * 0.45
    return thud + latch


def main() -> None:
    write_stereo("sfx-shutter.wav", make_shutter())
    write_stereo("sfx-click.wav", make_click())
    write_stereo("sfx-scan.wav", make_scan())
    write_stereo("sfx-stamp.wav", make_stamp())
    print("Generated 4 procedural UI SFX WAV files in", SFX_DIR)


if __name__ == "__main__":
    main()
