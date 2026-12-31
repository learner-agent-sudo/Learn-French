"""When is each word of a film said? The captions of the conversations follow the voice with these times.

The model of hearing.py hears the film, one cut after another. Its sounds are then spread over the lines of the captions, in their order (CTC, best path).
So a caption that does not say what is said in the film is noticed, too: its sounds do not fit.
"""
import json
import re
import unicodedata
from pathlib import Path

import numpy as np

from hearing import BLANK, HERE, SITE, VOCAB, Listener

FILMS = SITE / "films"
SOURCES = json.loads((HERE / "films.json").read_text(encoding="utf-8"))
PICTURES = 30  # a second. Every cut has a whole number of them, so that picture and sound stay together
FADE = 0.03  # seconds, at both ends of every cut: no click
PIECE, OVERLAP = 20, 2  # seconds. A long cut is heard in pieces
STEP, FIRST = 0.02, 0.0125  # seconds: how far the rows of the model are apart, and where the first one is
ALIKE = ["aɑɐʌ", "eɛ", "oɔɒ", "øœəɜ", "iɪɨ", "uʊ", "ʁrxɣɹɾ", "wʍ", "vβ"]  # what site/app/ear.js takes together, too
CLEAR = -1.6  # how well a line has to fit, per sound. Where a noise or a second voice covers it, the line itself has a lower "clear"


def films_of(unit: str) -> dict:
    """The films of a unit, from its file: { name: { cuts, still, lines: { id: { who, fr, en, ipa } } } }"""
    return json.loads((SITE / "units" / f"{unit}.json").read_text(encoding="utf-8")).get("conversation", {}).get("films", {})


def lengths(cuts: list) -> list[float]:
    """How long each cut of a film is, in seconds."""
    return [round((end - start) * PICTURES) / PICTURES for _, _, start, end in cuts]


def load_film(path: Path) -> tuple[np.ndarray, int]:
    """The sound of a film, as one channel."""
    import av  # only films need it

    with av.open(str(path)) as film:
        rate = film.streams.audio[0].rate
        mono = av.AudioResampler(format="flt", layout="mono", rate=rate)
        frames = [piece.to_ndarray()[0] for frame in film.decode(audio=0) for piece in mono.resample(frame)]
    return np.concatenate(frames).astype(np.float64), rate


def joins(cuts: list) -> list[float]:
    """When each cut but the first one begins, in seconds."""
    return [sum(lengths(cuts)[:number]) for number in range(1, len(cuts))]


def hear(listener: Listener, audio: np.ndarray, rate: int, cuts: list) -> np.ndarray:
    """The log-probability of every sound at every moment of a film, one row per 20 ms. Sounds that are alike are taken together."""
    rows = []
    edges = [0, *(round(join / STEP) for join in joins(cuts)), round(len(audio) / rate / STEP)]
    for first, last in zip(edges, edges[1:]):  # the model measures a voice against all that it hears with it. So a quiet voice needs a cut of its own
        cut = audio[round(first * STEP * rate) : round(last * STEP * rate)]
        starts = range(0, max(1, len(cut) - OVERLAP * rate), (PIECE - OVERLAP) * rate)
        for start in starts:
            part = cut[start : start + PIECE * rate]
            lead = 5600 // 320  # rows of the silence that scores() puts before the sound: 17.5 of them
            scores = listener.scores(part, rate)[lead:][: round(len(part) / rate / STEP)]
            shared = round(OVERLAP / STEP / 2)  # each piece gives the half of the overlap that is nearer to its middle
            rows.append(scores[shared if start else 0 : None if start == starts[-1] else -shared])
    scores = np.concatenate(rows)
    assert len(scores) == edges[-1], f"{len(scores)} rows, but {edges[-1]} were expected"
    pooled = scores.copy()
    for group in ALIKE:
        columns = [VOCAB[symbol] for symbol in group if symbol in VOCAB]
        pooled[:, columns] = np.logaddexp.reduce(scores[:, columns], axis=1, keepdims=True)
    pooled[:, BLANK] = np.logaddexp(scores[:, BLANK], scores[:, VOCAB["|"]])  # the space between two words is no sound
    return pooled


def spread(scores: np.ndarray, words: list[list[int]], edges: list[int]) -> list[tuple[int, int]]:
    """The most likely way through the film: the first and the last row of each symbol (CTC, best path). edges: the rows at which a cut begins. No word goes across them."""
    symbols = [symbol for word in words for symbol in word]
    states = [BLANK] + [state for symbol in symbols for state in (symbol, BLANK)]
    numbers = np.array(states)
    inside = np.ones(len(states), bool)
    inside[2 * np.cumsum([0, *map(len, words)])] = False  # between two words
    skips = np.array([i > 1 and state != BLANK and state != states[i - 2] for i, state in enumerate(states)])  # from one sound straight to the next
    total = np.full(len(states), -np.inf)
    total[:2] = scores[0, numbers[:2]]
    came = np.zeros((len(scores), len(states)), np.int8)
    for row in range(1, len(scores)):
        ways = np.stack([total, np.insert(total[:-1], 0, -np.inf), np.where(skips, np.insert(total[:-2], [0, 0], -np.inf), -np.inf)])
        came[row] = ways.argmax(axis=0)
        total = ways.max(axis=0) + scores[row, numbers]
        if row + 1 in edges:
            total[inside] = -np.inf
    at = len(states) - (1 if total[-1] > total[-2] else 2)
    path = [at]
    for row in range(len(scores) - 1, 0, -1):
        at -= int(came[row, at])
        path.append(at)
    path = np.array(path[::-1])
    return [(int(rows[0]), int(rows[-1])) for rows in (np.flatnonzero(path == 2 * i + 1) for i in range(len(symbols)))]


