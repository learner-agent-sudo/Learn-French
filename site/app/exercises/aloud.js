// Read a phrase aloud. The app marks every sound that was off, and says how to fix it.
// Without the listener (listener.js), or if it fails, learners compare their own voice with the app's by ear.
import { correct, correctVowel } from '../coach.js';
import { h } from '../dom.js';
import { entry, plain, typeset } from '../french.js';
import { icon } from '../icons.js';
import { join, soundsIn } from '../letters.js';
import { hear, wake } from '../listener.js';
import { record } from '../microphone.js';
import { drawing } from '../drawing.js';
import { listen, listenSmall, replay, say, stop } from '../sound.js';
import { heardIn, trainingsFor, vowelOf } from '../training.js';
import { explain, french } from '../write.js';
import { question, scores } from './parts.js';

const NOISY = 20; // with fewer decibels between voice and room, the marks are less certain: the learner is told

const BUTTON = { wait: 'One moment…', on: 'Speak now', speaking: 'I am listening…', judging: 'Checking…' };
const PROBLEMS = {
  closed: 'The microphone is still off. Tap “Read aloud” again, and choose “Allow while visiting the site”.',
  blocked: 'Your browser blocks the microphone for this app. In Chrome, tap the three dots at the top right, then Settings, Site settings, Microphone. Under “Blocked”, tap this site, then “Allow”. Is it not there? Then open your phone’s Settings, Apps, Chrome, Permissions, Microphone, and allow it.',
  missing: 'I cannot reach a microphone. If you opened this page inside another app, open it in Chrome instead.',
  busy: 'Another app is using the microphone. Close it, then try again.',
  dead: 'Your phone sends only silence. Swipe down twice from the top of the screen, and switch the microphone on.',
  silence: 'I did not hear you. Hold the phone closer to your mouth, and speak a little louder.',
  noise: 'It is too noisy here: I cannot tell your voice from the rest. Try a quieter place, or hold the phone closer.',
  failed: 'The recording did not work. Check your connection, then try again.',
};
const PAUSE = { short: 1.1, long: 1.9 }; // seconds of silence that end a recording: longer if the phrase itself has a pause

/** The phrase in large letters. Each group of letters that writes a sound can be marked; silent letters are in pencil. */
function lettering(fr, groups) {
  const words = [h('span', { class: 'word' })];
  const spans = groups.map(({ letters, sounds, silent }) => {
    if (sounds || silent) {
      const span = h('span', { class: silent ? 'sound silent' : 'sound' }, typeset(letters));
      words.at(-1).append(span);
      return span;
    }
    const [, sign, space] = typeset(letters).match(/^(.*?)( ?)$/); // a comma stays with its word; the space after it is where a line may end
    words.at(-1).append(sign);
    if (space || sign === '-') words.push(space, h('span', { class: 'word' }));
    return null;
  });
  return {
    element: h('p', { class: 'sounds', lang: 'fr' }, h('span', { class: 'unseen' }, plain(typeset(fr))), h('span', { 'aria-hidden': 'true' }, words)),
    /** marks: from the listener. The worst mark of a group counts. */
    mark(marks) {
      spans.forEach((span, group) => {
        const [worst] = ['off', 'unsure', 'right'].filter((mark) => marks.some((one) => one.group === group && one.mark === mark && (one.sound || mark !== 'right')));
        if (worst) span.dataset.mark = worst;
        else delete span?.dataset.mark;
      });
    },
  };
}

/** What the marks mean. */
export const legend = () => h('ul', { class: 'legend' }, [
  ['right', 'on', 'You said this sound.'], ['off', 'u', 'I heard something else.'], ['unsure', 'e', 'I am not sure.'], [null, 'r', 'No mark: I cannot judge the r.'],
].map(([mark, letters, meaning]) => h('li', {}, h('span', { class: 'sounds', lang: 'fr' }, h('span', { class: 'sound', 'data-mark': mark }, letters)), h('span', {}, meaning))));

