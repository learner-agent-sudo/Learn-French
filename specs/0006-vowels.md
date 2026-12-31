# Spec 0006: train each vowel

**Status:** built on 31 December 2026, at the learner's request (“Can u improve the course to teach me that?”).

## Problem

“Read aloud” often answers “Almost”. The learner asks whether their vowels are the reason, for example the first *a* of *madame*, and how to get better.

**Is the app right about that *a*?** Most likely, yes:

| Test | Result |
|---|---|
| *madame*, said 50 times by French speakers on their own devices | Neither *a* was ever corrected |
| *a* in 945 single words by 25 French speakers | 1% of right ones corrected. An “uh” in its place was noticed in 93% |
| *Madame* by an English-sounding synthetic voice, as “muh-DAHM” | “Almost”: *a* sounded like “uh” |

English makes a vowel weak when it is not stressed. French does not. So *madame* needs the same full “ah” twice.

**Why “Almost” so often?** One sound that is off is enough. We measured how many sounds the app corrects:

| Who read | Sounds corrected | A phrase of 8 sounds gets “Almost” or worse |
|---|---|---|
| 462 French speakers | 1.2% | about 1 in 15 |
| Four British university students of French | 5.0% | about 1 in 3 |

The students' weakest sounds were all vowels: *ou* (38% corrected), *on* (15%), *eu* (13%), *i* (12%), *in* (11%), *an* (10%) and *u* (9%).

The app can say that a vowel is off, but it does not teach how to make it. That is missing.

## Proposed change

**1. A training for each vowel.** There are eleven, of about three minutes each: *a*, *ou*, *u*, *i*, *é*, *è*, *eu*, *o*, *on*, *an* and *in*. Each has four steps:

1. **See it.** A drawing shows the lips from the front, and the tongue and the jaw from the side. It moves from a sound that you know to the new one: from “ee” to *u*, only the lips go forward.
2. **Hear the trap.** The right word and the typical mistake, one after the other: *madame* and “muh-dam”.
3. **Tell them apart.** Three questions with words that differ only in this vowel, such as *la* and *le*.
4. **Say it.** A short word, a longer one, then a whole phrase. Only this vowel is judged, so there is one thing to think about.

**2. Straight from a correction to its training.** When a vowel is off in “Read aloud”, or the app is not sure about it, the answer has a link “Practise *a*”. Afterwards you go on where you were.

**3. Clearer answers in “Read aloud”.**
- “Almost” says how many sounds were right: “8 of 9 sounds were right.”
- The advice fits the mistake. An *a* that became “uh” gets another answer than one that became “eh”.
- If you begin to speak before the microphone is on, the app says so.
- A weak vowel gets a hint. Before, “Read aloud” praised “Bonjour, muh-dam”. Now it adds: “I am not sure about the first *a* in *madame*. It was close to “uh”.” That is a hint, not an “Almost”.

**4. A page “Vowels”,** one tap from the first screen. It remembers how often each vowel was right lately, and suggests the weakest.

**5. Part of the course.** Units 1 to 11 each get the training that fits them best, before “Read aloud”: *a* in Unit 1, *eu* where *le*, *la* and *les* are taught, *ou* with *où*.

## How it works

- **Judging one vowel** uses the same listener as “Read aloud”, on the phone itself. It can judge a single short word, too: in the test with single words by French speakers, it corrected 1.4% of the right vowels in words of one or two sounds, and 1.5% in long words. Of clearly wrong vowels, it noticed 93% and 88%.
- **A weak vowel is doubted sooner than before.** The listener gives two opinions. One knows common words, and forgives a weak vowel in them. The other only follows the sound. Now the second one is enough for a doubt, if “uh” is what it hears best. An *a* is doubted even if “uh” only comes close. In “Read aloud”:

  | What was said | Doubted or corrected before | Now |
  |---|---|---|
  | “Bonjour, muh-dam”, 60 recordings of a synthetic French voice | 0% | 100% |
  | One weak vowel in a phrase of any unit, 376 recordings of the same voice | 70% | 85% |
  | The same with an American voice, 200 recordings | 54% | 73% |
  | 268 *a* by the four British students | 4% | 10% |
  | 4,794 vowels in 494 sentences by French speakers | 3% | 4% |

- **A training is stricter than “Read aloud”.** Here, the right vowel has to fit better than every other one, and a doubt already means “Almost”. It notices 89% and 81% of the weak vowels in the second and third rows. The price: of 2,025 right vowels in single words by French speakers, it doubts 4%, and “Read aloud” 3%.

