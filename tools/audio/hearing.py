"""Listens to a recording with a French sound-recognition model, and measures whether a question rises.

The model is https://huggingface.co/baronx16/wav2vec2-french-phonemizer-onnx (MIT), the one planned for the
pronunciation exercises. It writes down sounds, not words, so it notices a missing or a wrong sound.
"""
import hashlib
import json
import re
import subprocess
import unicodedata
from pathlib import Path

import numpy as np
import onnxruntime
import soundfile

HERE = Path(__file__).resolve().parent
SITE = HERE.parents[1] / "site"
CACHE = HERE / ".cache"
MODEL = {
    "url": "https://huggingface.co/baronx16/wav2vec2-french-phonemizer-onnx/resolve/48c89e783c248c1daf0ef41922464a12964a0b46/onnx/model_q4.onnx",
    "sha256": "0597f097aeb86b8048da7767e32f082f3da1e89036df1031e042254182d4d2bc",
}
RATE = 16_000  # samples per second the model expects
VOCAB = json.loads((HERE / "vocab.json").read_text(encoding="utf-8"))
SYMBOL = {number: symbol for symbol, number in VOCAB.items()}
BLANK = VOCAB["[PAD]"]
# Differences between French speakers, not mistakes: open and closed vowels, and the two nasal vowels of "un" and "vin".
SAME = {"ɑ": "a", "ɛ": "e", "ɔ": "o", "œ": "ø", "ə": "ø", "ɥ": "y", "œ̃": "ɛ̃"}
# In a word that teaches a vowel, é is not è, and "beau" does not have the o of "bol".
STRICT = {one: other for one, other in SAME.items() if one not in "ɛɔ"}
# What the model writes wrongly, however well it is said. Measured in the sound itself: after the k of "quatorze" there is
# no more of a [w] than in "quatre", the z of "dix-huit" is as voiced as any other z of this voice, before the t of
# "dit-on" the voice stops for 50 ms, and between the s and the k of "est-ce que" there is nothing but silence.
MISHEARD = {"katɔʁz": "kwatɔʁz", "dizɥ": "disɥ", "ditɔ̃": "diɔ̃", "ɛskə": "ɛsəkə", "ɛski": "ɛsəki"}
VOWELS = set("aeiouyøœəɛɔɑ")
DISTINCT = ["a", "e", "i", "o", "u", "y", "ø", "ɔ̃", "ɑ̃", "ɛ̃"]  # the vowels that the model tells apart
QUESTION_WORDS = {"comment", "où", "qui", "que", "quoi", "quand", "combien", "pourquoi", "quel", "quelle"}


def fetch(url: str, sha256: str) -> Path:
    """Download a file once, and refuse it if it is not exactly the expected one."""
    path = CACHE / url.rsplit("/", 1)[1]
    if not path.exists():
        CACHE.mkdir(exist_ok=True)
        partial = path.with_suffix(".part")
        subprocess.run(["curl", "--location", "--fail", "--silent", "--show-error", "--retry", "6", "--retry-delay", "5",
                        "--retry-all-errors", "--output", partial, url], check=True)
        partial.rename(path)
    found = hashlib.sha256(path.read_bytes()).hexdigest()
    if found != sha256:
        raise SystemExit(f"{path} is not the expected file: {found}")
    return path


def sounds(ipa: str, alike: dict[str, str] = SAME) -> list[str]:
    """[bɔ̃ʒuʁ] -> b, ɔ̃, ʒ, u, ʁ, with the differences between speakers removed. A long vowel, as in "âge", counts as a short one."""
    found = []
    for character in unicodedata.normalize("NFD", ipa):
        if character == "\u0303" and found:
            found[-1] += character
        elif character.isalpha() and character != "ː":
            found.append(character)
    same = {unicodedata.normalize("NFD", a): unicodedata.normalize("NFD", b) for a, b in alike.items()}
    return [same.get(sound, sound) for sound in found]


def is_heard(heard: str, ipa: str) -> bool:
    """Are these the expected sounds? What the model cannot write correctly may be written its way."""
    known = ipa
    for right, wrong in MISHEARD.items():
        known = known.replace(right, wrong)
    return sounds(heard) in (sounds(ipa), sounds(known))


def plain(marked: str) -> str:
    """The text without the brackets that mark silent letters."""
    return re.sub(r"[\[\]]", "", marked)


def must_rise(text: str) -> bool:
    """Only the voice marks a question such as "Ça va ?". One with a question word may fall."""
    last = re.split(r"[.!?]\s+", text)[-1]
    return last.endswith("?") and not QUESTION_WORDS & set(re.findall(r"\w+", last.lower()))


