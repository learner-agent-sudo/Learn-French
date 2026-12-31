// Read a phrase aloud. The app marks every sound that was off, and says how to fix it.
// Without the listener (listener.js), or if it fails, learners compare their own voice with the app's by ear.
import { h } from '../dom.js';
import { drawing } from '../drawing.js';
import { entry } from '../french.js';
import { join } from '../letters.js';
import { wake } from '../listener.js';
import { listen, listenSmall, say } from '../sound.js';
import { explain, french } from '../write.js';
import { question, scores } from './parts.js';
import { judged, lettering, marksExplained, microphone, worth, yourVoice } from './speaking.js';

/** vowel: in a vowel training, only this vowel is judged. The learner first hears the phrase, and sees how the mouth makes the vowel. */
export function aloud({ phrase, line, scene, who, says, vowel }, lesson) {
  const { unit } = lesson;
  const trained = unit.vowels.find((one) => one.id === vowel);
  const id = phrase ?? line;
  const { fr, en, ipa, how } = entry(unit, id);
  const groups = join(fr, ipa);
  const text = lettering(fr, groups);
  const mine = yourVoice(() => own);
  const sound = listen(unit, id, { more: mine });
  const other = says && h('ol', { class: 'script' }, h('li', { class: 'theirs' },
    h('span', { class: 'who' }, who), listenSmall(unit, says), h('span', { class: 'says' }, french(entry(unit, says).fr), ' ', h('span', { class: 'meaning' }, entry(unit, says).en))));
  const meaning = marksExplained();

  let own = null; // the learner's voice, to listen to
  let tries = 0;
  let said = false; // was it right once?
  let best = null;
  let result; // what the player will be told

  const skip = h('button', { type: 'button', class: 'button quiet', onclick: lesson.skip }, 'Skip');
  const controls = [skip, ...[sound.element, other].filter(Boolean).flatMap((part) => [...part.querySelectorAll('button')])];
  const mic = microphone({ name: trained ? 'Say it' : 'Read aloud', press: read, changed: (state) => { for (const control of controls) control.disabled = state !== 'ready'; } });

  /** What the player will remember. */
  const outcome = () => ({ again: true, done: said || lesson.returning, helped: best !== 1, results: best === null || trained ? {} : scores(unit, id, best) }); // what will not come today is not asked for a third time
  /** Compare by ear: no marks, and nothing is remembered. */
  const byEar = (...notes) => ({ ...outcome(), done: true, verdict: null, notes: [...notes, 'Now compare: tap “Listen”, then “You”.'] });

  async function judge(recording) {
    tries += 1;
    own = recording.own;
    mine.hidden = false;
    if (!lesson.hears) return byEar();
    const answer = await judged(unit, recording, {
      phrases: [groups], trained, others: trained ? [] : Object.keys({ ...unit.phrases, ...unit.lines }),
      misheard: (instead) => `That sounded like *${instead}* Read what is on the screen.`,
      unclear: () => 'I could not match this with the phrase. Listen to it first, then read it a little more slowly.',
    });
    if (!answer) return null;
    if (answer.failed) return byEar(answer.failed);
    text.mark(answer.marks);
    if (answer.verdict !== 'again') {
      meaning.hidden = Boolean(trained);
      said ||= answer.verdict === 'right';
      best = worth(answer.verdict, tries, best);
    }
    return { ...outcome(), ...answer };
  }

  async function read() {
    result = await mic.take([fr], judge);
    return result && lesson.finish();
  }

  return {
    title: question(scene ? explain(scene) : trained ? 'Listen, then say it.' : 'Read this aloud.'),
    body: [other, text.element, h('p', { class: 'meaning' }, en), sound.element, how && h('p', { class: 'aside' }, explain(how)),
      trained && h('div', { class: 'reminder' }, drawing(trained.mouth, `The mouth for ${unit.letters[trained.sound].write}`).element, h('p', {}, explain(trained.remind))), meaning].filter(Boolean),
    foot: h('div', {}, mic.hint, h('div', { class: 'actions' }, skip, mic.button)),
    byItself: true,
    start() {
      if (lesson.hears) wake().catch(() => {}); // a failure is explained when it matters
      if (lesson.quiet) return;
      if (says) say(unit, says);
      if (trained) sound.play();
    },
    check: () => result,
    again() {
      mic.button.focus({ preventScroll: true });
      read();
    },
  };
}
