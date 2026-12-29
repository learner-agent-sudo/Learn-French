# Spec 0004: units 2 to 15, with grammar and the tenses

**Status:** built on 29 December 2026, at the learner's request. Units 2 to 10 were approved with [spec 0001](0001-french-app.md). Units 11 to 15 are new.

## Problem

When this was written, only Unit 1 could be used. The approved plan taught one tense, the present. The learner also wants to say what happened and what will happen.

## Proposed change

Five more units teach the tenses. The course then looks like this:

| Unit | You learn to | Grammar | Sound and spelling |
|---|---|---|---|
| 2. Je m'appelle… | Say who you are | *être* (to be), *il* and *elle* | *é*, *è* and *e* |
| 3. Un café, s'il vous plaît | Order something | *un*, *une*, *je voudrais* | *u* and *ou* |
| 4. Le, la, les | Name things around you | *le*, *la*, *l'*, *les*, plurals | *le* and *les*, silent *s* |
| 5. J'ai vingt ans | Give your age, count to 20 | *avoir* (to have) | Linked words: *les‿amis* |
| 6. Je parle un peu français | Say what you do | **Present** of verbs in *-er* | Silent verb endings |
| 7. Je ne comprends pas | Say no, ask for help | *ne … pas* | *an* and *on* |
| 8. Où est la gare ? | Ask questions, find your way | Question words, *est-ce que* | The French *r* |
| 9. Ma famille | Talk about your family | *mon*, *ma*, *mes* | *in* and *an* |
| 10. Petit, petite | Describe people and things | Adjectives agree | Last letters that become audible |
| 11. Je vais manger | Say what you are going to do | **Near future:** *aller* and a verb | *-er* sounds like *é* |
| 12. J'ai mangé | Say what you did | **Past** with *avoir* | *é*, *er* and *ez*: one sound |
| 13. Je suis allé au marché | Say where you went | **Past** with *être*, agreement | Endings that you only see |
| 14. Quand j'étais petit | Say how things used to be | **Imperfect** | *-ais*, *-ait*, *-aient*: one sound |
| 15. Demain, il fera beau | Talk about the future | **Simple future**, and which tense to choose | *-rai*, *-ras*, *-ra* |

Each unit has three lessons of about seven minutes, a phonics quiz, a part to read aloud and a unit check.

Grammar needs more than the app has today:

1. **From unit to unit.** The first screen opens the unit in use and lists the others. Every written unit can be opened at any time. Words and letters of earlier units count as known.
2. **Verb tables.** One card shows all persons of a verb. The endings stand out, silent letters are in pencil, and every form can be heard.
3. **Typed verb forms.** “Type the missing word”: *nou[s] … français* with the verb *parler*. If you type a form that belongs to another person or tense, the app says so.
4. **A Grammar page** with every rule and verb table so far, to look things up.
5. **Grammar in the unit check.** Four of its twelve questions are about the rules of the unit.

## Known limits

- **It is a beginner's course, not all of French grammar.** It covers the usual topics of the first level (A1) and part of the second (A2), with the most common verbs. The conditional and the subjunctive are left for later.
- **Some forms sound the same,** such as *parle*, *parles* and *parlent*. A dictation therefore always shows the English meaning, and no listening question offers two options that sound alike.
- **No French speaker has checked the lessons.** An AI writes them, and automatic tests compare them with reference data, as before.
- **The new units have no video yet.**

## Alternatives considered

- **Teaching several tenses at once.** But the past needs *avoir* and *être*, and the near future needs *aller*, so the present comes first. The [descriptions of the levels](https://pedagogie.ac-clermont.fr/ecole-inclusive/casnav/wp-content/uploads/sites/2/2025/12/CECRL-reperes-pour-le-A2.pdf) follow the same order: near future and past first, then the imperfect and the simple future.
- **Grammar only as pages to read.** That is less work, but the learner asked for an interactive app.

## Work items

Each piece is tested, committed and published separately.

1. The app for several units
2. Verb tables, typed forms, the Grammar page, grammar in the unit check
3. Units 2 to 15, one after another

## Testing

- Spelling, noun genders and verb forms in every tense match independent French reference data.
- The recognition model hears the right sounds in every recording.
- Every step of every lesson is played, right and wrong, in Chrome's engine at phone size. Each kind of exercise is also played in Safari's engine.
- Nothing is asked before it has been taught, in this unit or an earlier one.
- Progress saved before this change is kept.

## Sources

These pages could not be opened while building. Search results with excerpts were read, not the full documents. The facts of each unit are listed on its own page in the app.

| For | Source |
|---|---|
| Which grammar belongs to which level | [Inventaire linguistique des contenus clés](https://www.france-education-international.fr/document/cecrl), France Éducation international |
| Near future and past at A1; imperfect and simple future at A2 | [What the DELF exams ask](https://www.digischool.fr/articles/fle/grammaire-delf-a1-a2-b1-b2/), digiSchool (in French) |
| Simple future and imperfect as an introduction at A2 | [Reference points for A2](https://pedagogie.ac-clermont.fr/ecole-inclusive/casnav/wp-content/uploads/sites/2/2025/12/CECRL-reperes-pour-le-A2.pdf), Académie de Clermont-Ferrand (in French) |
