"""Records every single sound of the phonics table (site/units/letters.json), such as [ɔ̃] for "on".

  python tools/audio/make_sounds.py          all of them
  python tools/audio/make_sounds.py on ou    only these

The voice was trained on sentences. Alone, it says some vowels wrongly: its [u] sounds like [o]. So it says a word, pauses,
and then says the sound; everything up to the pause is cut away. Of many takes, the recognition model keeps the one that
is hardest to mistake for another sound.
"""
import io
import multiprocessing
import sys

import numpy as np
import soundfile

import make
from hearing import SITE, judge_sound, single_sounds

CARRIERS = ["Écoute ; ", "Voilà, ", "Écoutez bien, "]  # no single one leaves a clean pause before every sound
FEWER = {"ɑ̃": CARRIERS[:2]}  # "bien" ends in a nasal vowel itself, and pulls [ɑ̃] towards [ɔ̃]
PACE = 1.6  # how much longer than the voice's own pace
TAKES, ROUNDS = 5, 4  # for each carrier
PAUSE = 0.09  # seconds. The silence inside a word, before a t or a k, is shorter.
SHORTEST, LONGEST = 0.18, 0.65  # seconds
FOLDER = SITE / "audio" / "sounds"
ALL = list(single_sounds().values())


def stressed(ipa: str) -> str:
    """[wa] -> [wˈa]: the voice wants to know where the vowel is. It writes the first sound of "huit" as [y], and does not know [ɥ]."""
    start = 0 if ipa[0] in "aeiouyøœɛɔɑə" else 1
    return f"{ipa[:start]}ˈ{ipa[start:]}".replace("ɥ", "y")


def after_the_pause(audio: np.ndarray, rate: int) -> np.ndarray | None:
    window = rate // 100
    level = np.sqrt(np.convolve(audio**2, np.ones(window) / window, "same"))
    loud = np.flatnonzero(level > 0.02 * level.max())
    pauses = np.flatnonzero(np.diff(loud) > PAUSE * rate)
    return audio[loud[pauses[-1] + 1] - rate // 50 :] if len(pauses) else None


def as_file(audio: np.ndarray, rate: int) -> bytes:
    """The take as it will be in the app. What is judged is this, because making it small changes the sound a little."""
    file = io.BytesIO()
    soundfile.write(file, audio, rate, format="MP3", subtype="MPEG_LAYER_III", bitrate_mode="CONSTANT", compression_level=make.QUALITY)
    return file.getvalue()


def record(job):
    from piper_tts import SynthesisConfig

    name, ipa = job
    rate, right, heard = make.voice.config.sample_rate, [], []
    for _ in range(ROUNDS):
        for carrier in FEWER.get(ipa, CARRIERS) * TAKES:
            chunks = make.voice.synthesize(f"{carrier}[[{stressed(ipa)}.]]", SynthesisConfig(length_scale=PACE))
            audio = after_the_pause(np.concatenate([chunk.audio_float_array for chunk in chunks]).astype(np.float64), rate)
            if audio is None:
                continue
            file = as_file(make.tidy(audio, rate), rate)
            audio, _ = soundfile.read(io.BytesIO(file), dtype="float64")
            seconds = len(audio) / rate - 0.32  # without the silence that tidy() leaves at both ends
            verdict = judge_sound(make.listener, audio, rate, ipa, ALL)
            heard.append(verdict["heard"])
            if verdict["right"] and SHORTEST < seconds < LONGEST:
                right.append((verdict["margin"], len(right), f"{seconds:.2f} s, after {carrier!r}", file))
        if len(right) >= TAKES:
            break
    if not right:
        return name, ipa, None, 0, len(heard), "heard " + ", ".join(sorted(set(heard)))
    margin, _, note, file = max(right)
    FOLDER.mkdir(parents=True, exist_ok=True)
    (FOLDER / f"{name}.mp3").write_bytes(file)
    return name, ipa, margin, len(right), len(heard), note


if __name__ == "__main__":
    only = sys.argv[1:]
    jobs = [job for job in single_sounds().items() if not only or job[0] in only]
    failed = 0
    with multiprocessing.Pool(initializer=make.start) as pool:
        for name, ipa, margin, right, takes, note in pool.imap_unordered(record, jobs):
            failed += margin is None
            print(f"{'WRONG' if margin is None else 'ok   '} {name:4} [{ipa}]  right {right} of {takes}  {note}" + ("" if margin is None else f"  ahead by {margin:.1f}"), flush=True)
    print(f"{len(jobs) - failed} of {len(jobs)} sounds are recorded")
    sys.exit(bool(failed))
