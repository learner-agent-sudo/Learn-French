"""Makes the films of the conversations: cuts them out of the sources, sets them to the loudness of the app's voice, and measures when each word is said.

  python tools/audio/make_films.py 01-bonjour            all films of a unit
  python tools/audio/make_films.py 01-bonjour hello      only this one
  python tools/audio/make_films.py 01-bonjour --times    measures the words again, and leaves the films as they are

films.json says where each film comes from: [archive, film in it, from, to], in seconds. The words of its captions are in the unit's own file.
Every cut is set to the same loudness. So where one person is louder than another, each has a cut of their own, even if nothing is left out between them.
Nothing is changed in the pictures. It writes, to site/films/:
  01-bonjour/hello.webm   for Chrome, Firefox and Edge
  01-bonjour/hello.mp4    the same for older iPhones
  01-bonjour/hello.webp   the picture before it starts. A source without pictures has none
  01-bonjour.json         {"hello": {"seconds": 9.7, "lines": {"virginie": [[1.21], 1.75], ...}}}: when each word begins, and when the line is over

It needs ffmpeg, with the encoders libvpx-vp9, libopus, libx264, aac and libwebp.
"""
import json
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

import numpy as np

from following import CLEAR, FADE, FILMS, PICTURES, SOURCES, films_of, lengths, load_film, times, tokens
from hearing import CACHE, Listener, fetch

LOUDNESS, HIGHEST = 0.1, 0.89  # of the speech, and of its peaks: as in make.py, so that films and app are equally loud
SIZE = "320:240"  # the sources have no more
# The quality is the same for all films. Only a picture that moves or flickers much is held to a limit, because phones pay for their data.
WEBM = ["-c:v", "libvpx-vp9", "-crf", "40", "-b:v", "300k", "-maxrate", "360k", "-bufsize", "720k", "-g", "30", "-row-mt", "1", "-cpu-used", "1", "-c:a", "libopus", "-b:a", "64k", "-ac", "1"]
MP4 = ["-c:v", "libx264", "-crf", "27", "-maxrate", "340k", "-bufsize", "680k", "-preset", "slow", "-g", "30", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-c:a", "aac", "-b:a", "80k", "-ac", "1"]


def ffmpeg(*arguments):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *map(str, arguments)], check=True)


def source(archive: str, name: str | None) -> Path:
    """The file that a cut is taken from. Archives are downloaded once."""
    path = fetch(**SOURCES["archives"][archive])
    if name is None:
        return path
    film = CACHE / "films" / f"{name}.mp4"
    if not film.exists():
        film.parent.mkdir(exist_ok=True)
        with zipfile.ZipFile(path) as files, files.open(f"{archive}/{name}.mp4") as inside, film.open("wb") as out:
            shutil.copyfileobj(inside, out)
    return film


def gain(path: Path, start: float, end: float) -> float:
    """What makes the speech in this cut as loud as the app's own voice."""
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(start), "-t", str(end - start), "-i", path, "-ac", "1", "-ar", "48000", "-f", "f32le", "-"], check=True, capture_output=True).stdout
    audio = np.frombuffer(raw, np.float32).astype(np.float64)
    level = np.sqrt(np.convolve(audio**2, np.ones(960) / 960, "same"))
    speech = level[level > 0.1 * level.max()]
    return min(LOUDNESS / np.sqrt((speech**2).mean()), HIGHEST / np.abs(audio).max())


def make(unit: str, name: str, cuts: list, still: float | None = None):
    """Cut, join and encode one film."""
    folder = FILMS / unit
    folder.mkdir(parents=True, exist_ok=True)
    inputs, steps, joined = [], [], ""
    for i, ((archive, film, start, end), length) in enumerate(zip(cuts, lengths(cuts))):
        path = source(archive, film)
        inputs += ["-ss", start, "-t", f"{length:.3f}", "-i", path]
        steps.append(f"[{i}:a]aresample=48000,aformat=channel_layouts=mono,volume={gain(path, start, end):.4f},afade=t=in:d={FADE},afade=t=out:st={length - FADE:.3f}:d={FADE},asetpts=PTS-STARTPTS[a{i}]")
        if film:
            steps.append(f"[{i}:v]fps={PICTURES},scale={SIZE},setsar=1,setpts=PTS-STARTPTS[v{i}]")
        joined += f"[v{i}][a{i}]" if film else f"[a{i}]"
    seen = bool(cuts[0][1])
    steps.append(f"{joined}concat=n={len(cuts)}:v={int(seen)}:a=1{'[v]' if seen else ''}[a]")
    outputs = ["-map", "[v]"] * seen + ["-map", "[a]", "-map_metadata", "-1"]
    for kind, settings in (("webm", WEBM), ("mp4", MP4)):
        settings = settings if seen else settings[settings.index("-c:a"):]
        ffmpeg(*inputs, "-filter_complex", ";".join(steps), *outputs, *settings, folder / f"{name}.{kind}")
    if seen:
        ffmpeg("-ss", still, "-i", folder / f"{name}.mp4", "-frames:v", "1", "-c:v", "libwebp", "-quality", "80", folder / f"{name}.webp")


def measure(listener: Listener, unit: str, name: str, lines: dict, cuts: list) -> dict:
    """When each word of a film is said. Prints what the captions say, to be compared with what is heard."""
    audio, rate = load_film(FILMS / unit / f"{name}.webm")
    found = times(listener, audio, rate, lines, cuts)
    for line, one in found.items():
        words = tokens(lines[line]["fr"])
        if len(words) != len(one["at"]):
            raise SystemExit(f"{unit}/{name}/{line}: {len(words)} words in the caption, but {len(one['at'])} in its sounds")
        mark = "ok   " if one["fit"] >= lines[line].get("clear", CLEAR) else "CHECK"
        print(f"{mark} {line:22} fit {one['fit']:6.2f}  " + "  ".join(f"{at:.2f} {word}" for at, word in zip(one["at"], words)) + f"  | {one['to']:.2f}")
    return {"seconds": round(len(audio) / rate, 2), "lines": {line: [one["at"], one["to"]] for line, one in found.items()}}


if __name__ == "__main__":
    unit, *only = sys.argv[1:]
    again = "--times" in only
    only = [name for name in only if name != "--times"]
    films = films_of(unit)
    notes = FILMS / f"{unit}.json"
    known = json.loads(notes.read_text(encoding="utf-8")) if notes.exists() else {}
    listener = Listener(threads=4)
    for name in only or films:
        if not again:
            make(unit, name, **SOURCES["films"][unit][name])
        sizes = ", ".join(f"{path.suffix[1:]} {path.stat().st_size / 1000:.0f} kB" for path in sorted((FILMS / unit).glob(f"{name}.*")))
        print(f"{unit}/{name}: {sizes}")
        known[name] = measure(listener, unit, name, films[name]["lines"], SOURCES["films"][unit][name]["cuts"])
    rows = [f'  {json.dumps(name)}: {{ "seconds": {known[name]["seconds"]}, "lines": {{\n' + ",\n".join(f"    {json.dumps(line)}: {json.dumps(at)}" for line, at in known[name]["lines"].items()) + "\n  } }"
            for name in films if name in known]
    notes.write_text("{\n" + ",\n".join(rows) + "\n}\n", encoding="utf-8")
