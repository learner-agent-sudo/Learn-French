"""Listens to every recording in the app, and fails if one does not say what its lesson says.

  python tools/audio/check.py            every unit
  python tools/audio/check.py 01-bonjour one unit
"""
import multiprocessing
import sys

from hearing import SITE, Listener, judge, load, recordings


def start():
    global listener
    listener = Listener(threads=1)


def check(job):
    unit, name, text, ipa = job
    return job, judge(listener, *load(SITE / "audio" / unit / f"{name}.mp3"), text, ipa)


if __name__ == "__main__":
    units = sys.argv[1:] or sorted(path.stem for path in (SITE / "units").glob("[0-9]*.json"))
    jobs = [(unit, name + speed, text, ipa) for unit in units for name, text, ipa in recordings(unit) for speed in ("", "-slow")]
    Listener()  # downloads the model once, before the work is shared out
    wrong = 0
    with multiprocessing.Pool(initializer=start) as pool:
        for (unit, name, text, ipa), verdict in pool.imap(check, jobs):
            if not verdict["right"]:
                wrong += 1
                print(f"WRONG {unit}/{name}: \"{text}\" should be [{ipa}], heard [{verdict['heard']}], rise {verdict['rise']}")
    print(f"{len(jobs) - wrong} of {len(jobs)} recordings are right")
    sys.exit(bool(wrong) or not jobs)
