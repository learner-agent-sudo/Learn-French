"""Measures when each sound begins in the slow recordings of a unit, so that the app can light up its letters.

  python tools/audio/make_times.py 01-bonjour

Run it after make.py. It writes site/audio/01-bonjour.json: {"bonjour": [0.12, 0.29, ...]}, one number of seconds per sound.
"""
import json
import sys

from hearing import SITE, Listener, load, phrases, starts

if __name__ == "__main__":
    [unit] = sys.argv[1:]
    listener = Listener(threads=4)
    times = {name: starts(listener, *load(SITE / "audio" / unit / f"{name}-slow.mp3"), ipa) for name, _, ipa in phrases(unit)}
    lines = ",\n".join(f"  {json.dumps(name)}: {json.dumps(found)}" for name, found in times.items())
    (SITE / "audio" / f"{unit}.json").write_text(f"{{\n{lines}\n}}\n", encoding="utf-8")
    print(f"{len(times)} phrases measured")