/** vowel: in a vowel training, only this vowel is judged. The learner first hears the phrase, and sees how the mouth makes the vowel. */
export function aloud({ phrase, line, scene, who, says, vowel }, lesson) {
  const { unit } = lesson;
  const trained = unit.vowels.find((one) => one.id === vowel);
  const name = trained ? 'Say it' : 'Read aloud'; // the button
  const id = phrase ?? line;
  const { fr, en, ipa, how } = entry(unit, id);
  const groups = join(fr, ipa);
  const text = lettering(fr, groups);
  const sound = listen(unit, id);
  const other = says && h('ol', { class: 'script' }, h('li', { class: 'theirs' },
    h('span', { class: 'who' }, who), listenSmall(unit, says), h('span', { class: 'says' }, french(entry(unit, says).fr), ' ', h('span', { class: 'meaning' }, entry(unit, says).en))));
  const meaning = h('details', { hidden: true }, h('summary', {}, 'What do the marks mean?'), legend());

  let taking = null; // the recording in progress
  let own = null; // the learner's voice, to listen to
  let tries = 0;
  let said = false; // was it right once?
  let best = null; // the best score so far. Saying it again never makes it worse, so that practice is free.
  let result; // what the player will be told

  const mine = h('button', { type: 'button', class: 'button quiet', hidden: true, onclick: () => replay(own, (state) => { mine.dataset.state = state; }) }, icon('play'), 'You');
  sound.element.lastElementChild.before(mine);
  const hint = h('p', { class: 'mic-hint', role: 'status' });
  const words = h('span', {}, name);
  const button = h('button', { type: 'button', class: 'button mic', 'data-state': 'ready', onclick: press }, icon('microphone'), words);
  const skip = h('button', { type: 'button', class: 'button quiet', onclick: lesson.skip }, 'Skip');
  const players = [sound.element, other].filter(Boolean).flatMap((part) => [...part.querySelectorAll('button')]);

  function show(state) {
    button.dataset.state = state;
    button.style.setProperty('--level', 0);
    words.textContent = BUTTON[state] ?? name;
    button.setAttribute('aria-disabled', String(['wait', 'judging'].includes(state))); // a button that is truly switched off would lose the keyboard
    for (const control of [skip, ...players]) control.disabled = state !== 'ready'; // the microphone would hear a recording
  }

  function press() {
    if (button.dataset.state === 'ready') read();
    else if (['on', 'speaking'].includes(button.dataset.state)) taking.stop(); // no need to wait for the pause at the end
  }

  /** What the player will remember. */
  const outcome = () => ({ again: true, done: said || lesson.returning, helped: best !== 1, results: best === null || trained ? {} : scores(unit, id, best) }); // what will not come today is not asked for a third time
  /** Compare by ear: no marks, and nothing is remembered. */
  const byEar = (...notes) => ({ ...outcome(), done: true, verdict: null, notes: [...notes, 'Now compare: tap “Listen”, then “You”.'] });

  async function judge({ samples, clear, early }) {
    const slow = setTimeout(() => { hint.textContent = 'Your phone is working on it. The first answer takes longest.'; }, 4000);
    try {
      const others = trained ? [] : Object.entries({ ...unit.phrases, ...unit.lines }).map(([other, { ipa: sounds }]) => [other, soundsIn(sounds)]);
      const heard = await hear(samples, { groups, sounds: soundsIn(ipa), strict: Boolean(trained) }, others);
      const marks = trained ? heard.marks.filter(({ sound }) => sound && vowelOf(unit.vowels, sound) === trained) : heard.marks; // those that count
      const { verdict, tally, notes, faults, doubt } = trained ? correctVowel(groups, heard, marks) : correct(groups, heard);
      const cut = early && verdict !== 'right' && 'You may have begun before I was listening. Wait for “Speak now”.';
      if (['other', 'unclear'].includes(verdict)) {
        text.mark([]);
        return { ...outcome(), verdict: 'again', notes: [cut, verdict === 'other'
          ? `That sounded like *${entry(unit, heard.other).fr}* Read what is on the screen.`
          : 'I could not match this with the phrase. Listen to it first, then read it a little more slowly.'].filter(Boolean) };
      }
      text.mark(marks);
      meaning.hidden = Boolean(trained);
      said ||= verdict === 'right';
      best = Math.max(best ?? 0, { right: tries > 1 ? 0.5 : 1, nearly: 0.5, wrong: 0 }[verdict]);
      return {
        ...outcome(), verdict, tally, faults, notes: [cut, ...notes, clear < NOISY && 'It is noisy around you, so I may be wrong.'].filter(Boolean),
        vowels: heardIn(unit.vowels, trained ? marks : marks.filter(({ mark }) => mark !== 'unsure')), train: trained ? [] : trainingsFor(unit.vowels, doubt ? [doubt] : faults),
      };
    } catch (error) {
      if (error.name === 'AbortError') return null; // the learner left
      console.error(error);
      return byEar('The listener does not work right now. Your phone may be short of memory: closing other apps can help.');
    } finally {
      clearTimeout(slow);
      hint.textContent = '';
    }
  }

  async function read() {
    stop();
    hint.textContent = '';
    show('wait');
    const pause = /[,.!?] \S/.test(plain(fr).replace(/ ([!?])/g, '$1')) ? PAUSE.long : PAUSE.short;
    taking = record({ pause }, (news) => {
      if (typeof news === 'number') button.style.setProperty('--level', news.toFixed(2));
      else if (news === 'asking') hint.textContent = 'Your browser asks for the microphone. Choose “Allow while visiting the site”.';
      else {
        hint.textContent = '';
        show(news);
      }
    });
    const recording = await taking.over;
    if (recording.problem) {
      hint.textContent = (PROBLEMS[recording.problem] ?? '').replace('Read aloud', name); // there is nothing to say if the learner left
      return show('ready');
    }
    tries += 1;
    own = recording.own;
    mine.hidden = false;
    show('judging');
    result = lesson.hears ? await judge(recording) : byEar();
    show('ready');
    return result && lesson.finish();
  }

  return {
    title: question(scene ? explain(scene) : trained ? 'Listen, then say it.' : 'Read this aloud.'),
    body: [other, text.element, h('p', { class: 'meaning' }, en), sound.element, how && h('p', { class: 'aside' }, explain(how)),
      trained && h('div', { class: 'reminder' }, drawing(trained.mouth, `The mouth for ${unit.letters[trained.sound].write}`).element, h('p', {}, explain(trained.remind))), meaning].filter(Boolean),
    foot: h('div', {}, hint, h('div', { class: 'actions' }, skip, button)),
    byItself: true,
    start() {
      if (lesson.hears) wake().catch(() => {}); // a failure is explained when it matters
      if (lesson.quiet) return;
      if (says) say(unit, says);
      if (trained) sound.play();
    },
    check: () => result,
    again() {
      button.focus({ preventScroll: true });
      read();
    },
  };
}
