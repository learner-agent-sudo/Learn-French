// The units of the course: what the app knows about each one, and which one the learner is in.
import { lastUsed, nextPart, parts } from './course.js';
import { read } from './files.js';
import { progress } from './store.js';

/** The list of all units. ready: false means that a unit is not written yet. */
export const allUnits = () => read('units/index.json');

/** All that the app knows about a unit. */
export async function contentOf(id) {
  const [written, units, letters, vowels, times] = await Promise.all([
    read(`units/${id}.json`),
    allUnits(),
    read('units/letters.json'), // the phonics table, the same for all units
    read('units/vowels.json'),
    read(`audio/${id}.json`).catch(() => ({})), // when each sound begins in the slow recordings. Without it, only the lights are missing.
  ]);
  return { ...written, letters, vowels: vowels.vowels, times, next: units.find(({ number, ready }) => ready && number === written.number + 1) };
}

/** The vowel trainings: like a unit, with words and recordings of their own. */
export async function trainings() {
  const [written, letters] = await Promise.all([read('units/vowels.json'), read('units/letters.json')]);
  return { ...written, letters, times: {} };
}

/** Every unit that can be opened, with its content. */
export async function readyUnits() {
  const units = await allUnits();
  return Promise.all(units.filter(({ ready }) => ready).map(({ id }) => contentOf(id)));
}

/** The units in which a lesson is finished, with their content. */
export async function begunUnits() {
  const begun = new Set(Object.keys(progress().lessons).map((id) => id.split('/')).filter(([, part]) => Number(part)).map(([id]) => id));
  const units = await allUnits();
  return Promise.all(units.filter(({ id, ready }) => ready && begun.has(id)).map(({ id }) => contentOf(id)));
}

/** The unit to go on with, its parts and the next one of them. It is the unit that was used last or, if nothing is left to do there, the one after it. */
export async function unitInUse() {
  const state = progress();
  const ready = (await allUnits()).filter((unit) => unit.ready);
  const last = Math.max(0, ready.findIndex(({ id }) => id === lastUsed(state)));
  let stay; // where to practise when everything is done
  for (const { id } of [...ready.slice(last), ...ready.slice(0, last)]) {
    const unit = await contentOf(id);
    const list = parts(unit, state);
    const next = nextPart(list);
    if (!next.done || next.open) return { unit, list, next };
    stay ??= { unit, list, next };
  }
  return stay;
}
