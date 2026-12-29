// Makes mixed exercises from the phrases and the grammar of a unit, the weakest first.
import { boxesOf, isTaught, phrasesWith } from './letters.js';

const PHRASES = 8; // questions about phrases in a unit check
const GRAMMAR = 4; // and about grammar
const SOUNDS = 10; // questions in the phonics quiz
const RECENT = 5; // answers that count when judging how well a phrase is known

export function shuffle(list, random = Math.random) {
  const result = [...list];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * 0 (never right lately) to 1 (always right lately). A phrase that was never tested counts as weak.
 * Reading aloud does not count: whoever says a phrase well may not know what it means or how to write it.
 */
export function strength(log, phrase) {
  const recent = log.filter((entry) => entry[1] === phrase && entry[2] !== 'aloud').slice(-RECENT);
  return recent.length ? recent.reduce((sum, entry) => sum + entry[3], 0) / recent.length : 0.4;
}

const makers = {
  choose: (unit, id, random) => {
    const wrong = shuffle(unit.phrases[id].mix, random).slice(0, 2);
    const why = Object.fromEntries(wrong.map((other) => [other, `*${unit.phrases[other].fr}* means “${unit.phrases[other].en}”`]));
    return { do: 'choose', ask: unit.phrases[id].when, options: shuffle([id, ...wrong], random), answer: id, why };
  },
  mean: (unit, id, random) => {
    const { like, near } = unit.phrases[id];
    const clear = Object.keys(unit.phrases).filter((other) => other !== id && !like.includes(other));
    // wrong meanings are the most useful when they belong to phrases that sound alike
    const wrong = [...clear.filter((other) => near.includes(other)), ...shuffle(clear.filter((other) => !near.includes(other)), random)].slice(0, 2);
    return { do: 'mean', phrase: id, options: shuffle([id, ...wrong], random) };
  },
  hear: (unit, id, random) => {
    const { near } = unit.phrases[id];
    const options = [id];
    const add = (some) => { // at most one of them, and none that sounds like another option: *parle* and *parles* cannot be told apart
      const other = some.find((one) => !options.some((option) => unit.phrases[option].ipa === unit.phrases[one].ipa));
      if (other) options.push(other);
    };
    add(near);
    add(shuffle(Object.keys(unit.phrases).filter((other) => !near.includes(other)), random));
    return { do: 'hear', phrase: id, options: shuffle(options, random) };
  },
  write: (unit, id) => (isTaught(unit, id) ? { do: 'write', phrase: id } : null),
  boxes: (unit, id, random) => {
    if (!isTaught(unit, id)) return null;
    const inside = boxesOf(unit, id).flat();
    const others = new Set(inside.flatMap(({ key }) => unit.letters[key]?.mix ?? []));
    const extra = shuffle([...others], random).filter((key) => !inside.some((box) => box.letters === unit.letters[key].write)).slice(0, 2);
    return { do: 'boxes', phrase: id, extra };
  },
  // it asks about last letters, so a word with a silent letter elsewhere, such as the h of *[h]uit*, does not fit
  silent: (unit, id) => (/\]/.test(unit.phrases[id].fr) && !/\]\p{L}/u.test(unit.phrases[id].fr) ? { do: 'silent', phrase: id } : null),
};

/** The reading task that replaces a listening task while the learner cannot listen. A question about a sentence keeps its options: they differ in meaning. */
export const meaningOf = (unit, { phrase, line, options }, random = Math.random) => (line ? { do: 'mean', line, options } : makers.mean(unit, phrase, random));

/** The grammar exercises of the unit's lessons, the weakest first, and each sentence once. */
function grammarOf(unit, log, random) {
  const about = (step) => (step.do === 'sort' ? Object.keys(step.items) : [step.line]);
  const weakness = (step) => about(step).reduce((sum, id) => sum + strength(log, `${unit.id}/${id}`), 0) / about(step).length;
  const steps = shuffle(unit.lessons.flatMap((lesson) => lesson.steps).filter((step) => ['gap', 'form', 'build', 'sort'].includes(step.do)), random);
  const found = new Map(); // by what they are about
  for (const step of steps) found.set(about(step).join(), step);
  return [...found.values()].sort((a, b) => weakness(a) - weakness(b)).slice(0, GRAMMAR);
}

/** A mixed check of a unit: its weakest phrases, each at most once, with the kinds of exercise spread evenly, and after every second one a question about its grammar. */
export function unitCheck(unit, log, random = Math.random) {
  const phrases = shuffle(Object.keys(unit.phrases), random)
    .sort((a, b) => strength(log, `${unit.id}/${a}`) - strength(log, `${unit.id}/${b}`)).slice(0, PHRASES);
  const grammar = shuffle(grammarOf(unit, log, random), random);
  const used = Object.fromEntries(Object.keys(makers).map((kind) => [kind, 0]));
  let last = '';
  return shuffle(phrases, random).flatMap((id, index) => {
    const kinds = shuffle(Object.keys(makers), random).sort((a, b) => used[a] - used[b] + (a === last ? 9 : 0) - (b === last ? 9 : 0));
    for (const kind of kinds) {
      const step = makers[kind](unit, id, random);
      if (!step) continue;
      used[kind] += 1;
      last = kind;
      return [step, index % 2 ? grammar[(index - 1) / 2] : null].filter(Boolean);
    }
    throw new Error(`No exercise can be made for ${id}`);
  });
}

/**
 * The phonics quiz: which letters are missing, and how do letters sound? It asks what the finished lessons have taught, weakest first.
 * Before the first lesson is finished, it asks what that one teaches. Letters of earlier units come back in the words of this one.
 */
export function phonicsQuiz(unit, { log, lessons }, random = Math.random) {
  const { letters: table } = unit;
  const done = unit.lessons.filter((_, index) => lessons[`${unit.id}/${index + 1}`]);
  const steps = (done.length ? done : unit.lessons.slice(0, 1)).flatMap((lesson) => lesson.steps);
  const met = new Set(steps.filter((step) => ['meet', 'sounds'].includes(step.do)).map((step) => step.phrase));
  const makes = {
    missing: (key) => shuffle(table[key].mix, random).filter((other) => table[other].write !== table[key].write).slice(0, 2),
    says: (key) => [table[key].english && 'english', ...shuffle(table[key].mix, random).filter((other) => table[other].ipa !== table[key].ipa)].filter(Boolean).slice(0, 2),
  };
  const kinds = shuffle(Object.keys(makes), random);
  const fresh = steps.filter((step) => step.do === 'sounds').flatMap((step) => step.new);
  const inWords = new Set([...met].flatMap((id) => boxesOf(unit, id)?.flat() ?? []).map((box) => box.key));
  const older = Object.keys(table).filter((key) => table[key].unit < unit.number && inWords.has(key));
  const weakness = (key) => strength(log, `letters/${key}`) - (fresh.includes(key) ? 0.01 : 0); // what is new comes first, if both are known equally well
  const weakest = shuffle([...fresh, ...older], random).sort((a, b) => weakness(a) - weakness(b));
  const first = weakest.slice(0, SOUNDS).map((key, index) => [key, kinds[index % 2]]);
  const second = first.slice(0, SOUNDS - first.length).map(([key, kind]) => [key, kinds.find((other) => other !== kind)]); // few letters: ask the weakest both ways
  return [...shuffle(first, random), ...shuffle(second, random)].map(([key, kind]) => {
    const [phrase] = shuffle(phrasesWith(unit, key).filter((id) => met.has(id)), random);
    return { do: kind, phrase, key, options: shuffle([key, ...makes[kind](key)], random) };
  });
}
