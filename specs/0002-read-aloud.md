# Spec 0002: read aloud, and get feedback

**Status:** built on 28 December 2026 for Unit 1. It is work item 5 of [spec 0001](0001-french-app.md), brought forward at the learner's request.

## Problem

The learner wants to read French aloud into a phone and be told which sounds were right and which to fix.

## Proposed change

Each unit gets a part called **Read aloud**, reached from the first screen and never locked.

1. A phrase appears, with silent letters in pencil. You tap the microphone and read it. The recording stops by itself.
2. The app marks the letters: right, off, or not sure. It names at most two faults, says what it heard, and how to fix it: “*u* sounded like “oo”. Say “ee”, keep your tongue there, and round your lips.”
3. You can hear the phrase, hear yourself, and say it again. Saying it again never makes a good result worse. Single words come first, then whole phrases, then your side of a conversation.
4. The last screen names the sounds that were off more than once.

## How it works

Everything runs on the phone. A sound-recognition model, the **listener**, says how likely each speech sound is in every 20 milliseconds. The app then asks, sound by sound, whether the recording fits clearly better with a typical mistake in that place: an *n* after a nasal vowel, “oo” for *u*, a silent letter that was said.

The listener is one download of about **110 MB**, kept in the browser. The app asks first, shows the progress, and goes on where it stopped if the connection breaks. Without it, you can still record yourself and compare by ear.

While you read, the page uses about 220 MB of memory, and up to 340 MB for the longest recording. This was measured in Chromium on a computer. On some Android phones, Chrome may be a 32-bit program, which has less room for memory. We only know this from reports of 2021. To be safe, the listener was also tried in a 32-bit version of Chrome's engine: it works, and gives the same answers.

## Privacy

The recording stays in the phone's memory and is dropped when you leave the screen. It is never saved or sent. The microphone is only on while you record.

## Measured accuracy

| Recordings | Result |
|---|---|
| The app's own 68 recordings | No sound reported as wrong |
| 990 single words by French speakers | 1.2% of sounds reported as wrong, often rightly |
| 61 short phrases by speakers from Cameroon, Chad, Congo and Gabon | 1.3% of sounds |
| 494 sentences by 462 French speakers on their own devices | 1.2% of sounds |
| Vowels in 945 single words by 25 French speakers | 1.0% of right vowels reported as wrong. Of other vowels in their place, 94% noticed |
| 178 recordings of four British university students of French | 5.0% of sounds |
| 295 deliberate mistakes by synthetic voices | 75% noticed |
| 50 silent letters said aloud, by synthetic voices | 96% noticed |
| The app's own recordings with street noise added | 1 phrase in 8 wrongly corrected |

## Known limits

- **It is guidance, not a verdict.** It misses about one mistake in four, and sometimes corrects a sound that was right.
- **It does not judge the *r*.** French speakers often swallow it, and the model cannot tell an English *r* from a French one.
- **It often misses *on* said as *an*,** and *v* said as *w*.
- **One sound that is off gives “Almost”.** With the numbers above, that happens to French speakers in about 1 of 15 phrases with 8 sounds.
- **Real learners were first measured on 31 December 2026,** and only four of them. Nobody has marked their mistakes by hand. So we know how often the app corrects them, not how often it is right to. [Spec 0006](0006-vowels.md) has the details.
- **No phone was at hand for these tests.** On a phone, an answer should take one to four seconds, depending on the phone and the length of the phrase; this is an estimate.
- **Noise makes it worse.** The app says so when it hears noise.
- **A phone with very little free memory may not be able to start the listener.** The app says so, and lets you compare by ear.

## Licences

The listener comes from a model by [Cnam-LMSSC](https://huggingface.co/Cnam-LMSSC/wav2vec2-french-phonemizer) (MIT licence). Its authors developed it from a [model by Meta](https://huggingface.co/facebook/wav2vec2-base-fr-voxpopuli-v2) under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/), which forbids commercial use. **So this app must stay free of charge and non-commercial** for as long as it uses this listener.

## Alternatives considered

- **Speech recognition of the browser** reports words, not sounds, and may send the voice to a server.
- **The version planned in spec 0001,** with 4-bit numbers, is 6 MB smaller but took nearly twice as long for each answer.
- **A version of 56 MB,** unpacked on the phone, took over four seconds to start and needed more than twice the memory.
- **More threads** would answer faster, but GitHub Pages cannot send the headers that browsers require for them.

## Work items

1. Compare a recording with a phrase
2. The listener: how it is built, its files, its download
3. The microphone
4. The part “Read aloud” in Unit 1
5. Tests from microphone to correction, then publish

## Testing

- The quick calculation gives the same numbers as trying every way one by one.
- Every recording of the app, played to the listener in a real browser, passes without a correction.
- Typical mistakes are named correctly.
- The part is played through with a simulated microphone: right, wrong, silent, refused, and with a broken download.
