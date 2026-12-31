// The page "Your progress": how much the app keeps in mind for the learner, when it comes back, and the backup file.
import { backupOf, contentOf, nameOf } from './backup.js';
import { deleting, h, tell } from './dom.js';
import { notKept } from './finish.js';
import { begunUnits } from './library.js';
import { comesBack } from './questions.js';
import { add, forgetEverything, progress, save } from './store.js';

const LARGEST = 5_000_000; // bytes. After the whole course, a backup has about 200,000
const WHEN = [[0, 'Today'], [1, 'Tomorrow'], [7, 'In 2 to 7 days'], [30, 'In 8 to 30 days'], [Infinity, 'Later']]; // up to so many days from now

const count = (number, thing) => `${number} ${thing}${number === 1 ? '' : 's'}`;
const table = (rows) => h('dl', { class: 'counts' }, rows.map(([name, number]) => h('div', {}, h('dt', {}, name), h('dd', {}, String(number)))));
const dateOf = (time) => new Date(time).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

const lastSaved = () => (progress().backup ? `Last saved: ${dateOf(progress().backup)}.` : 'You have not saved one yet.');
const isEmpty = () => [progress().log, progress().lessons, progress().vowels].every((part) => Object.keys(part).length === 0);

/** The numbers: what has been learned, and when it comes back. */
async function numbers() {
  const days = Object.entries(comesBack(await begunUnits(), progress()));
  const finished = Object.keys(progress().lessons).filter((id) => Number(id.split('/')[1])).length;
  if (days.length + finished === 0) return [h('p', {}, 'Nothing yet. It starts with your first lesson.')];
  const letters = days.filter(([name]) => name.startsWith('letters/')).length;
  const between = (from, to) => days.filter(([, one]) => one > from && one <= to).length;
  return [
    table([['Lessons finished', finished], ['Phrases and sentences', days.length - letters], ['Letters and their sounds', letters]]),
    h('h2', {}, 'When they come back'),
    h('p', {}, 'The memory review asks for each of them again when you are about to forget it.'),
    table(WHEN.map(([to, name], index) => [name, between(WHEN[index - 1]?.[0] ?? -1, to)])),
  ];
}

const fileNow = () => new File([backupOf(progress())], nameOf(), { type: 'text/plain' });

/** Ask the browser to put a file with the learner's downloads. */
function download(file) {
  const address = URL.createObjectURL(file);
  h('a', { href: address, download: file.name }).click();
  setTimeout(() => URL.revokeObjectURL(address), 60_000); // a slow phone may still be reading it
}

export async function yourProgress() {
  const shown = h('div', {}, await numbers());
  const latest = h('p', { class: 'hint' }); // under the buttons that save
  const status = h('p', {}); // under the button that brings back
  const chosen = h('input', { type: 'file', hidden: true, onchange: bringBack });
  const canShare = navigator.canShare?.({ files: [fileNow()] }); // some browsers can only save
  const saving = h('div', {},
    h('p', {}, 'Your progress is only in this browser. If you lose this device or delete the browser’s data, it is gone.'),
    h('p', {}, 'A backup file keeps it. Put the file somewhere else, for example in an email to yourself. It holds your answers and their dates, but no name.'),
    h('div', { class: 'buttons' },
      h('button', { type: 'button', class: 'button', onclick: saveFile }, 'Save a backup file'),
      canShare && h('button', { type: 'button', class: 'button quiet', onclick: share }, 'Share it')),
    latest);
  let zero = startAgain();
  drawSaving();

  function drawSaving() {
    saving.hidden = isEmpty();
    latest.textContent = lastSaved();
  }

  function startAgain() {
    return h('div', { hidden: isEmpty() },
      h('h2', {}, 'Start again from zero'),
      deleting('Delete my progress', 'Delete all your progress in this browser? This cannot be undone.', () => {
        forgetEverything();
        status.textContent = '';
        return draw();
      }, 'Your progress is deleted.'));
  }

  /** The progress has changed. */
  async function draw() {
    shown.replaceChildren(...await numbers());
    drawSaving();
  }

  function saveFile() {
    const file = fileNow();
    download(file);
    save({ backup: Date.now() });
    tell(latest, `${lastSaved()} Look for ${file.name} in your downloads.`); // the app cannot see whether the browser has put it there
  }

  async function share() {
    try {
      await navigator.share({ files: [fileNow()] });
      save({ backup: Date.now() });
      tell(latest, `${lastSaved()} The file is shared.`);
    } catch (error) {
      if (error.name !== 'AbortError') tell(latest, 'The file could not be shared. Save it instead.'); // AbortError: the learner changed their mind
    }
  }

  async function bringBack() {
    const [file] = chosen.files;
    if (!file) return;
    const found = file.size < LARGEST ? contentOf(await file.text()) : null;
    chosen.value = ''; // so that the same file can be chosen again
    if (!found) return tell(status, 'This file is not a backup from this app, or it is damaged. Nothing has changed.');
    const { lessons, answers } = add(found);
    await draw();
    const fresh = startAgain(); // without "Your progress is deleted."
    zero.replaceWith(fresh);
    zero = fresh;
    return tell(status, lessons + answers === 0 ? 'All of this was here already.' : `Your backup is back. New here: ${count(lessons, 'lesson')} and ${count(answers, 'answer')}.`);
  }

  return {
    title: 'Your progress',
    page: h('article', { class: 'sheet' },
      h('a', { href: '#/' }, 'Back to your units'),
      h('h1', {}, 'Your progress'),
      notKept(),
      shown,
      h('h2', {}, 'Backup file'),
      saving,
      h('p', {}, 'To bring a backup back, choose the file. It is added to what is here, and nothing is deleted. A lesson you were in the middle of is not in the file.'),
      h('div', { class: 'buttons' }, h('button', { type: 'button', class: 'button quiet', onclick: () => chosen.click() }, 'Choose a backup file'), chosen),
      status,
      zero),
  };
}
