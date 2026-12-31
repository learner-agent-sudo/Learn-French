# Spec 0007: real conversations

**Status:** built on 31 December 2026, at the learner's request (“Find and add some real French speaking conversations, so I can follow the caption while listening. Then ideally I can speak as a reply. So someone says good morning to me, then I reply.”).

## Problem

Every voice in the app is synthetic, apart from one YouTube video. It is clear, but slower and more regular than people are. And “Read aloud” only checks sentences: nobody speaks to the learner, and nobody waits for an answer.

## Proposed change

A new part, **Conversation**, in every unit, after “Read aloud”. It takes five to eight minutes and has three kinds of steps:

1. **Follow the words.** A short film of real people. The captions stand below it, in French and English. The line that is being said stands out, and each word lights up when it is said. The learner can slow the film down, hide the English, and tap any line to hear it again.
2. **Your turn.** The same person says hello, or asks a question. The film stops, and the learner answers aloud. The app marks the sounds as in “Read aloud”, and the conversation goes on. Then the roles change: the learner asks, and the person in the film answers. In Unit 7, a teacher speaks too fast: the learner asks for more slowly, and hears the question slowly.
3. **By heart.** The same once more, without the words on the screen. The microphone opens by itself when it is the learner's turn.

At the end, the learner can hear the whole conversation with their own voice in it.

All conversations also stand on one page, one tap from the first screen. None of them is locked.

## How it works

- **The films** come from *Français interactif*, a free French course of the University of Texas at Austin. Its teachers filmed French people in France and in Texas. They are cut into 17 scenes of 9 to 37 seconds. The pictures are not changed.
- **One scene is acted.** In no interview does anybody ask “Comment allez-vous ?”. For that, Unit 1 uses a dialogue of the US Foreign Service Institute's old course. It has sound only, and the app says that it is acted.
- **When is each word said?** A tool lets the listener of “Read aloud” hear each film, and spreads the sounds of the captions over it. So it also checks the captions: a line that is not what is said does not fit. In the first three films, 20 lines start after a pause, and each time is within 0.06 seconds of where the sound rises. A second program (Whisper) wrote down 734 of 768 words in the same way. The others are mostly a matter of spelling (28 for *vingt-huit*), or small words such as *et* and *alors*, which it missed above all at the noisy market.
- **Several right answers.** To “Bonjour”, both “Bonjour” and “Bonjour, madame” are right. The app takes the one that fits the whole recording best, and marks that one.
- **Words of your own.** After “Je m'appelle”, the learner says their own name. The app accepts anything there, and judges only the rest. We tested this with 23 real answers from the interviews, by eight people (“Je m'appelle Caroline”, “J'ai trente-quatre ans”): every one was recognised, and 22 were “right”. In the other one, the speaker went on after the answer. A name alone is not enough: without the start of the sentence, 18 of 19 recordings fit so badly that the app asks again.
- **Nothing blocks.** A reply that is not right can be said again or left as it is. The conversation goes on.
- **Size:** 22 to 59 kB for each second of film. The longest scene takes 1.4 MB, most take less than 1 MB. There are two formats, and the phone loads only one.

## Privacy

As in “Read aloud”: the voice stays on the phone and is forgotten when the learner leaves the page. The films are files of the app itself, so no other company learns who watches them.

## Known limits

- It is not a free conversation. The people in the films cannot react, and only the planned answers are right.
- They speak at their natural speed. That is the point, but it is hard at first. “Slowly” helps.
- The person who asks is often the teacher who made the film, and may not be a native speaker. Nor is it known who guides through Chamonix. The people who answer say that they are French, or were filmed at work in France.
- The films are from the early 2000s, small (320 × 240) and sometimes noisy.
- The university has transcripts for most of its interviews, and the captions follow them. For the scenes in the bakery, at the market, in Chamonix and in the introductions there are none: there, the captions are what the two programs heard. No French teacher has checked them.

## Licences

| Material | Licence | What we do |
|---|---|---|
| *Français interactif*, COERLL, University of Texas at Austin | CC BY 3.0 | Name it under every film, link to it, and say that the films are shortened and have new captions |
| FSI *French Basic Course* | Public domain | Name it |

## Alternatives considered

- **YouTube videos:** the app may only show them in YouTube's own player. It cannot stop them exactly after a question, and their captions cannot light up word by word.
- **Making conversations with synthetic voices:** exact and clean, but not what was asked for: real people.
- **Open conversation with an AI:** it needs a paid service, sends the voice to another company, and lets a beginner say things that nobody corrects.
- **Speech recognition of the browser:** on Android it sends the voice to Google, and it guesses the word that was meant, so mistakes disappear.

## Work items

1. The tool that cuts the films and times their words, with the films of Units 1 and 2.
2. “Follow the words”.
3. The listener: several right answers, and words of the learner's own.
4. “Your turn” and “By heart”.
5. The part in every unit, the page with all conversations, and the credits.
6. The films, captions and replies of Units 3 to 15.

Each piece is tested and committed separately. The first units go online before the others are ready.

## Testing

- For every caption: the spelling, the silent letters, that its sounds can be joined to its letters, and that each word has its time.
- On GitHub, for every change: the listener hears every film again and compares it with the captions and their times.
- In both browser engines: a film plays, stops at the right moment and lights up the right word. A recorded voice answers, and the conversation goes on to its end.

## Sources

| For | Source |
|---|---|
| Films, transcripts and who asks the questions | [Français interactif](https://laits.utexas.edu/fi/), [credits](https://laits.utexas.edu/fi/page/credits/) |
| Its licence, CC BY 3.0 | [Français interactif: how to adopt](https://laits.utexas.edu/fi/page/adopt/) |
| The old course, and that it is in the public domain | [FSI French Basic Course](https://dominik-peters.de/fsi/) |
| “Mademoiselle” is no longer used in official forms* | [Circular of 21 February 2012](https://www.legifrance.gouv.fr/circulaire/id/34682) |

\* Seen only as an excerpt in a search result.
