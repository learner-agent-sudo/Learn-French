# Spec 0003: phonics

**Status:** built on 28 December 2026 for Unit 1, at the learner's request.

## Problem

Lesson 1 asks the learner to write *Bonjour* by ear. No lesson explains which letters write which sound, so a beginner cannot do it.

## Proposed change

One picture is used everywhere: **a row of boxes, one box for each sound**, with a speaker above it. A letter that nobody says has a dashed box without a speaker.

1. **Learn.** Before a word is dictated, a card shows how it is written: *b – on – j – ou – r*. You can hear each box. New letters get a clue: *ou* is “oo”, as in “soup”.
2. **Practise.** You hear the word and put its letters in the boxes. A mistake is explained: “*oi* is “wa”. Here you hear “oo”: *ou*.”
3. **Use.** The dictation gets a **Help** button. It shows the empty boxes. Tap a speaker to hear one sound, or tap “?” to see its letters. Hearing is free; seeing letters counts as help. This is the only exercise that is typed and not tapped, so the screen says so. The extra keys for é or ç only appear when they are wanted or needed: the learner took them for a list of answers.
4. **Look up and review.** A **Phonics** page lists the letters of the units so far, each with its sound, a clue and a word. Its quiz has ten questions of two kinds: which letters are missing in the word you hear, and how do these letters sound? It only asks what the finished lessons have taught, the weakest letters first.

No dictation may ask for letters that no earlier card has taught. An automatic test makes sure of it.

Three things are improved on the way:

- **The Android keyboard hides “Check” and “I don’t know”.** Since version 108, Chrome no longer makes the page smaller when the keyboard opens. The page can [ask for the old behaviour](https://developer.chrome.com/blog/viewport-resize-behavior).
- **A lesson that gets new steps starts from the beginning.** From now on, the learner keeps their place and sees the new steps first.
- **Opening another part loses the place in a lesson.** The app remembered one unfinished lesson. From now on it remembers all of them, and the home screen leads back from the quiz to the lesson.

## How it works

- **One table for all units,** `site/units/letters.json`, says how each group of letters sounds and gives its clue.
- **One recording for each sound,** by the same synthetic voice as the phrases. Alone, this voice says some vowels wrongly: its *ou* sounds like “oh”. So it says a word, pauses, and then says the sound; the word is cut off. A French sound-recognition model checks every recording against all other sounds of the table.
- **The boxes light up while the slow recording plays.** The same model has measured when each sound begins.
- **The app remembers how each letter went** in the boxes and in the quiz. The result counts for all units, because the letters are the same.

## Known limits

- **From sound to letters, French is not regular.** One sound often has several spellings: “oh” can be *o*, *au* or *eau*. Phonics makes a taught word easy to write. It cannot tell you how to spell a word you have never seen.
- **The clues are approximate.** They compare French sounds with English words. The recordings are closer.
- **The voice cannot say a consonant alone.** It adds a very short “uh”.
- **No French speaker has checked** the clues, the synthetic voice or its single sounds.

## Alternatives considered

- **No dictation in the first lessons.** But spelling is one of the learner’s goals.
- **Phonetic symbols,** such as [ɔ̃]. They are exact, but a second alphabet to learn.
- **A phonics course before Lesson 1.** That means many rules before the first useful word. We follow the advice to teach each sound [in a word that the learner knows](https://ldpedagogy.york.ac.uk/resources/illustrative-example-resources/phonics/french).
- **Cutting the sounds out of the words.** They are clipped, and their neighbours can be heard in them.

## Work items

1. The table, the recordings of single sounds and their check
2. When each sound begins in the slow recordings
3. The boxes: the card that teaches and the exercise
4. The new steps in Lessons 1 to 3
5. Help in the dictation, and the keyboard
6. Keeping the learner’s place, in a changed lesson and when another part is opened
7. The Phonics page and its quiz

## Testing

- Every single recording is the right sound, and not closer to any other.
- Every dictated letter was taught before.
- All steps are played right and wrong in Chromium and in Safari’s engine, by touch and by keyboard, in light and dark.
- A lesson saved before this change is continued at the same place, also after a quiz in between.
- Every quiz question has three different answers, and every wrong one is explained.
- The dictation is played on a screen as low as the one above an Android keyboard, also while a small mistake is corrected. The word, the keys and the advice are then in view together.

## Sources

Some of these websites could not be opened while building. For those, search results with excerpts were read, not the full pages.

| For | Source |
|---|---|
| Teaching a sound in a known word, silent last letters as a topic of their own | [Language-Driven Pedagogy](https://ldpedagogy.york.ac.uk/resources/illustrative-example-resources/phonics/french), University of York |
| One box for each sound | [Elkonin boxes](https://www.readingrockets.org/classroom/classroom-strategies/elkonin-boxes), Reading Rockets |
| Why phonics belongs in language lessons | [Research review](https://www.gov.uk/government/publications/curriculum-research-review-series-languages/curriculum-research-review-series-languages), Ofsted, 2021 |
| How little is known about the best method | [Woore, 2022](https://ora.ox.ac.uk/objects/uuid:cccdaca3-a1de-4cbd-8c1e-f7ecc07988ed), University of Oxford |
| Reading French is more regular than writing it | [A review of French spelling research](https://lead.ube.fr/wp-content/uploads/2023/09/000154-la-consistance-orthographique-en-production-verbale-ecrite-une-breve-synthese.pdf) (in French) |
| How each group of letters sounds | Lawless French: [ou](https://www.lawlessfrench.com/pronunciation/ou/), [oi](https://www.lawlessfrench.com/pronunciation/oi/), [c](https://www.lawlessfrench.com/pronunciation/c/), [ç](https://www.lawlessfrench.com/pronunciation/cedilla/), [i](https://www.lawlessfrench.com/pronunciation/i/), [j](https://www.lawlessfrench.com/pronunciation/j/), [on](https://www.lawlessfrench.com/pronunciation/on/), [en](https://www.lawlessfrench.com/pronunciation/en/), [short e](https://www.lawlessfrench.com/pronunciation/e-instable/) |