- **The drawings** are made by the app from five numbers per vowel: how open the jaw is, how round the lips are, how far forward and how high the tongue is, and whether air goes through the nose. The numbers follow the usual description of French vowels.
- **What is remembered:** for each vowel, what was heard the last 20 times. It stays in the browser with the rest of your progress, and is part of the backup file.
- **Recordings** are made with the same voice as before, and checked by measurement: each vowel has to be heard as itself, and each mistake as the mistake. This voice seldom says a short word like *tu* clearly, so hundreds of takes were made of some words, and the clearest were kept. Words that it never says clearly, such as *du*, were replaced. Judged as strictly as a learner, every vowel is accepted in all 182 recordings, and each of the usual mistakes is noticed.

## Known limits

- **In-between vowels are noticed less often.** The test used clear vowels of French speakers. A learner's vowel can lie between two.
- **Some weak vowels still pass,** most of all the *o* of words like *comment*: “Read aloud” notices about half of them.
- **The app cannot tell *é* from *è*,** or a French *i* from the “i” of “sit”. The training shows the difference, but the app cannot check it.
- **We know how often it corrects learners, not how often it is right to.** Nobody has marked the mistakes in their recordings by hand. The four students were not beginners.
- **The drawings are simplified.** They follow written descriptions, not pictures of real mouths.
- **There is one voice for the listening questions,** a synthetic one. Studies on ear training use several speakers.
- **No French teacher has checked the trainings.**

## Alternatives considered

- **Being less strict,** so that “Almost” comes less often. That would look better, but teach nothing.
- **A meter that moves while you speak.** It is hard to read while talking. A clear answer after each try is easier to use.
- **Speech recognition of the browser** reports words, not vowels, and may send the voice to a server.
- **Videos of a mouth.** They would show more, but we know of none that is free to use for all eleven vowels, and each would need a connection.

## Work items

Each piece is tested and committed separately.

1. Clearer answers in “Read aloud”
2. The words, texts and recordings for the vowels
3. The drawings
4. The training
5. The page “Vowels”, the links, and what is remembered
6. The trainings as a part of Units 1 to 11

## Testing

- Every word is checked against the dictionary, and its letters against its sounds, as in the units.
- The words of a listening question differ in one vowel only.
- The app accepts its own recording of everything that the learner has to say, judged as strictly as the learner. It notices every deliberate mistake.
- A training is played through in Chrome's and Safari's engines with a simulated microphone: right, wrong, silent and refused.
- Progress saved before this change is kept, and older backup files can still be brought back.

## Sources

Pages marked * could not be opened while building. Search results with excerpts were read, not the full documents.

| For | Source |
|---|---|
| French keeps every vowel full, where English weakens it | Arizona State University, [French Pronunciation Workshop](https://www.asu.edu/courses/fpw/section_ECaduc/)*; Portland State University, [Sons et lettres](https://content.library.pdx.edu/files/PDXScholar/sons-et-lettres/91/)*. In fast talk, French vowels also get weaker: [Meunier and Espesser](https://hal.archives-ouvertes.fr/hal-01205592/file/Meunier_Espesser_draft_JOP2011.pdf)* |
| Lips, tongue, jaw and nose for each vowel | Office québécois de la langue française, [Les traits articulatoires des voyelles](https://vitrinelinguistique.oqlf.gouv.qc.ca/22133/la-prononciation/notions-de-base-en-phonetique/les-traits-articulatoires-des-voyelles)*; [Phonologie du français contemporain](https://www.projet-pfc.net/le-projet-pfc-ef/le-francais-explique/prononciation/2/)* |
| Starting from a sound that the learner knows, such as “ee” for *u* | [FrenchToday](https://www.frenchtoday.com/blog/french-pronunciation/vowels/)*; [Lawless French](https://www.lawlessfrench.com/pronunciation/u/)* |
| English vowels glide, French ones stay still | Arizona State University, [Diphthongs](https://www.asu.edu/courses/fpw/section_Diphthongs/index.html)* |
| *ou* and *u* are hard for English speakers | [Turner, University of Southampton](https://eprints.soton.ac.uk/486141/)* |
| Teaching pronunciation helps | [Lee, Jang and Plonsky (2015)](https://experts.nau.edu/en/publications/the-effectiveness-of-second-language-pronunciation-instruction-a-/)*, 86 studies |
| Seeing the mouth helps more than hearing alone | [Inceoglu](https://d.lib.msu.edu/etd/2350/FULL_TEXT/view)*, on French nasal vowels |
| Recordings used to measure | [Common Voice](https://commonvoice.mozilla.org/)*, version 13, with sounds written by [Cnam-LMSSC](https://huggingface.co/Cnam-LMSSC) (CC BY 4.0); [LANGSNAP](https://slabank.talkbank.org/access/French/LANGSNAP.html)*, University of Southampton. They were only measured; nothing of them is in the app. |
