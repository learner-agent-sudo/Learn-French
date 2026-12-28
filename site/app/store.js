// The learner's progress. It is kept in this browser only.
const KEY = 'learn-french';
const LONGEST_LOG = 3000;

const empty = () => ({
  version: 1,
  lessons: {}, // "01-bonjour/1": when it was last finished
  log: [], // every answer: [when, "01-bonjour/salut" or "letters/ou", exercise, right (1), helped (0.5) or wrong (0)]
  session: null, // the lesson in progress, so that it can be continued later
  aside: {}, // other lessons that were begun and not finished, by their id
  quiet: false, // true while the learner cannot listen
});

let state = load();
let works = true;

function load() {
  let saved;
  try {
    saved = localStorage.getItem(KEY);
    if (!saved) return empty();
    const found = JSON.parse(saved);
    if (found?.version === 1) return { ...empty(), ...found };
  } catch { /* unreadable: handled below */ }
  // Never throw away progress that this version cannot read; a later version may.
  try { if (saved) localStorage.setItem(`${KEY}-unreadable`, saved); } catch { /* storage is blocked */ }
  return empty();
}

export const progress = () => state;

export function save(changes) {
  state = { ...state, ...changes };
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    works = true;
  } catch { works = false; }
}

/** Remember how each phrase of an exercise went, and each "letters/ou": letters are the same for all units. */
export function record(unit, exercise, results, now = Date.now()) {
  const entries = Object.entries(results).map(([name, score]) => [now, name.includes('/') ? name : `${unit}/${name}`, exercise, score]);
  save({ log: [...state.log, ...entries].slice(-LONGEST_LOG) });
}

/** The session of a part that was begun and not finished. */
export const unfinished = (id) => (state.session?.id === id ? state.session : state.aside[id]);

/** Go on with this session from now on. Another one that was begun is set aside, so that the learner does not lose their place in it. */
export function turnTo(session) {
  const { session: last } = state;
  const aside = { ...state.aside, ...(last?.tries.some(Boolean) && { [last.id]: last }) };
  delete aside[session.id];
  save({ session, aside });
}

/** False when the browser refuses to keep anything, as some private windows do. */
export function canSave() {
  save({});
  return works;
}

export function forgetEverything() {
  state = empty();
  try { localStorage.removeItem(KEY); localStorage.removeItem(`${KEY}-unreadable`); } catch { /* storage is blocked */ }
}

globalThis.addEventListener?.('storage', (event) => { if (event.key === KEY) state = load(); }); // the app is open in another tab
