# Learn French

A free web app that teaches French to complete beginners: grammar, spelling and pronunciation, in lessons of about five minutes.

**Open the app:** https://learner-agent-sudo.github.io/Learn-French/ (works once GitHub Pages is switched on, see below)

The plan, the ten units and the known limits are in [the approved specification](specs/0001-french-app.md).

## Where things are

| Folder | What it holds |
|---|---|
| `site/` | The app itself. This is the only folder that is published. |
| `site/units/` | The lessons, as plain text files |
| `site/audio/` | A normal and a slow recording of every phrase |
| `tests/` | Automatic checks of the lessons, the code and the app |
| `tools/` | A preview server, and the programs that make and check the recordings |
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

To listen to every recording with the sound-recognition model, you also need [Python](https://www.python.org) 3.12 or later. The first run downloads the model (90 MB).

```bash
pip install -r tools/audio/requirements.txt
```

```bash
python tools/audio/check.py
```

## Publishing

Every change is tested by GitHub Actions. A change on the `main` branch is published only if all tests pass.

This needs one setting, once: open **Settings > Pages** in this repository and set **Source** to **GitHub Actions**.
