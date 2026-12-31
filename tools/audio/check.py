"""Listens to every recording in the app, and fails if one does not say what its lesson says.

  python tools/audio/check.py            everything
  python tools/audio/check.py 01-bonjour one unit
  python tools/audio/check.py sounds     the single sounds of the phonics table
  python tools/audio/check.py vowels     the words of the vowel trainings, and the mistakes in them

A unit's films are checked with it: does each caption say what is said, and at that time?
"""
import json
import multiprocessing
import sys

from following import CLEAR, FILMS, SOURCES, films_of, load_film, times
from hearing import SITE, Listener, judge, judge_sound, judge_word, load, recordings, rivals, single_sounds, starts

CLOSE = 0.06  # seconds that a measured time may differ: nobody sees less
CLOSE_IN_FILMS = 0.1  # there, words run into each other
ALIKE = 0.95  # how alike the sound of the two formats of a film is, at the same moments: 1 is the same. They have 0.98 and more


def start():
    global listener
    listener = Listener(threads=1)


def check(job):
    folder, name, text, ipa = job
    recording = load(SITE / "audio" / folder / f"{name}.mp3")
    if folder == "sounds":
        return job, judge_sound(listener, *recording, ipa, list(single_sounds().values()))
    plain_name = name.removesuffix("-slow")
    others = rivals(folder).get(plain_name)
    if others:  # a single word that learners have to tell from another one
        return job, judge_word(listener, *recording, ipa, others)
    verdict = judge(listener, *recording, text, ipa)
    times = SITE / "audio" / f"{folder}.json"
    noted = json.loads(times.read_text(encoding="utf-8")).get(plain_name) if times.exists() else None
    if name.endswith("-slow") and noted:  # when each sound begins, for lighting up its letters
        found = starts(listener, *recording, ipa)
        verdict["late"] = max(abs(a - b) for a, b in zip(found, noted, strict=True))
    return job, verdict


def check_film(job):
    """Compare a film with its captions. -> what is wrong, as sentences"""
    unit, name = job
    lines = films_of(unit)[name]["lines"]
    noted = json.loads((FILMS / f"{unit}.json").read_text(encoding="utf-8"))[name]["lines"]
    (webm, rate), (mp4, _) = (load_film(FILMS / unit / f"{name}.{kind}") for kind in ("webm", "mp4"))
    wrong = []
    shorter = min(len(webm), len(mp4))
    if webm[:shorter] @ mp4[:shorter] < ALIKE * ((webm @ webm) * (mp4 @ mp4)) ** 0.5:
        wrong.append(f"its two formats do not sound the same at the same time. Run make_films.py {unit} {name} again.")
    for line, found in times(listener, webm, rate, lines, SOURCES["films"][unit][name]["cuts"]).items():
        if found["fit"] < lines[line].get("clear", CLEAR):
            wrong.append(f"{line}: \"{lines[line]['fr']}\" does not fit ({found['fit']})")
        late = max(abs(a - b) for a, b in zip(found["at"], noted[line][0], strict=True))
        if late > CLOSE_IN_FILMS:
            wrong.append(f"{line}: the times of its words are {late:.2f} s off. Run make_films.py {unit} {name} --times again.")
    return job, len(lines), wrong


if __name__ == "__main__":
    folders = sys.argv[1:] or ["sounds", "vowels", *sorted(path.stem for path in (SITE / "units").glob("[0-9]*.json"))]
    jobs = [(unit, name + speed, text, ipa) for unit in folders if unit != "sounds" for name, text, ipa in recordings(unit) for speed in ("", "-slow")]
    if "sounds" in folders:
        jobs += [("sounds", name, name, ipa) for name, ipa in single_sounds().items()]
    Listener()  # downloads the model once, before the work is shared out
    wrong = 0
    with multiprocessing.Pool(initializer=start) as pool:
        for (folder, name, text, ipa), verdict in pool.imap(check, jobs):
            if not verdict["right"]:
                wrong += 1
                more = f"rise {verdict['rise']}" if "rise" in verdict else f"ahead of the next sound by {verdict['margin']:.1f}"
                print(f"WRONG {folder}/{name}: \"{text}\" should be [{ipa}], heard [{verdict['heard']}], {more}")
            if verdict.get("late", 0) > CLOSE:
                wrong += 1
                print(f"WRONG {folder}/{name}: the times of its sounds are {verdict['late']:.2f} s off. Run make_times.py again.")
        films = [(unit, name) for unit in folders if (SITE / "units" / f"{unit}.json").exists() for name in films_of(unit)]
        captions = off = 0
        for (unit, name), lines, problems in pool.imap(check_film, films):
            captions, off = captions + lines, off + len(problems)
            for problem in problems:
                print(f"WRONG {unit}/{name}: {problem}")
    print(f"{len(jobs) - wrong} of {len(jobs)} recordings are right")
    print(f"{len(films)} films with {captions} captions, {off} problems")
    sys.exit(bool(wrong or off) or not jobs)
