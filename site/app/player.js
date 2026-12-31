// Plays the steps of a lesson or of the memory review: shows one at a time, checks each answer, and brings back what was wrong.
import { announce, h, toTop } from './dom.js';
import { changesWithSound, open } from './exercises/index.js';
import { entry, phrases as pieces, plain, typeset } from './french.js';
import { icon } from './icons.js';
import { boxesOf, recordingOf } from './letters.js';
import { REMARKS } from './remarks.js';
import { advance, current, isReturning, passed } from './session.js';
import { listenSmall, recording, singleSound, stop, warm } from './sound.js';
import { hearVowels, progress, record, save } from './store.js';
import { explain, french, toTraining } from './write.js';

/** "Say *Salu[t]*." -> "Say Salut." */
const spokenText = (text) => pieces(text).map((piece) => piece.text ?? plain(piece.french)).join('');

/** The recordings a step will need: phrases and lines, and the single sounds of a word that is written. A phonics card starts with the slow one. */
function recordingsOf(unit, step) {
  if (['grasp', 'follow'].includes(step.do)) return [];
  if (['mouth', 'trap'].includes(step.do)) {
    const { sound, example, trap } = unit.vowels.find(({ id }) => id === step.vowel);
    return step.do === 'trap' ? [recording(unit, trap.right), recording(unit, trap.wrong)] : [singleSound(recordingOf(unit.letters, sound)), recording(unit, example)];
  }
  if (step.do === 'reply') return unit.conversation.talks[step.talk].turns.flatMap(({ say = [] }) => say.map((id) => recording(unit, id)));
  const spoken = [step.phrase, step.line, step.answer, ...(step.examples ?? []), ...Object.keys(step.forms ?? {}), ...(step.lines ?? []).map((line) => line.says)].filter(Boolean);
  const boxes = ['sounds', 'boxes', 'write', 'recall'].includes(step.do) ? boxesOf(unit, step.phrase)?.flat() ?? [] : [];
  const keys = [...boxes.map((box) => box.key), ...(step.do === 'boxes' ? step.extra : []), step.do === 'says' && step.key].filter(Boolean);
  return [...spoken.map((id) => recording(unit, id, step.do === 'sounds')), ...keys.map((key) => singleSound(recordingOf(unit.letters, key)))];
}

/**
 * session            where to begin. See session.js
 * name, back         what it is, 'lesson', 'training' or 'review', and the address to which its closing button leads
 * unitOf(step)       the unit that a step is about, with its content
 * keep(session)      runs after every step: saves how far the learner is
 * finish(session)    runs after the last step, and makes the last screen
 * above              what stays above the steps (optional): a video or a film. Then that is the sound, so the app itself only speaks when asked to
 * film               the film of a conversation, for the steps that play it. See film.js
 * hears              can the app hear the learner? See listener.js
 * Returns { page, shown(), play(session) }. play starts again, with other steps.
 */
