"""Records every phrase and line of a unit, at normal and slow speed.

  python tools/audio/make.py 01-bonjour            everything
  python tools/audio/make.py 01-bonjour merci oui  only these
  python tools/audio/make.py 01-bonjour --missing  only what has no recording yet
  python tools/audio/make.py vowels                the words of the vowel trainings, and typical mistakes

A sentence that an earlier unit has already is copied from there, so that it sounds the same everywhere.
Recordings that the unit no longer uses are removed.

The voice is Piper's "siwis", a synthetic French voice (CC BY 4.0). Each take is a little different, so several are made,
the recognition model listens to all of them, and the clearest right one is kept.
"""
import io
import multiprocessing
import shutil
import sys

import numpy as np
import soundfile

from hearing import SITE, Listener, clearness, fetch, judge, judge_word, must_rise, recordings, rise, rivals

VOICE = "https://huggingface.co/rhasspy/piper-voices/resolve/6992629d6fdfcf57cbf19cae34e747a532a390f6/fr/fr_FR/siwis/medium/fr_FR-siwis-medium.onnx"
VOICE_SHA256 = "b1d946fd68d0347155fa59bce0a018924abbef3c1561181db45ca463d83963ef"
SETTINGS_SHA256 = "3b3efdbcdcae930c40d8255527170ec5c87bf05e510b67f53d75fd028df40f43"
SPEEDS = {"": 1.15, "-slow": 1.7}  # how much longer than the voice's own pace
PAUSE = {"": 0.3, "-slow": 0.5}  # seconds between two sentences
TAKES, ROUNDS = 8, 6
NATURAL_RISE = 6  # semitones, in the last syllable of a question
QUALITY = 0.6  # of the MP3 files
# How the voice has to read a text: with these sounds where it misses a link or makes one that nobody makes, and with pauses where one word would swallow the end of another.
SAY = {
    "Comment allez-vous ?": "[[kɔmɑ̃ talˈevˈu?]]",
    "Tu habites où ?": "[[ty abˌit ˈu?]]",
    "Vous habitez où ?": "[[vuz abitˌe ˈu?]]",
    "Sept, huit, neuf, dix.": "Sept. Huit. Neuf. Dix.",
    # typical mistakes with a vowel
    "“muh-dam”": "[[mədˈam!]]",
    "“sa-loo”": "[[salˈu!]]",
    "“ka-fay-ee”": "[[kafˈɛj]]",
    "“play”, as in English": "[[plˈɛj]]",
    "“boh-oo”": "[[bˈo ˈu]]",
    "“bee-en”": "[[bjˈɛn]]",
}
# The voice was trained on sentences. A word that stands alone comes out better after another one, which is cut away again.
LEADS = ["Écoute ; ", "Écoutez bien, ", "Répète ; ", "Écoute : "]
ENOUGH = 8  # clear takes of a single word, to choose the clearest from
PATIENCE = 24  # rounds for a single word, because this voice seldom says "tu" or "peur" clearly


def sentences(text: str) -> list[str]:
    """"Salut ! Ça va ?" -> "Salut !", "Ça va ?". A piece without an end, such as "Je suis", gets a full stop: then the voice comes down."""
    parts, start = [], 0
    for end, character in enumerate(text):
        if character in ".!?" and text[end + 1 : end + 2] in ("", " "):
            parts.append(text[start : end + 1].strip())
            start = end + 1
    rest = text[start:].strip(" …")
    return parts + [rest + "."] if rest else parts


