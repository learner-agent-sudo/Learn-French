"""Listens to every recording in the app, and fails if one does not say what its lesson says.

  python tools/audio/check.py            everything
  python tools/audio/check.py 01-bonjour one unit
  python tools/audio/check.py sounds     the single sounds of the phonics table
  python tools/audio/check.py vowels     the words of the vowel trainings, and the mistakes in them
"""
import json
import multiprocessing
import sys

from hearing import SITE, Listener, judge, judge_sound, judge_word, load, recordings, rivals, single_sounds, starts

CLOSE = 0.06  # seconds that a measured time may differ: nobody sees less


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
    print(f"{len(jobs) - wrong} of {len(jobs)} recordings are right")
    sys.exit(bool(wrong) or not jobs)