export function player({ session, name, back, unitOf, keep, finish, above = [], film, hears = false }) {
  let unit; // what the step on the screen is about
  let exercise; // the step on the screen
  let state; // 'card', 'answering' or 'checked'
  let goesOn = false; // a conversation has more replies to come
  let settle = () => {}; // remembers a result that the learner may still improve by trying again
  let answered = 0; // varies the teacher's remarks

  const done = h('span', {});
  const bar = h('div', { class: 'progress', role: 'progressbar', 'aria-label': `Progress in this ${name}`, 'aria-valuemin': 0 }, done);
  const sound = h('button', { type: 'button', role: 'switch', class: 'plain-button', onclick: () => setQuiet(!progress().quiet) });
  const stage = h('div', { class: 'stage' });
  const feedback = h('div', { class: 'feedback' });
  const giveUp = h('button', { type: 'button', class: 'button quiet', onclick: () => answer(exercise.check(true)) }, 'I don’t know');
  const again = h('button', { type: 'button', class: 'button', onclick: repeat }, 'Say it again');
  const go = h('button', { type: 'submit', class: 'button' });
  const actions = h('div', { class: 'actions', onmousedown: (event) => event.preventDefault() }, giveUp, again, go); // a phone's keyboard stays open while a word is corrected
  const foot = h('div', {}, actions);
  const form = h('form', { class: 'lesson-form', novalidate: true, onsubmit: submit, onkeydown: (event) => {
    if (event.key === 'Enter' && event.repeat) event.preventDefault(); // holding the key down must not skip the correction
  } }, stage, h('div', { class: 'lesson-foot' }, feedback, foot));
  const top = h('header', { class: 'lesson-top' }, h('a', { class: 'plain-button', href: back, 'aria-label': `Close this ${name}` }, icon('close')), bar, !above.length && sound);
  const all = [top, ...above, form];
  const page = h('div', { class: 'lesson' });

  /** Begin, or begin again, with these steps. */
  function play(next) {
    session = next;
    bar.setAttribute('aria-valuemax', session.steps.length);
    bar.style.setProperty('--steps', session.steps.length);
    page.replaceChildren(...all);
    show();
  }

  function drawTop() {
    const count = passed(session);
    bar.setAttribute('aria-valuenow', count);
    done.style.width = `${(100 * count) / session.steps.length}%`;
    const { quiet } = progress();
    sound.replaceChildren(icon(quiet ? 'muted' : 'sound'), h('span', {}, 'Sound ', h('span', { 'aria-hidden': 'true' }, quiet ? 'off' : 'on')));
    sound.setAttribute('aria-checked', String(!quiet));
  }

  function setQuiet(quiet) {
    stop();
    save({ quiet });
    drawTop();
    if (state === 'answering' && changesWithSound(current(session))) show(); // other steps go on where they were
  }

  /** Put the current step on the screen, or the last screen if there is none left. */
  function show() {
    const step = current(session);
    stop(); // what the last step was saying
    drawTop();
    if (!step) {
      page.replaceChildren(finish(session));
      if (page.isConnected) toTop(page);
      return;
    }
    unit = unitOf(step);
    exercise = open(step, {
      unit,
      hears,
      film,
      returning: isReturning(session),
      get quiet() { return above.length > 0 || progress().quiet; },
      ready: (yes) => { if (state === 'answering') go.disabled = !yes; },
      finish: () => answer(exercise.check()),
      skip: () => { goTo(advance(session, true, true)); show(); },
      mute: () => setQuiet(true),
    });
    const label = isReturning(session) ? 'Once more' : exercise.label;
    stage.replaceChildren(...[label && h('p', { class: 'step-label' }, label), exercise.title, ...exercise.body].filter(Boolean));
    ask(exercise.check ? 'answering' : 'card');
    if (page.isConnected) {
      toTop(stage);
      exercise.start?.();
    }
    warm(session.queue.slice(0, 3).flatMap((index) => recordingsOf(unitOf(session.steps[index]), session.steps[index])));
  }

  function goTo(next) {
    session = next;
    keep(session);
  }

  /** Wait for an answer, or, for a card, for the learner to go on. */
  function ask(next) {
    state = next;
    feedback.replaceChildren();
    delete form.dataset.verdict;
    foot.replaceChildren(exercise.foot ?? actions);
    again.hidden = true;
    go.classList.remove('quiet');
    go.hidden = Boolean(exercise.byItself);
    go.disabled = state === 'answering';
    go.textContent = state === 'card' ? 'Continue' : 'Check';
    giveUp.hidden = state === 'card' || !exercise.skip;
  }

  function submit(event) {
    event.preventDefault();
    if (state === 'answering') return exercise.byItself ? undefined : answer(exercise.check());
    if (state === 'card') goTo(advance(session, true));
    else {
      settle();
      if (goesOn) {
        ask('answering');
        return exercise.next();
      }
    }
    return show();
  }

  /** Try the same step once more. The advice stays in view, because now it is needed. */
  function repeat() {
    const advice = feedback.querySelector('.notes');
    settle = () => {};
    ask('answering');
    if (advice) feedback.append(advice);
    exercise.again();
  }

  /** Show how the answer was, remember it, and prepare what comes next. */
  function answer({ verdict, tally, notes, results, answer: id, helped, retry, again: mayRepeat = false, faults = [], more = false, done: allRight = verdict === 'right', vowels = [], train = [] }) {
    if (vowels.length) hearVowels(vowels);
    if (faults.length) goTo({ ...session, faults: [...(session.faults ?? []), ...faults] }); // for the last screen
    const [remark, meaning] = REMARKS[verdict]?.[answered % REMARKS[verdict].length] ?? [];
    const [index] = session.queue;
    const next = retry || more ? session : advance(session, allRight, helped);
    const comesBack = next !== session && next.queue.includes(index);
    settle = () => {
      settle = () => {};
      record(unit.id, exercise.as, results);
      goTo(next);
    };
    if (!retry) {
      answered += 1;
      goesOn = more;
      if (!mayRepeat) settle();
    }
    if (verdict) form.dataset.verdict = verdict;
    feedback.replaceChildren(...[
      remark && h('p', { class: 'remark' }, h('b', { lang: 'fr' }, typeset(remark)), ' ', h('span', {}, [meaning, retry ? 'Correct it and check again.' : tally].filter(Boolean).join(' '))),
      id && h('div', { class: 'right-answer' }, listenSmall(unit, id), h('p', {}, french(entry(unit, id).fr, 'b'), ' ', h('span', { class: 'meaning' }, entry(unit, id).en))),
      notes.length > 0 && h('ul', { class: 'notes' }, notes.map((note) => h('li', {}, explain(note)))),
      train.length > 0 && h('p', { class: 'train' }, train.map((vowel) => toTraining(unit, vowel))),
      comesBack && h('p', { class: 'comes-back' }, verdict === 'right' ? 'This conversation comes back before the end, because of an earlier reply.' : 'This one comes back before the end.'),
    ].filter(Boolean));
    announce([{ right: 'Right.', nearly: 'Almost.', wrong: 'Not right.' }[verdict], tally, id && verdict !== 'right' ? `The answer is ${plain(entry(unit, id).fr)}` : '', ...notes.map(spokenText)].filter(Boolean).join(' '));
    drawTop();
    if (retry) return exercise.retry();
    state = 'checked';
    foot.replaceChildren(actions);
    giveUp.hidden = true;
    const better = Boolean(mayRepeat && verdict && verdict !== 'right'); // then trying again is the first choice
    again.hidden = !mayRepeat;
    again.classList.toggle('quiet', !better);
    go.classList.toggle('quiet', better);
    go.hidden = false;
    go.disabled = false;
    go.textContent = 'Continue';
    return (better ? again : go).focus({ preventScroll: true });
  }

  play(session);
  return { page, play, shown: () => exercise?.start?.() };
}
