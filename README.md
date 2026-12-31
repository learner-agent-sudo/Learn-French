# Learn French

A free web app that teaches French to complete beginners: grammar, spelling, listening and pronunciation, in short lessons.

**Open the app:** https://learner-agent-sudo.github.io/Learn-French/ (the capital L and F matter)

## What works today

- **15 units**, from *Bonjour !* to *Demain, il fera beau*. Each has 13 to 17 phrases in three lessons, then a mixed check that asks the weakest ones first. Units 11 to 15 teach the tenses: see [the plan](specs/0004-units-and-tenses.md).
- **Grammar:** short cards with the rules, tables with all forms of a verb, and exercises in which you type the missing word. If you type a form that belongs to another person, the app says so. The Grammar page keeps every rule and table for looking up.
- **Phonics:** before you write a word by ear, a card shows which letters write which sound, and you can hear each one. The same help is one tap away while you write. The Phonics page lists all letters with their sounds, and its quiz asks the weakest ones first. See [how it works](specs/0003-phonics.md).
- **Memory review:** what you learned in earlier lessons comes back when you are about to forget it. A card on the first screen says how many questions wait today. The better you know something, the later it comes back, and the harder the question. See [how it works](specs/0005-memory-review.md).
- **Sixteen kinds of exercises:** listen, choose, pair, sort, build sentences, put letters in boxes, find missing letters, say how letters sound, mark silent letters, type a missing word, and write by ear or from memory, with letter-by-letter corrections
- **Reading aloud, with feedback:** in each unit, you read about 15 phrases into your phone. The app marks each sound, and says what was off and how to fix it. Your voice is judged on the phone itself and is never saved or sent. It needs one download of about 110 MB. It is guidance, not a verdict: see [how accurate it is](specs/0002-read-aloud.md#measured-accuracy).
- **Conversations with real people:** short films of French people, with captions in which each word lights up when it is said. Then they speak to you: the film stops, you answer aloud, and it goes on. In the end you do it by heart, without the words on the screen. Units 1 and 2 have one; the others follow. See [how it works](specs/0007-conversations.md).
- **Vowel trainings:** eleven short trainings, one for each French vowel. A drawing shows what your lips, tongue and jaw do. You hear the usual mistake, tell similar words apart, and say the vowel until it is right. When a vowel is off or doubtful in “Read aloud”, one tap takes you to its training. See [how it works](specs/0006-vowels.md).
- **A normal and a slow recording** of every phrase
- **A listening part with a YouTube video, in Unit 1:** two neighbours meet in a lift, and you answer six questions about what they say. The video is only loaded when you ask for it.
- **Progress** that stays in your browser, so every lesson can be left and continued. A backup file protects it, and takes it to another phone.

The plan and the known limits are in [the approved specification](specs/0001-french-app.md).

It needs a browser from 2023 or later.

## Where things are

| Folder | What it holds |
|---|---|
| `site/` | The app itself. This is the only folder that is published. |
| `site/units/` | The lessons and the vowel trainings, as plain text files |
| `site/app/` | The code. `player.js` plays lessons and reviews; each kind of exercise is one file in `exercises/`. |
| `site/audio/` | A normal and a slow recording of every phrase and of every word in the vowel trainings, and one of each single sound |
| `site/films/` | The films of the conversations, and when each word in them is said |
| `site/listener/` | The listener, which hears French sounds: a model in eight parts, and the program that runs it |
| `tests/` | Automatic checks of the lessons, the code and the app |
| `tools/` | A preview server, a check that the videos still exist, and the programs that make the icons, the recordings, the films and the listener |
| `specs/` | Approved plans |

The app is plain HTML, CSS and JavaScript. It uses no framework and has no build step. The packages in `package.json` are only used for testing.

## Try it and test it

You need [Node.js](https://nodejs.org) 22 or later.

```bash
npm install
```

```bash
npm start
```

```bash
npm test && npm run test:browser
```

To ask YouTube whether the videos still exist (GitHub does this every Monday):

```bash
node tools/videos.mjs
```

To listen to every recording with the sound-recognition model, you also need [Python](https://www.python.org) 3.12 or later. The first run downloads the model (90 MB).

```bash
pip install -r tools/audio/requirements.txt
```

```bash
python tools/audio/check.py
```

To make the listener again from the original model (about five minutes, 620 MB of downloads):

```bash
pip install -r tools/listener/requirements.txt
```

```bash
python tools/listener/build.py
```

## Licences

**This app must stay free of charge and non-commercial.** The listener was developed from a model that is licensed for non-commercial use only ([CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/)). Everybody whose work is used here is named on the app's About page, and for the listener in [LICENCES.txt](site/listener/LICENCES.txt).

## Publishing

Every change is tested by GitHub Actions. The app is published only if all tests pass:

- **By hand:** open **Actions > Test and publish > Run workflow** and choose the branch.
- **By itself,** when a change reaches the `main` branch. For this, GitHub must first allow `main` to publish.

GitHub lets only the branches on a list publish. It made that list when Pages was switched on, and put the branch on it that was the default at that moment. To add `main`, open **Settings > Environments > github-pages**, choose **Add deployment branch or tag rule**, type `main` and choose **Add rule** ([steps](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)).

It is also best to make `main` the default branch, under **Settings > General > Default branch** ([steps](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-branches-in-your-repository/changing-the-default-branch)).
