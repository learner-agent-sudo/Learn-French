# Learn French

A free web app that teaches French to complete beginners: grammar, spelling and pronunciation, in lessons of about five minutes.

**Open the app:** https://learner-agent-sudo.github.io/Learn-French/ (works once GitHub Pages is switched on, see below)

The plan, the ten units and the known limits are in [the approved specification](specs/0001-french-app.md).

## Where things are

| Folder | What it holds |
|---|---|
| `site/` | The app itself. This is the only folder that is published. |
| `site/units/` | The lessons, as plain text files |
| `tests/` | Automatic checks of the lessons, the code and the app |
| `tools/` | A preview server |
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

## Publishing

Every change is tested by GitHub Actions. A change on the `main` branch is published only if all tests pass.

This needs one setting, once: open **Settings > Pages** in this repository and set **Source** to **GitHub Actions**.
