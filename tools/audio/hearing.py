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


def sounds(ipa: str) -> list[str]:
    """[bɔ̃ʒuʁ] -> b, ɔ̃, ʒ, u, ʁ, with the differences between speakers removed."""
    found = []
    for character in unicodedata.normalize("NFD", ipa):
        if character == "\u0303" and found:
            found[-1] += character
        elif character.isalpha():
            found.append(character)
    same = {unicodedata.normalize("NFD", a): unicodedata.normalize("NFD", b) for a, b in SAME.items()}
    return [same.get(sound, sound) for sound in found]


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


def recordings(unit: str):
    """Every phrase and line of a unit: (id, French text, expected sounds)."""
    content = json.loads((SITE / "units" / f"{unit}.json").read_text(encoding="utf-8"))
    for name, item in {**content["phrases"], **content["lines"]}.items():
        yield name, plain(item["fr"]), item["ipa"]


def judge(listener: Listener, audio: np.ndarray, rate: int, text: str, ipa: str) -> dict:
    """Is this recording right? Every sound must be heard, and a question must rise by 3 semitones or more."""
    scores = listener.scores(audio, rate)
    heard = listener.heard(scores)
    climb = rise(audio, rate) if must_rise(text) else None
    return {"right": sounds(heard) == sounds(ipa) and (climb is None or climb >= 3), "heard": heard, "rise": climb,
            "likelihood": listener.likelihood(scores, ipa)}


def load(path: Path) -> tuple[np.ndarray, int]:
    audio, rate = soundfile.read(path, dtype="float64")
    return audio, rate
