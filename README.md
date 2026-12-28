# Learn French

A free web app that teaches French to complete beginners: grammar, spelling, listening and pronunciation, in lessons of about five minutes.

**Open the app:** https://learner-agent-sudo.github.io/Learn-French/ (the capital L and F matter)

## What works today

- **Unit 1, *Bonjour !*:** 17 phrases in three lessons, then a mixed check that asks the weakest phrases first
- **Eleven kinds of exercises:** listen, choose, pair, sort, build sentences, mark silent letters, and write with letter-by-letter corrections
- **A normal and a slow recording** of every phrase
- **A listening part with a YouTube video:** two neighbours meet in a lift, and you answer six questions about what they say. The video is only loaded when you ask for it.
- **Progress** that stays in your browser, so a lesson can be left and continued

Still to come: reviews timed so that you remember, a backup file, pronunciation correction, and units 2 to 10. The plan and the known limits are in [the approved specification](specs/0001-french-app.md).

It needs a browser from 2023 or later.

## Where things are

| Folder | What it holds |
|---|---|
| `site/` | The app itself. This is the only folder that is published. |
| `site/units/` | The lessons, as plain text files |
| `site/app/` | The code. A lesson runs in `lesson.js`; each kind of exercise is one file in `exercises/`. |
| `site/audio/` | A normal and a slow recording of every phrase |
| `tests/` | Automatic checks of the lessons, the code and the app |
| `tools/` | A preview server, a check that the videos still exist, and the programs that make the icons and make and check the recordings |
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

## Publishing

Every change is tested by GitHub Actions. The app is published only if all tests pass:

- **By hand:** open **Actions > Test and publish > Run workflow** and choose the branch.
- **By itself,** when a change reaches the `main` branch. For this, GitHub must first allow `main` to publish.

GitHub lets only the branches on a list publish. It made that list when Pages was switched on, and put the branch on it that was the default at that moment. To add `main`, open **Settings > Environments > github-pages**, choose **Add deployment branch or tag rule**, type `main` and choose **Add rule** ([steps](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)).

It is also best to make `main` the default branch, under **Settings > General > Default branch** ([steps](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-branches-in-your-repository/changing-the-default-branch)).