def change(audio: np.ndarray, rate: int) -> tuple[np.ndarray, np.ndarray]:
    """How much the sound changes at every moment: at the border between two sounds, most."""
    hop, width = rate // 200, rate // 40
    frames = np.stack([audio[at : at + width] * np.hanning(width) for at in range(0, len(audio) - width, hop)])
    power = np.abs(np.fft.rfft(frames, axis=1)) ** 2
    frequency = np.fft.rfftfreq(width, 1 / rate)
    edges = 700 * (10 ** (np.linspace(0, np.log10(1 + 8000 / 700), 27)) - 1)
    bands = np.stack([power[:, (frequency >= low) & (frequency < high)].sum(axis=1) for low, high in zip(edges[:-2], edges[2:])], axis=1)
    bands = np.log(bands + 1e-6 * bands.max())
    sums = np.vstack([np.zeros(bands.shape[1]), np.cumsum(bands, axis=0)])
    middle = np.arange(6, len(bands) - 6)
    found = np.zeros(len(bands))
    found[middle] = np.linalg.norm((sums[middle] - sums[middle - 6]) - (sums[middle + 6] - sums[middle]), axis=1)  # 30 ms before and after
    return np.arange(len(bands)) * hop / rate + width / rate / 2, found


def loudness(audio: np.ndarray, rate: int) -> np.ndarray:
    """Decibels, for every 10 ms."""
    width = rate // 100
    pieces = audio[: len(audio) // width * width].reshape(-1, width)
    return 10 * np.log10((pieces**2).mean(axis=1) + 1e-9)


def parts(ipa: str) -> list[list[int]]:
    """The symbols of every word: "ʒə sɥi" -> two lists. A nasal vowel is a vowel, and then the sign for the nose."""
    text = unicodedata.normalize("NFD", ipa).replace("ɥ", "y")
    return [[VOCAB[symbol] for symbol in word if symbol in VOCAB] for word in text.split()]


def times(listener: Listener, audio: np.ndarray, rate: int, lines: dict, cuts: list) -> dict:
    """For every line of a film with these cuts: { at: when each word begins, to: when the last one is over, fit: how well its sounds fit, per sound }. In seconds."""
    scores = hear(listener, audio, rate, cuts)
    words = {name: parts(line["ipa"]) for name, line in lines.items()}
    edges = joins(cuts)
    found = iter(spread(scores, [word for line in words.values() for word in line], [round(edge / STEP) for edge in edges]))
    rows = {name: [[next(found) for _ in word] for word in line] for name, line in words.items()}
    when, changes = change(audio, rate)
    loud = loudness(audio, rate)
    result, before = {}, None
    order = list(rows)
    for number, name in enumerate(order):
        at = []
        for word in rows[name]:
            first = word[0][0] * STEP + FIRST
            earliest = max([first - 0.3, 0 if before is None else before, *(edge + FADE for edge in edges if edge < first)])  # a cut begins with a change, too
            between = np.flatnonzero((when > earliest) & (when <= first + 0.01))
            nearer = 0.5 + 0.5 * (when[between] - earliest) / max(first - earliest, 1e-6)  # after a pause, noises come first
            at.append(float(when[between[(changes[between] * nearer).argmax()]]) if len(between) else first)
            before = word[-1][1] * STEP + FIRST
        after = rows[order[number + 1]][0][0][0] * STEP if number + 1 < len(order) else len(audio) / rate
        voice = np.percentile(loud[int(at[0] * 100) : int(before * 100) + 1], 80)
        around = np.percentile(loud[max(0, int(at[0] * 100) - 100) : int(before * 100) + 100], 10)  # how loud it is without a voice
        end = before
        while end < min(before + 0.45, after) and loud[min(int(end * 100), len(loud) - 1)] > max(voice - 22, around + 6):  # the last sound dies away
            end += 0.01
        first, last = rows[name][0][0][0], rows[name][-1][-1][1]
        symbols = [symbol for word in words[name] for symbol in word]
        fit = likelihood(scores[max(0, first - 3) : last + 4], symbols)
        result[name] = {"at": [round(one, 2) for one in at], "to": round(min(end + 0.06, after), 2), "fit": round(fit, 2)}
    for name, following in zip(order, order[1:]):  # the next line may begin a little before its first sound is recognised
        result[name]["to"] = min(result[name]["to"], result[following]["at"][0])
    return result


def likelihood(scores: np.ndarray, symbols: list[int]) -> float:
    """How well a piece of the film fits these sounds, per sound: 0 is perfect, lower is worse (CTC, all ways together)."""
    states = [BLANK] + [state for symbol in symbols for state in (symbol, BLANK)]
    skips = np.array([i > 1 and state != BLANK and state != states[i - 2] for i, state in enumerate(states)])
    total = np.full(len(states), -np.inf)
    total[:2] = scores[0, states[:2]]
    for row in scores[1:]:
        step = np.logaddexp(total, np.insert(total[:-1], 0, -np.inf))
        total = np.where(skips, np.logaddexp(step, np.insert(total[:-2], [0, 0], -np.inf)), step) + row[states]
    return float(np.logaddexp(total[-1], total[-2]) / len(symbols))


def tokens(marked: str) -> list[str]:
    """The words of a caption, as the app lights them up: a sign that stands alone belongs to the word before it."""
    return re.sub(r" (?=[!?:;…]( |$))", "\u00a0", re.sub(r"[\[\]]", "", marked)).split(" ")
