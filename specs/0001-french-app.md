# Spec 0001: a French app for a complete beginner

**Status:** approved on 28 December 2026. Listening with YouTube videos and [phonics](0003-phonics.md) were added the same day, at the learner's request.

**Update:** pronunciation (work item 5) has its own [spec 0002](0002-read-aloud.md) and was built before the memory review. It corrects two points below: the download is about 110 MB, not 90, and the sound-recognition model may only be used in a free, non-commercial app.

## Problem

A complete beginner wants one free web page that teaches French grammar and spelling, corrects their pronunciation, keeps them actively answering, and keeps testing what they remember.

## Proposed change

A web app on GitHub Pages for phone and computer browsers. A session takes 10 to 15 minutes: **recall** what you are about to forget, **learn** one grammar point, a few phrases and one sound, then **use** them.

| Skill | How you practise | What the app corrects |
|---|---|---|
| Grammar | Fill the gap, build the sentence, sort *le* and *la* | Shows the rule behind each mistake |
| Spelling | Type what you hear, mark the silent letters | Tells a missing accent from a wrong letter |
| Pronunciation | Say a short phrase | Names the sound that was off and how to fix it |
| Listening | Watch a short YouTube video of French speakers, then answer questions about it | Tells you what was said, and who said it |
| Memory | Mixed review of older material | Brings each item back when you are likely to forget it |

The first ten units (five more, for the tenses, are in [spec 0004](0004-units-and-tenses.md)) follow A1, the first level of the [Common European Framework](https://www.coe.int/en/web/common-european-framework-reference-languages/table-1-cefr-3.3-common-reference-levels-global-scale):

| Unit | You learn to | Grammar | Sound and spelling |
|---|---|---|---|
| 1. Bonjour ! | Greet people politely | *tu* or *vous* | Silent last letters |
| 2. Je m'appelle… | Say who you are | *être* (to be) | *é*, *è* and *e* |
| 3. Un café, s'il vous plaît | Order something | *un*, *une* | *u* and *ou* |
| 4. Le, la, les | Name things around you | *le*, *la*, *les*, plurals | *le* and *les*, silent *s* |
| 5. J'ai vingt ans | Give your age, count to 20 | *avoir* (to have) | Linked words: *les‿amis* |
| 6. Je parle un peu français | Say what you do | Verbs ending in *-er* | Silent verb endings |
| 7. Je ne comprends pas | Say no, ask for help | *ne … pas* | *an* and *on* |
| 8. Où est la gare ? | Ask questions, find your way | Question words, *est-ce que* | The French *r* |
| 9. Ma famille | Talk about your family | *mon*, *ma*, *mes* | *in* and *an* |
| 10. Petit, petite | Describe people and things | Adjective agreement | Last letters that become audible |

**Technology:** plain HTML, CSS and JavaScript. Everything is free and kept in this repository: a [French sound-recognition model](https://huggingface.co/baronx16/wav2vec2-french-phonemizer-onnx) (MIT) run by onnxruntime-web 1.31.1 (MIT), examples recorded in advance with the [Siwis voice](https://huggingface.co/rhasspy/piper-voices/blob/main/fr/fr_FR/siwis/medium/MODEL_CARD) (CC BY 4.0), and review timing by [ts-fsrs](https://www.npmjs.com/package/ts-fsrs) 6.0.1 (MIT).

## Alternatives considered

- **The browser's own speech recognition** reports words, not sounds, and [may send your voice to a server](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API).
- **A cloud pronunciation service** needs a secret key, which a public page cannot hide.
- **Hosting the videos ourselves** would keep Google out, but it is only allowed for the few videos with an open licence.

## Privacy

The app itself has no account, tracking or advertising. Your voice is analysed on your device, then discarded. Your progress stays in your browser, with a backup file. The code and lessons are public, and GitHub [logs visitors' IP addresses](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages).

The videos are the exception. They come from YouTube, which belongs to Google. Nothing is loaded from there until you ask for a video; Google then receives your IP address and may show ads. The app uses YouTube's [privacy-enhanced mode](https://support.google.com/youtube/answer/171780), in which Google says it does not use the view to personalise YouTube or ads.

## Known limits

- **Pronunciation is guidance, not a verdict.** On 14 minutes of native speech, the model caught 95% of simulated mistakes and wrongly flagged about 1% of correct sounds. Expect less accuracy for learners.
- **It cannot hear an English-style *r*,** so that sound is taught but not corrected.
- **It has not been tested on a phone.** The model is a one-time 90 MB download.
- **No French speaker has checked the lessons or the audio.** An AI writes the lessons; the voice is synthetic. Both are checked automatically, as described below.
- **The videos belong to others,** who can remove them. The questions rest on the transcript that the video's maker publishes, not on the sound itself.

## Work items

Each piece is small, tested and committed separately. Approved work goes to a `main` branch, which GitHub Pages publishes.

1. App skeleton and automatic tests
2. Lesson engine and Unit 1, with audio: **first usable version**
3. Listening with YouTube videos, starting with Unit 1
4. Memory review and backup file
5. Pronunciation correction
6. Units 2 to 5
7. Units 6 to 10
8. Phone layout, offline use and accessibility checks

## Testing

Nothing is published until these pass, run by GitHub Actions ([free for public repositories](https://docs.github.com/en/billing/concepts/product-billing/github-actions)):

- **Lessons:** spelling, verb forms and noun genders match independent French reference data; gaps are checked by hand.
- **Audio:** the recognition model hears the right sounds in every recording.
- **App:** every exercise type is played through in a real browser, at phone and computer sizes.

The videos are checked separately, every week and when a lesson changes: each one still exists, comes from the expected channel and may be shown on other websites. If one disappears, GitHub reports it, and the rest of the app can still be published.