def tidy(audio: np.ndarray, rate: int) -> np.ndarray:
    """Cut the silence at both ends, give every recording the same loudness, and avoid clicks."""
    level = np.sqrt(np.convolve(audio**2, np.ones(rate // 50) / (rate // 50), "same"))
    loud = np.flatnonzero(level > 0.02 * level.max())
    audio = audio[max(0, loud[0] - rate // 50) : loud[-1] + rate // 25]
    speech = level[level > 0.1 * level.max()]
    audio = audio * min(0.1 / np.sqrt((speech**2).mean()), 0.89 / np.abs(audio).max())
    fade = np.linspace(0, 1, rate // 200)
    audio[: len(fade)] *= fade
    audio[-len(fade) :] *= fade[::-1]
    return np.concatenate([np.zeros(int(0.12 * rate)), audio, np.zeros(int(0.2 * rate))])


def after_the_pause(audio: np.ndarray, rate: int, shortest: float = 0.09) -> np.ndarray | None:
    """What follows the last pause. The silence inside a word, before a t or a k, is shorter."""
    window = rate // 100
    level = np.sqrt(np.convolve(audio**2, np.ones(window) / window, "same"))
    loud = np.flatnonzero(level > 0.02 * level.max())
    pauses = np.flatnonzero(np.diff(loud) > shortest * rate)
    return audio[loud[pauses[-1] + 1] - rate // 50 :] if len(pauses) else None


def as_file(audio: np.ndarray, rate: int) -> bytes:
    """The take as it will be in the app. What is judged is this, because making it small changes the sound a little."""
    file = io.BytesIO()
    soundfile.write(file, audio, rate, format="MP3", subtype="MPEG_LAYER_III", bitrate_mode="CONSTANT", compression_level=QUALITY)
    return file.getvalue()


def start():
    global voice, listener
    from piper_tts import PiperVoice

    fetch(VOICE + ".json", SETTINGS_SHA256)
    voice, listener = PiperVoice.load(str(fetch(VOICE, VOICE_SHA256))), Listener(threads=1)


def save(unit: str, name: str, file: bytes):
    folder = SITE / "audio" / unit
    folder.mkdir(parents=True, exist_ok=True)
    (folder / f"{name}.mp3").write_bytes(file)


def record_word(job):
    """A single word: of many right takes, keep the one whose vowels are clearest when nothing stands before it.

    That is how learners hear it, and how the app hears those who copy it.
    """
    from piper_tts import SynthesisConfig

    unit, name, text, ipa, speed = job
    rate, right, heard = voice.config.sample_rate, [], []
    others = rivals(unit)[name]
    for _ in range(PATIENCE):
        for lead in LEADS * 2:
            chunks = voice.synthesize(f"{lead}{SAY.get(text, text)}".rstrip(".") + "." * (text[-1] not in "!?"), SynthesisConfig(length_scale=SPEEDS[speed]))
            audio = after_the_pause(np.concatenate([chunk.audio_float_array for chunk in chunks]).astype(np.float64), rate, 0.05)
            if audio is None:
                continue
            audio = tidy(audio, rate)
            file = as_file(audio, rate)
            take = soundfile.read(io.BytesIO(file), dtype="float64")
            verdict = judge_word(listener, *take, ipa, others)
            heard.append(verdict["heard"].removeprefix("œ̃kafe"))
            if verdict["right"]:
                right.append((clearness(listener, *take, ipa), len(right), file, len(audio) / rate))
        if sum(clear > 0 for clear, *_ in right) >= ENOUGH:
            break
    if not right:
        return name + speed, text, ipa, {"right": False, "heard": " ".join(sorted(set(heard))), "rise": None, "likelihood": np.nan}, 0
    clear, _, file, seconds = max(right)
    save(unit, name + speed, file)
    return name + speed, text, ipa, {"right": True, "heard": ipa, "rise": None, "likelihood": clear}, seconds


def record(job):
    from piper_tts import SynthesisConfig

    unit, name, text, ipa, speed = job
    if name in rivals(unit):
        return record_word(job)
    rate, best = voice.config.sample_rate, None

    def take():
        pieces = []
        for sentence in sentences(SAY.get(text, text)):
            varied = 1.0 if must_rise(sentence) else 0.667  # more variation gives more takes that rise
            style = SynthesisConfig(length_scale=SPEEDS[speed], noise_scale=varied)
            pieces += [chunk.audio_float_array for chunk in voice.synthesize(SAY.get(sentence, sentence), style)]
            pieces.append(np.zeros(int(PAUSE[speed] * rate)))
        return tidy(np.concatenate(pieces[:-1]).astype(np.float64), rate)

    for _ in range(ROUNDS):
        takes = [take() for _ in range(TAKES * (6 if must_rise(text) else 1))]
        if must_rise(text):  # listening is slow, so listen only to the takes that rise most naturally
            takes = sorted(takes, key=lambda audio: abs(np.nan_to_num(rise(audio, rate), nan=-99) - NATURAL_RISE))[:TAKES]
        for audio in takes:
            file = as_file(audio, rate)
            verdict = judge(listener, *soundfile.read(io.BytesIO(file), dtype="float64"), text, ipa)
            if best is None or (verdict["right"], verdict["likelihood"]) > (best[1]["right"], best[1]["likelihood"]):
                best = file, verdict, len(audio) / rate
        if best[1]["right"]:
            break
    file, verdict, seconds = best
    save(unit, name + speed, file)
    return name + speed, text, ipa, verdict, seconds


def copied(unit: str, name: str, text: str, ipa: str) -> bool:
    """Has an earlier unit the same sentence? Then take both of its recordings."""
    for earlier in sorted(path.stem for path in (SITE / "units").glob("[0-9]*.json") if path.stem < unit):
        for other, same_text, same_ipa in recordings(earlier):
            files = [SITE / "audio" / earlier / f"{other}{speed}.mp3" for speed in SPEEDS]
            if (same_text, same_ipa) == (text, ipa) and all(file.exists() for file in files):
                (SITE / "audio" / unit).mkdir(parents=True, exist_ok=True)
                for speed, file in zip(SPEEDS, files):
                    shutil.copyfile(file, SITE / "audio" / unit / f"{name}{speed}.mp3")
                return True
    return False


if __name__ == "__main__":
    unit, *only = sys.argv[1:]
    folder, everything = SITE / "audio" / unit, list(recordings(unit))
    names = {f"{name}{speed}" for name, _, _ in everything for speed in SPEEDS}
    for file in folder.glob("*.mp3"):
        if file.stem not in names:
            print("removed", file.name)
            file.unlink()
    if only == ["--missing"]:
        only = [name for name, _, _ in everything if not all((folder / f"{name}{speed}.mp3").exists() for speed in SPEEDS)]
        if not only:
            sys.exit("nothing is missing")
    wanted = [item for item in everything if not only or item[0] in only]
    new = [item for item in wanted if not copied(unit, *item)]
    print(f"{len(wanted) - len(new)} phrases are copied from earlier units, {len(new)} are new", flush=True)
    jobs = [(unit, name, text, ipa, speed) for name, text, ipa in new for speed in SPEEDS]
    wrong = 0
    with multiprocessing.Pool(initializer=start) as pool:
        for name, text, ipa, verdict, seconds in pool.imap_unordered(record, jobs):
            wrong += not verdict["right"]
            climb = "" if verdict["rise"] is None else f"  rises {verdict['rise']:.1f}"
            print(f"{'ok   ' if verdict['right'] else 'WRONG'} {name:28} {seconds:4.1f} s  [{ipa}] heard [{verdict['heard']}]"
                  f"  fit {verdict['likelihood']:.2f}{climb}", flush=True)
    print(f"{len(jobs) - wrong} of {len(jobs)} recordings are right")
    sys.exit(bool(wrong))
