# Spec 0005: memory review and backup file

**Status:** built on 29 December 2026, at the learner's request. It is work item 4 of [spec 0001](0001-french-app.md).

## Problem

Each unit ends with a check. After that, nothing brings its phrases back, and what is not repeated is forgotten. Also, all progress lies in one browser: if its data is deleted or the phone is lost, everything is gone.

## Proposed change

**1. A memory review.** A card on the first screen says how many questions are waiting today. They come from all finished lessons, mixed. What you know comes back later and later. What you miss comes back the next day, or after a few days if you have known it for long:

| Your answers | It comes back after |
|---|---|
| Always right | 2 days, then 11 days, 7 weeks, 5 months |
| Wrong at first, then always right | 1 day, then 2 days, 6 days, 18 days, 6 weeks |
| Right three times, then wrong | 2 days, 11 days, 7 weeks, then 3 days |

**2. Harder questions as you learn.**

| How well you know something | What the review asks |
|---|---|
| New, or forgotten lately | Recognise it: what does it mean, which one do you hear, what do you say, which word is missing |
| Known for a week or more | Work with it: write what you hear, build the sentence, put letters in boxes, mark silent letters, type the missing word |
| Known for three weeks or more | Produce it: write the French for an English meaning, with only the first letter of each word as a help |

**3. A page “Your progress”.** It shows how much comes back and when. There you save a backup file, share it with another app if the browser allows that, bring one back, or delete everything.

## How it works

- **Timing.** The method is FSRS-6, which the flash-card program Anki also offers. For each phrase, sentence and sound it keeps two numbers, how long you will know it and how hard it is for you, and asks again when the chance that you still know it has fallen to 90%. Every answer counts, also those in lessons, the unit check and the phonics quiz. Reading aloud does not: it shows that you can say a phrase, not that you know what it means.
- **Learners who have begun already** lose nothing. The app has kept their answers from the start and works out the timing from them.
- **Never anything new.** The review only asks what finished lessons have taught. Even wrong options are phrases that you have met, and you only write words whose letters a card has explained.
- **Short.** A review has at most 20 questions, which takes about 7 minutes. If more are waiting, it asks those first that you most likely still know, because they are the quickest to save, and offers the rest afterwards. A review that you leave can be continued on the same day.
- **Backup.** The file is plain text. It holds your answers and their dates, and no name. Bringing it back adds to what is there: nothing is deleted, and of two results for the same phrase, the later one counts. So it also works for moving to another phone. A lesson you were in the middle of is not in the file.

## Known limits

- **The app cannot remind you.** That needs a server. You see the card when you open the app.
- **The timing is a forecast.** Its standard settings come from other people's flash cards, not from your answers.
- **A choice can be guessed.** One guess in three is right. That is one reason why the questions become harder.
- **A backup is only as fresh as the day you saved it.** The app does not save one by itself.
- **Saving and sharing the file has not been tried on a real phone.**

## Alternatives considered

- **The library `ts-fsrs` inside the app,** as spec 0001 planned. Version 6.0.1 has become several files and a second package, which this app could only load after adding a build step. The app needs about 40 lines of it. So it has its own version of the published formulas, and the tests compare it with version 5.4.2 of the library, which uses the same method.
- **Fixed steps** of 1, 3, 7, 14 and 30 days. They are easier to explain, but the same for what you find easy and what you find hard.
- **An account on a server.** It could remind you and keep several phones in step. But it costs money to run, and your data would leave your phone.

## Work items

Each piece is tested and committed separately.

1. Remember when each phrase comes back
2. Choose today's questions
3. The review itself, and its card on the first screen
4. “Your progress”, with the backup file

## Testing

- The timing agrees with the makers' own program on thousands of random series of answers.
- After every lesson of the course, reviews are made for the days that follow: each question can be answered, and nothing in it is new.
- Reviews are played in Chrome's and Safari's engines, with right and wrong answers, with sound on and off, and across several days.
- A backup file is saved, brought back in an empty browser and in one with progress, and refused if it is damaged or not a backup.
- Progress saved before this change is kept.

## Sources

Pages marked * could not be opened while building. Search results with excerpts were read, not the full documents.

| For | Source |
|---|---|
| Testing yourself and spreading practice over time are the two study techniques rated highest | Dunlosky and others (2013), [doi.org/10.1177/1529100612453266](https://doi.org/10.1177/1529100612453266)*, summarised by the [American Federation of Teachers](https://www.aft.org/ae/fall2013/dunlosky)* |
| The method FSRS-6 and its standard settings | The program code of [ts-fsrs](https://www.npmjs.com/package/ts-fsrs), versions 5.4.2 and 6.0.1 (MIT licence) |
| What to ask first if too much is waiting | [Anki forum](https://forums.ankiweb.net/t/which-is-the-most-recommended-display-order-for-fsrs/65483)*. These are findings of users, not research. |
| Which files a browser may share | [Web Share](https://www.w3.org/TR/web-share/)*, W3C; [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share)* lists `.txt` among those that can usually be shared |
