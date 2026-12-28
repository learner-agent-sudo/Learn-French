// Plays a lesson: shows one step at a time, checks each answer, and brings back what was wrong.
import { canResume, nextPart, parts, stepsOf } from './course.js';
import { announce, h } from './dom.js';
import { changesWithSound, open } from './exercises/index.js';
import { entry, phrases as pieces, plain, typeset } from './french.js';
import { icon } from './icons.js';
import { REMARKS, REWARD } from './remarks.js';
import { advance, begin, current, isReturning, passed, score } from './session.js';
import { listenSmall, stop, warm } from './sound.js';
import { canSave, progress, record, save } from './store.js';
import { video } from './video.js';
import { explain, french } from './write.js';

/** "Say *Salu[t]*." -> "Say Salut." */
const spokenText = (text) => pieces(text).map((piece) => piece.text ?? plain(piece.french)).join('');

/** The recordings a step will need. */
const recordingsOf = (step) => (step.do === 'grasp' ? [] : [step.phrase, step.line, step.answer, ...(step.examples ?? []), ...(step.lines ?? []).map((line) => line.says)].filter(Boolean));

export function lesson(unit, part) {
  const about = parts(unit, progress()).find((item) => item.part === part);
  const listening = part === 'watch'; // the video is the sound here, so the app itself only speaks when asked to
  let session = canResume(progress().session, unit, part) ? progress().session : begin(about.id, stepsOf(unit, part, progress().log));
  let exercise; // the step on the screen
  let state; // 'card', 'answering' or 'checked'
  let goesOn = false; // a conversation has more replies to come
  let answered = 0; // varies the teacher's remarks

  const done = h('span', {});
  const bar = h('div', { class: 'progress', role: 'progressbar', 'aria-label': 'Progress in this lesson', 'aria-valuemin': 0, 'aria-valuemax': session.steps.length }, done);
  bar.style.setProperty('--steps', session.steps.length);
  const sound = h('button', { type: 'button', role: 'switch', class: 'plain-button', onclick: () => setQuiet(!progress().quiet) });
  const stage = h('div', { class: 'stage' });
  const feedback = h('div', { class: 'feedback' });
  const giveUp = h('button', { type: 'button', class: 'button quiet', onclick: () => answer(exercise.check(true)) }, 'I don’t know');
  const go = h('button', { type: 'submit', class: 'button' });
  const form = h('form', { class: 'lesson-form', novalidate: true, onsubmit: submit, onkeydown: (event) => {
    if (event.key === 'Enter' && event.repeat) event.preventDefault(); // holding the key down must not skip the correction
  } }, stage, h('div', { class: 'lesson-foot' }, feedback, h('div', { class: 'actions' }, giveUp, go)));
  const top = h('header', { class: 'lesson-top' }, h('a', { class: 'plain-button', href: `#/unit/${unit.id}`, 'aria-label': 'Close this lesson' }, icon('close')), bar, !listening && sound);
  const all = [top, listening && video(unit.watch.video), form].filter(Boolean);
  const page = h('div', { class: 'lesson' }, all);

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

  /** Put the current step on the screen. */
  function show() {
    const step = current(session);
    drawTop();
    if (!step) return finish();
    exercise = open(step, {
      unit,
      get quiet() { return listening || progress().quiet; },
      ready: (yes) => { if (state === 'answering') go.disabled = !yes; },
      finish: () => answer(exercise.check()),
      mute: () => setQuiet(true),
    });
    const label = isReturning(session) ? 'Once more' : exercise.label;
    stage.replaceChildren(...[label && h('p', { class: 'step-label' }, label), exercise.title, ...exercise.body].filter(Boolean));
    ask(exercise.check ? 'answering' : 'card');
    if (page.isConnected) begun(true);
    return warm(unit, session.queue.slice(0, 3).flatMap((index) => recordingsOf(session.steps[index])));
  }

  /** The step is on the screen: move the keyboard to it and start its sound. */
  function begun(focus) {
    scrollTo(0, 0);
    if (focus) {
      const heading = stage.querySelector('h1');
      heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
    }
    exercise.start?.();
  }

  /** Wait for an answer, or, for a card, for the learner to go on. */
  function ask(next) {
    state = next;
    feedback.replaceChildren();
    delete form.dataset.verdict;
    go.hidden = Boolean(exercise.byItself);
    go.disabled = state === 'answering';
    go.textContent = state === 'card' ? 'Continue' : 'Check';
    giveUp.hidden = state === 'card' || !exercise.skip;
  }

  function submit(event) {
    event.preventDefault();
    if (state === 'answering') return answer(exercise.check());
    if (state === 'card') {
      session = advance(session, true);
      save({ session });
    } else if (goesOn) {
      ask('answering');
      return exercise.next();
    }
    return show();
  }

  /** Show how the answer was, remember it, and prepare what comes next. */
  function answer({ verdict, notes, results, answer: id, helped, retry, more = false, done: allRight = verdict === 'right' }) {
    const [remark, meaning] = REMARKS[verdict][answered % REMARKS[verdict].length];
    const [index] = session.queue;
    if (!retry) {
      answered += 1;
      goesOn = more;
      record(unit.id, exercise.as, results);
      if (!more) {
        session = advance(session, allRight, helped);
        save({ session });
      }
    }
    const comesBack = !retry && !more && session.queue.includes(index);
    form.dataset.verdict = verdict;
    feedback.replaceChildren(...[
      h('p', { class: 'remark' }, h('b', { lang: 'fr' }, typeset(remark)), ' ', h('span', {}, meaning)),
      id && h('div', { class: 'right-answer' }, listenSmall(unit, id), h('p', {}, french(entry(unit, id).fr, 'b'), ' ', h('span', { class: 'meaning' }, entry(unit, id).en))),
      notes.length > 0 && h('ul', { class: 'notes' }, notes.map((note) => h('li', {}, explain(note)))),
      comesBack && h('p', { class: 'comes-back' }, verdict === 'right' ? 'This conversation comes back before the end, because of an earlier reply.' : 'This one comes back before the end.'),
    ].filter(Boolean));
    announce([verdict === 'right' ? 'Right.' : verdict === 'nearly' ? 'Almost.' : 'Not right.', id && verdict !== 'right' ? `The answer is ${plain(entry(unit, id).fr)}` : '', ...notes.map(spokenText)].filter(Boolean).join(' '));
    drawTop();
    if (retry) return exercise.retry();
    state = 'checked';
    go.hidden = false;
    go.disabled = false;
    go.textContent = 'Continue';
    giveUp.hidden = true;
    return go.focus({ preventScroll: true });
  }

  /** The last screen: a "bon point", the score, and what deserves another look. */
  function finish() {
    stop();
    const { first, exercises } = score(session);
    const missed = new Set(progress().log.filter(([when, phrase, , result]) => when >= session.began && result < 1 && phrase.startsWith(`${unit.id}/`))
      .map(([, phrase]) => phrase.split('/')[1]).filter((phrase) => unit.phrases[phrase]));
    save({ session: null, lessons: { ...progress().lessons, [session.id]: Date.now() } });
    const next = nextPart(parts(unit, progress()));
    page.replaceChildren(h('div', { class: 'finish' },
      h('div', { class: 'bon-point', 'aria-hidden': 'true' }, h('b', {}, REWARD.one), h('span', {}, about.name)),
      h('h1', {}, `${about.name} is done`),
      h('p', {}, `${first} of ${exercises} exercises right first time.`),
      missed.size > 0 && h('section', { 'aria-labelledby': 'missed' },
        h('h2', { id: 'missed' }, 'Worth another look'),
        h('ul', { class: 'phrases' }, [...missed].map((phrase) => h('li', {}, listenSmall(unit, phrase), french(unit.phrases[phrase].fr), h('span', { class: 'meaning' }, unit.phrases[phrase].en))))),
      !canSave() && h('p', { class: 'warning' }, 'Your browser is not keeping your progress. This is normal in a private window.'),
      h('div', { class: 'finish-next' },
        next.part === part ? h('button', { type: 'button', class: 'button', onclick: restart }, 'Practise again') : h('a', { class: 'button', href: next.address }, `${next.name}: ${next.part === 'check' ? '12 mixed questions' : next.title}`),
        h('a', { href: `#/unit/${unit.id}` }, 'Back to the unit')),
      h('p', { class: 'aside' }, 'French schools have long rewarded good work with small cards called ', h('b', { lang: 'fr' }, REWARD.many), '.')));
    if (page.isConnected) {
      scrollTo(0, 0);
      const heading = page.querySelector('h1');
      heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
    }
  }

  function restart() {
    session = begin(about.id, stepsOf(unit, part, progress().log));
    save({ session });
    page.replaceChildren(...all);
    show();
  }

  save({ session });
  show();
  return { title: `${about.name}: ${about.title}`, page, shown: () => { if (exercise) begun(false); } };
}
