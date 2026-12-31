// The page "Vowels", with a training for each vowel. What a training consists of is in training.js, its content in units/vowels.json.
import { nextPart, parts } from './course.js';
import { h } from './dom.js';
import { lastScreen } from './finish.js';
import { icon } from './icons.js';
import { trainings, unitInUse } from './library.js';
import { isHere } from './listener.js';
import { drawing } from './drawing.js';
import { offer } from './offer.js';
import { player } from './player.js';
import { begin, score } from './session.js';
import { progress, save, turnTo, unfinished } from './store.js';
import { lately, stillFits, trainingOf, weakest } from './training.js';
import { explain, french, unitName } from './write.js';

/** "right 3 of 4", "right 7 of the last 10", or null if the app has not heard this vowel yet. */
function howItGoes({ id }) {
  const went = lately(progress().vowels, id);
  return went && `right ${went.right} of ${went.all ? '' : 'the last '}${went.of}`;
}

export async function vowels(id) {
  const [content, { unit }] = await Promise.all([trainings(), unitInUse()]);
  const vowel = content.vowels.find((one) => one.id === id);
  if (!vowel) return overview(content);
  const open = (hears) => training(content, vowel, unit, hears);
  return await isHere() ? open(true) : offer({
    title: 'Vowel training', back: '#/vowels', start: 'Start',
    about: 'First you see how your mouth makes the vowel, and hear it. Then you say it, and the app tells you whether it was right.',
  }, open);
}

function overview({ vowels: list, letters, phrases, sources }) {
  const { lessons, session, aside } = progress();
  const now = weakest(list, progress());
  const name = ({ sound }) => letters[sound].write;
  const begun = (one) => [session?.id, ...Object.keys(aside)].includes(`vowels/${one.id}`);
  const went = howItGoes(now);
  return {
    title: 'Vowels',
    page: h('article', { class: 'sheet' },
      h('a', { href: '#/' }, 'Back to your units'),
      h('h1', {}, 'Vowels'),
      h('p', {}, 'French vowels are full and steady. None of them turns into “uh”, as in English, and none of them slides. A training takes about three minutes. It shows you how to make one vowel, and listens to you.'),
      went && h('p', {}, explain(`The one to practise now is *${name(now)}*: ${went}.`)),
      h('p', {}, h('a', { class: 'button', href: `#/vowels/${now.id}` }, h('span', {}, begun(now) ? 'Continue with ' : went ? 'Practise ' : 'Start with ', french(name(now), 'b')))),
      h('h2', {}, 'All vowels'),
      h('ul', { class: 'vowels' }, list.map((one) => h('li', {}, h('a', { href: `#/vowels/${one.id}` },
        drawing(one.mouth, '', { lips: true }).element,
        french(name(one), 'b'),
        h('span', {}, 'as in ', french(phrases[one.example].fr.replace(/ ?[.!?]$/, '').toLowerCase()),
          h('small', {}, [begun(one) && 'begun', howItGoes(one)].filter(Boolean).join(', ').replace(/^./, (first) => first.toUpperCase()))),
        lessons[`vowels/${one.id}`] && h('span', { class: 'done' }, icon('tick'), h('span', { class: 'unseen' }, 'Done')))))),
      h('h2', {}, 'Good to know'),
      h('ul', { class: 'points' },
        h('li', {}, 'The numbers count what the app heard here and in “Read aloud”.'),
        h('li', {}, explain('The app hears a clear mistake better than a small one. It cannot tell *é* from *è*, nor *i* from the “i” of “sit”. There, trust your mirror.')),
        h('li', {}, 'The drawings are simplified: they show what has to move. No French teacher has checked the trainings yet.')),
      h('h2', {}, 'Where the facts come from'),
      h('ul', { class: 'points' }, sources.map((source) => h('li', {}, `${source.for}: `, h('a', { href: source.url }, source.name))))),
  };
}

/** unit: the one that the learner is in, for what comes next. hears: can the app hear the learner? See listener.js. */
function training(content, vowel, unit, hears) {
  const id = `vowels/${vowel.id}`;
  const { write } = content.letters[vowel.sound];
  const kept = unfinished(id);
  const before = progress().session; // whoever comes here from reading aloud goes back there afterwards
  const from = before?.id.endsWith('/aloud') ? before.id : kept?.from;
  const session = { ...(kept && stillFits(kept, vowel) ? kept : begin(id, trainingOf(vowel))), from };
  turnTo(session);
  const { page, play, shown } = player({
    session, hears, finish, name: 'training', back: from ? `#/unit/${from.split('/')[0]}` : '#/vowels',
    unitOf: () => content,
    keep: (now) => save({ session: now }),
  });

  function finish(done) {
    save({ session: null, lessons: { ...progress().lessons, [id]: Date.now() } });
    const { first, exercises } = score(done);
    const questions = done.steps.filter((step) => step.do === 'hear').length;
    const went = howItGoes(vowel);
    const next = nextPart(parts(unit, progress()));
    const goOn = next.done && !next.open && unit.next ? h('a', { class: 'button', href: `#/unit/${unit.next.id}` }, unitName(unit.next))
      : h('a', { class: 'button', href: next.address }, h('span', {}, `${next.name}: `, explain(next.title)));
    return lastScreen({
      name: 'Vowel training',
      score: hears ? `${first} of ${exercises} exercises right first time.` : `${first} of ${questions} listening questions right first time. Without the listener, nothing that you said was marked.`,
      sections: [
        went && h('p', {}, explain(`Your *${write}*: ${went}.`)),
        h('div', { class: 'reminder' }, drawing(vowel.mouth, `The mouth for ${write}`).element, h('p', {}, explain(vowel.remind))),
      ],
      next: [
        from ? h('a', { class: 'button', href: `#/unit/${from}` }, 'Go on reading aloud') : goOn,
        h('button', { type: 'button', class: 'button quiet', onclick: restart }, 'Practise again'),
        h('a', { href: '#/vowels' }, 'All vowels'),
      ],
    });
  }

  function restart() {
    const again = { ...begin(id, trainingOf(vowel)), from };
    save({ session: again });
    play(again);
  }

  return { title: `Vowel training: ${write}`, page, shown };
}
