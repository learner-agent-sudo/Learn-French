// The backup file: what the learner has done, as plain text, and how to put it together with the progress in a browser.
import { remember } from './memory.js';

const APP = 'learn-french';
const ABOUT = `This is a backup of your progress in the app Learn French.
To bring it back, open the app, tap “Your progress”, and choose this file there.`;

/** The text of a backup file. It holds no name. Lessons in progress are not in it, but the answers given there are. */
export const backupOf = ({ version, lessons, log, memory }) => `${ABOUT}\n\n${JSON.stringify({ app: APP, version, lessons, log, memory })}\n`;

/** "learn-french-2026-12-29.txt", with the date of the learner's own calendar. */
export function nameOf(now = Date.now()) {
  const date = new Date(now);
  return `${APP}-${[date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, '0')).join('-')}.txt`;
}

const isName = (name) => /^[\w-]+\/[\w-]+$/.test(name); // "01-bonjour/1", "01-bonjour/salut", "letters/ou"
const isTable = (table, fits) => table !== null && typeof table === 'object' && !Array.isArray(table) && Object.entries(table).every(([name, value]) => isName(name) && fits(value));
const isMemory = (one) => Array.isArray(one) && one.length === 3 && one.every(Number.isFinite) && one[0] > 0 && one[1] >= 1 && one[1] <= 10;
const isAnswer = (entry) => Array.isArray(entry) && entry.length === 4 && Number.isFinite(entry[0]) && isName(entry[1]) && typeof entry[2] === 'string' && [0, 0.5, 1].includes(entry[3]);

/** What a backup file holds: { lessons, log, memory }, or null if the text is something else, or damaged. */
export function contentOf(text, now = Date.now()) {
  let found;
  try {
    found = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
  } catch { return null; }
  const { app, version, lessons, log, memory } = found;
  if (app !== APP || version !== 1 || !isTable(lessons, Number.isFinite) || !isTable(memory, isMemory) || !Array.isArray(log) || !log.every(isAnswer)) return null;
  const past = (time) => Math.min(time, now); // the clock of the other phone may be fast, and what lies ahead would hide later answers
  return {
    lessons: Object.fromEntries(Object.entries(lessons).map(([name, time]) => [name, past(time)])),
    log: log.map(([time, ...answer]) => [past(time), ...answer]),
    memory: Object.fromEntries(Object.entries(memory).map(([name, [stability, difficulty, last]]) => [name, [stability, difficulty, past(last)]])),
  };
}

/** Two tables as one. Of two values with the same name, the later one counts. */
const later = (mine, theirs, when) => ({ ...mine, ...Object.fromEntries(Object.entries(theirs).filter(([name, value]) => !(name in mine) || when(value) > when(mine[name]))) });

/** The progress here and that of a backup file as one, with the latest answers. Nothing is lost, and the memory learns from the answers of both. */
export function together(mine, theirs, longest) {
  const every = new Map([...mine.log, ...theirs.log].map((entry) => [JSON.stringify(entry), entry])); // each answer once
  const log = [...every.values()].sort(([a], [b]) => a - b).slice(-longest);
  return {
    lessons: later(mine.lessons, theirs.lessons, (time) => time),
    log,
    memory: remember(later(mine.memory, theirs.memory, ([, , last]) => last), log),
  };
}