class Listener:
    def __init__(self, threads: int = 2):
        options = onnxruntime.SessionOptions()
        options.intra_op_num_threads = threads
        self.model = onnxruntime.InferenceSession(str(fetch(**MODEL)), options, providers=["CPUExecutionProvider"])

    def scores(self, audio: np.ndarray, rate: int) -> np.ndarray:
        """The log-probability of every sound at every moment (one row per 20 ms)."""
        length = round(len(audio) * RATE / rate)
        spectrum = np.fft.rfft(audio)[: length // 2 + 1]
        audio = np.fft.irfft(np.pad(spectrum, (0, length // 2 + 1 - len(spectrum))), length)
        audio = np.pad(audio, 5600)  # the model needs a little silence around short phrases
        audio = (audio - audio.mean()) / np.sqrt(audio.var() + 1e-7)
        logits = self.model.run(None, {"input_values": audio[None].astype(np.float32)})[0][0].astype(np.float64)
        return logits - np.logaddexp.reduce(logits, axis=1, keepdims=True)

    @staticmethod
    def heard(scores: np.ndarray) -> str:
        """The sounds the model hears, in order."""
        best = scores.argmax(axis=1)
        kept = best[np.insert(best[1:] != best[:-1], 0, True)]
        return "".join(SYMBOL[number] for number in kept if SYMBOL[number].isalpha() or SYMBOL[number] == "\u0303")

    @staticmethod
    def likelihood(scores: np.ndarray, ipa: str) -> float:
        """How well the recording fits these sounds, per sound: 0 is perfect, lower is worse (CTC forward algorithm)."""
        wanted = [VOCAB[character] for character in unicodedata.normalize("NFD", ipa).replace("ɥ", "y")]
        silence = np.logaddexp(scores[:, BLANK], scores[:, VOCAB["|"]])
        states = [None] + [state for number in wanted for state in (number, None)]
        columns = np.stack([silence if state is None else scores[:, state] for state in states], axis=1)
        total = np.full(len(states), -np.inf)
        total[:2] = columns[0, :2]
        for row in columns[1:]:
            step = np.logaddexp(total, np.insert(total[:-1], 0, -np.inf))
            skip = np.insert(total[:-2], [0, 0], -np.inf)
            may_skip = [i > 1 and state is not None and state != states[i - 2] for i, state in enumerate(states)]
            total = np.where(may_skip, np.logaddexp(step, skip), step) + row
        return float(np.logaddexp(total[-1], total[-2]) / len(wanted))


def moments(scores: np.ndarray, ipa: str) -> list[float]:
    """When the model hears each of the expected sounds, in seconds: the most likely way through the recording (CTC, best path)."""
    symbols = unicodedata.normalize("NFD", ipa).replace("ɥ", "y")
    silence = np.logaddexp(scores[:, BLANK], scores[:, VOCAB["|"]])
    states = [None] + [state for symbol in symbols for state in (VOCAB[symbol], None)]
    columns = np.stack([silence if state is None else scores[:, state] for state in states], axis=1)
    total = np.full(columns.shape, -np.inf)
    came_from = np.zeros(columns.shape, int)
    total[0, :2] = columns[0, :2]
    for row in range(1, len(columns)):
        for i, state in enumerate(states):
            before = [i, i - 1] if i else [i]
            if i > 1 and state is not None and state != states[i - 2]:
                before.append(i - 2)  # from one sound straight to the next, without a pause
            came_from[row, i] = max(before, key=lambda j: total[row - 1, j])
            total[row, i] = total[row - 1, came_from[row, i]] + columns[row, i]
    path = [len(states) - 1 if total[-1, -1] > total[-1, -2] else len(states) - 2]
    for row in range(len(columns) - 1, 0, -1):
        path.insert(0, came_from[row, path[0]])
    rows = [[row for row, i in enumerate(path) if i == 2 * at + 1] for at in range(len(symbols))]
    middle = [(first[0] + first[-1]) / 2 * 0.02 - 5600 / RATE + 0.0125 for first in rows]  # 20 ms a row, after the silence that scores() adds
    return [moment for moment, symbol in zip(middle, symbols) if symbol != "\u0303"]  # the sign of a nasal vowel is not a sound of its own


def starts(listener: "Listener", audio: np.ndarray, rate: int, ipa: str) -> list[float]:
    """When each sound begins, in seconds. The border between two sounds is where the spectrum changes most."""
    heard = moments(listener.scores(audio, rate), ipa)
    hop, width = rate // 200, rate // 40
    frames = np.stack([audio[at : at + width] * np.hanning(width) for at in range(0, len(audio) - width, hop)])
    power = np.abs(np.fft.rfft(frames, axis=1)) ** 2
    frequency = np.fft.rfftfreq(width, 1 / rate)
    edges = 700 * (10 ** (np.linspace(0, np.log10(1 + 8000 / 700), 27)) - 1)  # 25 bands, narrow for low sounds, as in the ear
    bands = np.stack([power[:, (frequency >= low) & (frequency < high)].sum(axis=1) for low, high in zip(edges[:-2], edges[2:])], axis=1)
    bands = np.log(bands + 1e-6 * bands.max())
    time = np.arange(len(frames)) * hop / rate + width / rate / 2
    change = np.zeros(len(frames))
    for i in range(1, len(frames)):
        change[i] = np.linalg.norm(bands[max(0, i - 6) : i].mean(axis=0) - bands[i : i + 6].mean(axis=0))  # 30 ms before and after
    loud = np.flatnonzero(np.abs(audio) > 0.02 * np.abs(audio).max())
    found = [loud[0] / rate]
    for one, other in zip(heard, heard[1:]):
        between = np.flatnonzero((time > one) & (time < other))
        # a slow change, as from [a] to [ʁ], has no clear border: then it is near the middle
        weight = 0.25 + 0.75 * np.sin(np.pi * (time[between] - one) / (other - one))
        found.append(float(time[between[(change[between] * weight).argmax()]]) if len(between) else (one + other) / 2)
    if len(found) > 1:
        found[0] = max(0, min(found[0], found[1] - 0.1))  # [p], [t] and [k] begin with a short silence, before they can be measured
    return [round(float(at), 2) for at in found]


def rise(audio: np.ndarray, rate: int) -> float:
    """How far the pitch climbs within the last syllable, in semitones."""
    window, hop = int(0.04 * rate), int(0.005 * rate)
    shortest, longest = rate // 420, rate // 120  # pitch periods of this voice: 120 to 420 Hz
    loudest = np.sqrt(np.convolve(audio**2, np.ones(window) / window, "same").max())
    pitch = []
    for start in range(0, len(audio) - window, hop):
        frame = audio[start : start + window] - audio[start : start + window].mean()
        echo = np.correlate(frame, frame, "full")[window - 1 :]
        period = shortest + int(echo[shortest:longest].argmax())
        voiced = np.sqrt((frame**2).mean()) > 0.12 * loudest and echo[period] > 0.5 * echo[0]
        pitch.append(rate / period if voiced else np.nan)
    pitch = np.array(pitch)
    voiced = np.flatnonzero(~np.isnan(pitch))
    tail = pitch[max(0, voiced[-1] - 50) : voiced[-1] + 1]  # the last 250 ms that carry a pitch
    tail = tail[~np.isnan(tail)]
    if np.abs(np.diff(12 * np.log2(tail))).max(initial=0) > 2:  # a jump means the pitch was misread
        return float("nan")
    return float(12 * np.log2(np.median(tail[-4:]) / np.percentile(tail, 10)))


def phrases(unit: str, *kinds: str):
    """The phrases of a unit: (id, French text, expected sounds)."""
    content = json.loads((SITE / "units" / f"{unit}.json").read_text(encoding="utf-8"))
    for kind in kinds or ("phrases",):
        for name, item in content.get(kind, {}).items():
            yield name, plain(item.get("fr") or item["like"]), item["ipa"]


def recordings(unit: str):
    """Everything in a unit that is recorded: its phrases, the lines of its conversations, and, for the vowels, typical mistakes."""
    return phrases(unit, "phrases", "lines", "mistakes")


def rivals(unit: str) -> dict[str, list[str]]:
    """For each word of the vowel trainings, the sounds of the words that learners have to tell it from."""
    content = json.loads((SITE / "units" / f"{unit}.json").read_text(encoding="utf-8"))
    ipa = {name: item["ipa"] for kind in ("phrases", "mistakes") for name, item in content.get(kind, {}).items()}
    found = {}
    for vowel in content.get("vowels", []):
        for one, other in [*vowel["pairs"], (vowel["trap"]["right"], vowel["trap"]["wrong"])]:
            found.setdefault(one, []).append(ipa[other])
            found.setdefault(other, []).append(ipa[one])
    return found


def judge(listener: Listener, audio: np.ndarray, rate: int, text: str, ipa: str) -> dict:
    """Is this recording right? Every sound must be heard, and a question must rise by 3 semitones or more."""
    scores = listener.scores(audio, rate)
    heard = listener.heard(scores)
    climb = rise(audio, rate) if must_rise(text) else None
    return {"right": is_heard(heard, ipa) and (climb is None or climb >= 3), "heard": heard, "rise": climb,
            "likelihood": listener.likelihood(scores, ipa)}


def single_sounds() -> dict[str, str]:
    """The sounds of the phonics table, each with the name of its recording: {"on": "ɔ̃", "b": "bə", ...}"""
    table = json.loads((SITE / "units" / "letters.json").read_text(encoding="utf-8"))
    found = {}
    for key, item in table.items():
        # the voice cannot say a consonant alone, so it adds a very short "uh"
        ipa = item["ipa"] if set(unicodedata.normalize("NFD", item["ipa"])) & VOWELS else item["ipa"] + "ə"
        if found.setdefault(item.get("say", key), ipa) != ipa:
            raise SystemExit(f"{key}: one recording cannot say both [{ipa}] and [{found[item['say']]}]")
    return found


def judge_sound(listener: Listener, audio: np.ndarray, rate: int, ipa: str, all_sounds: list[str]) -> dict:
    """Is this single sound right?

    The model was trained on sentences, and misjudges a sound that stands alone. After a known recording of the same voice,
    "Un café ?", it is reliable: it accepts good takes, and rejects the voice's typical mistakes, such as [o] for [u].
    The sound must also fit better than every other one of its kind. In a sentence é and è count as the same; here they do not.
    """
    lead, lead_ipa = load(SITE / "audio" / "01-bonjour" / "un-cafe.mp3")[0], "œ̃kafe"
    scores = listener.scores(np.concatenate([lead, np.zeros(rate // 20), audio]), rate)
    heard = listener.heard(scores)

    def written(sound: str) -> tuple[str, ...]:
        """How the model may write this sound."""
        if sound in ("ɛ̃", "œ̃"):
            return "ɛ̃", "œ̃"  # this voice says "in" and "un" alike when they stand alone, as many people do
        return (sound.replace("ə", "ø"),)  # the model writes a short "uh" as [ø] or [œ], so it cannot tell it from "eu"

    def fit(sound: str) -> float:
        texts = [unicodedata.normalize("NFD", lead_ipa + way) for way in written(sound)]
        return max(listener.likelihood(scores, text) * len(text) for text in texts)  # the sum, so that long and short sounds can be compared

    def is_consonant(sound: str) -> bool:
        return sound.endswith("ə") and sound != "ə"

    rivals = [other for other in all_sounds if written(other) != written(ipa) and (other == "ə" or is_consonant(other) == is_consonant(ipa))]
    margin = fit(ipa) - max(map(fit, rivals))
    return {"right": sounds(heard) == sounds(lead_ipa + ipa) and margin > 0, "heard": heard, "margin": margin}


def judge_word(listener: Listener, audio: np.ndarray, rate: int, ipa: str, others: list[str]) -> dict:
    """Is this single word right? Alone, "la" sounds like "lar" to the model, so it hears "Un café ?" first, as in judge_sound().

    others: the sounds of the words that learners have to tell it from. margin: how much better the right ones fit. The highest is the clearest.
    """
    lead, lead_ipa = load(SITE / "audio" / "01-bonjour" / "un-cafe.mp3")[0], "œ̃kafe"
    scores = listener.scores(np.concatenate([lead, np.zeros(rate // 20), audio]), rate)
    heard = listener.heard(scores)

    def fit(word: str) -> float:
        text = unicodedata.normalize("NFD", lead_ipa + word)
        return listener.likelihood(scores, text) * len(text)

    margin = fit(ipa) - max(map(fit, others))
    return {"right": sounds(heard, STRICT) == sounds(lead_ipa + ipa, STRICT) and margin > 0, "heard": heard, "margin": margin}


def clearness(listener: Listener, audio: np.ndarray, rate: int, ipa: str) -> float:
    """How clear are the vowels of a word that nothing stands before? The app hears learners like this in a vowel training.

    -> how much better the word fits than the same word with any other vowel. Below zero, the app could reject its own recording:
    it took most takes of "tu" for "ti". The app also uses a second opinion, so a browser test asks it about every word that learners say.
    """
    scores = listener.scores(audio, rate)
    word = sounds(ipa, {})

    def fit(parts: list[str]) -> float:
        text = "".join(parts)
        return listener.likelihood(scores, text) * len(text)

    others = [word[:i] + [unicodedata.normalize("NFD", other)] + word[i + 1 :] for i, sound in enumerate(word) if sound[0] in VOWELS
              for other in DISTINCT if sounds(other) != sounds(sound)]
    return fit(word) - max(map(fit, others))


def load(path: Path) -> tuple[np.ndarray, int]:
    audio, rate = soundfile.read(path, dtype="float64")
    return audio, rate
