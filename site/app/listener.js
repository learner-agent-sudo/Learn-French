// The listener hears which French sounds were said. It is one download of about 110 MB, kept in this browser, and it works in a
// thread of its own (listener-worker.js), so that the page stays quick. What it hears never leaves the phone.
import { read, release } from './files.js';

const STORE = 'listener'; // its place in the browser's storage
const TRIES = 3; // for each file, before the learner is asked to try again
const PATIENCE = { wake: 90_000, hear: 45_000 }; // how long a phone may need, in thousandths of a second

const files = () => read('listener/files.json');
/** Where a file is kept. A new version has a new address. */
const keptAt = ({ name, sha256 }) => new URL(`../listener/${name}?${sha256.slice(0, 12)}`, import.meta.url).href;
const pause = (time) => new Promise((go) => setTimeout(go, time));

// ---------- The download ----------

export const megabytes = async () => Math.round((await files()).reduce((sum, { size }) => sum + size, 0) / 1e6);

/** Is the whole listener on this device? */
export async function isHere() {
  try {
    const kept = new Set((await (await caches.open(STORE)).keys()).map(({ url }) => url));
    return (await files()).every((file) => kept.has(keptAt(file)));
  } catch { return false; } // some browsers keep nothing in a private window
}

/** Fetch one file, check it, and keep it. It is only kept when it is complete, so a broken download can go on later. */
async function fetchFile(file, store, signal, report) {
  const response = await fetch(new URL(`../listener/${file.name}`, import.meta.url), { signal, cache: 'no-store' });
  if (!response.ok) throw new Error(`${file.name}: ${response.status}`);
  const bytes = new Uint8Array(file.size);
  const reader = response.body.getReader();
  let filled = 0;
  for (let piece = await reader.read(); !piece.done; piece = await reader.read()) {
    bytes.set(piece.value, filled); // fails if the file is longer than it should be
    filled += piece.value.length;
    release(piece.value);
    report(filled);
  }
  const sum = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  if (filled !== file.size || sum !== file.sha256) throw new Error(`${file.name} is damaged`);
  await store.put(keptAt(file), new Response(bytes));
  release(bytes);
}

async function fetchAll(signal, report) {
  const list = await files();
  const store = await caches.open(STORE);
  const kept = new Set((await store.keys()).map(({ url }) => url));
  const total = list.reduce((sum, { size }) => sum + size, 0);
  let done = 0;
  for (const file of list) {
    for (let left = kept.has(keptAt(file)) ? 0 : TRIES; left > 0;) {
      try {
        await fetchFile(file, store, signal, (bytes) => report((done + bytes) / total));
        break;
      } catch (error) {
        left -= 1;
        if (!left || signal.aborted || error.name === 'QuotaExceededError') throw error;
        await pause(2000);
      }
    }
    done += file.size;
    report(done / total);
  }
  const wanted = new Set(list.map(keptAt));
  await Promise.all([...kept].filter((url) => !wanted.has(url)).map((url) => store.delete(url))); // an older version
  navigator.storage?.persist?.().catch(() => {}); // asks the browser to keep it when space runs low
}

let running = null; // the download in progress. It goes on while the learner visits other pages of the app.

/** Many phones stop a download when the screen goes dark, so this keeps the light on until the work is done. */
async function withLight(work) {
  const light = navigator.wakeLock?.request('screen').catch(() => null);
  try {
    return await work;
  } finally {
    (await light)?.release();
  }
}

/** Download what is missing. report is told how far it is, from 0 to 1. */
export function download(report) {
  if (!running) {
    const stop = new AbortController();
    const reports = new Set();
    running = { stop, reports, over: withLight(fetchAll(stop.signal, (share) => reports.forEach((tell) => tell(share)))).finally(() => { running = null; }) };
  }
  running.reports.add(report);
  return running.over;
}
export const isDownloading = () => Boolean(running);
export const stopDownload = () => running?.stop.abort();

/** Throw the listener away, to free its space. */
export async function remove() {
  stopDownload();
  sleep();
  await caches.delete(STORE);
}

// ---------- At work ----------

let worker = null;

/** Start the listener, so that it is ready when the learner has spoken. */
export function wake() {
  if (worker) return worker.ready;
  const thread = new Worker(new URL('./listener-worker.js', import.meta.url), { type: 'module' });
  const jobs = new Map(); // what it is asked to do, until it answers
  let count = 0;
  const settle = (job, how, value) => {
    const { [how]: done, clock } = jobs.get(job) ?? {};
    clearTimeout(clock);
    jobs.delete(job);
    done?.(value);
  };
  const ask = (task, details) => new Promise((resolve, reject) => {
    const job = ++count;
    jobs.set(job, { resolve, reject, clock: setTimeout(() => settle(job, 'reject', new Error('The listener is too slow')), PATIENCE[task]) });
    thread.postMessage({ job, task, ...details });
  });
  const fail = (error) => [...jobs.keys()].forEach((job) => settle(job, 'reject', error));
  thread.onmessage = ({ data: { job, result, error } }) => settle(job, error ? 'reject' : 'resolve', error ? new Error(error) : result);
  thread.onerror = (event) => fail(new Error(event.message || 'The listener could not start'));
  const mine = { ask, end: () => { thread.terminate(); fail(new DOMException('The listener was stopped', 'AbortError')); } };
  worker = mine;
  mine.ready = files().then((list) => ask('wake', { files: list.map((file) => ({ address: keptAt(file), size: file.size })) }));
  mine.ready.catch(() => { if (worker === mine) sleep(); }); // so that trying again can work
  return mine.ready;
}

/**
 * Judge a recording: 16,000 samples per second.
 * phrases: what may be said, each as a list of groups, see letters.js. others: [id, sounds] of phrases that might be said instead. strict: see judge() in ear.js
 * -> said: which of the phrases it was, and marks, fit and other: see listener-worker.js
 */
export async function hear(samples, details) {
  await wake();
  if (!worker) throw new DOMException('The listener was stopped', 'AbortError'); // the learner left meanwhile
  return worker.ask('hear', { samples, ...details });
}

/** Stop the listener and free its memory. */
export function sleep() {
  worker?.end();
  worker = null;
}

globalThis.addEventListener?.('hashchange', sleep); // it is only needed while the learner reads aloud
