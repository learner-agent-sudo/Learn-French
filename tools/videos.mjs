// Are the videos of the course still there, on the channel we expect, and may other websites show them?
// YouTube answers this at a public address made for it, called oEmbed. Nothing is downloaded or played.
// A video that has gone makes this program fail. Trouble with the connection only gives a warning.
// The transcripts are not checked: the website of the first one turns programs away.
import { readFileSync, readdirSync } from 'node:fs';

const folder = new URL('../site/units/', import.meta.url);
const REFUSED = { 400: 'is not a video', 401: 'may not be shown on other websites', 403: 'is private, or may not be shown on other websites', 404: 'does not exist' };

for (const name of readdirSync(folder).filter((file) => /^\d/.test(file))) {
  const { number, watch } = JSON.parse(readFileSync(new URL(name, folder), 'utf8'));
  if (!watch) continue;
  const { id, title, channel } = watch.video;
  const address = `https://www.youtube.com/watch?v=${id}`;
  const what = `The video of unit ${number} (${address})`;
  // GitHub shows these two on the page of the run
  const warn = (text) => console.log(`::warning::${what} ${text}`);
  const fail = (text) => { console.log(`::error::${what} ${text}`); process.exitCode = 1; };

  let answer;
  try {
    answer = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(address)}`, { signal: AbortSignal.timeout(20_000) });
  } catch (error) {
    warn(`could not be checked: ${error.cause?.code ?? error.message}`);
    continue;
  }
  if (REFUSED[answer.status]) fail(REFUSED[answer.status]);
  else if (!answer.ok) warn(`could not be checked: YouTube answered with code ${answer.status}`);
  else {
    const found = await answer.json();
    if (found.author_url !== channel) fail(`is on another channel: ${found.author_url}`);
    else if (found.title !== title) warn(`has a new title: “${found.title}”`);
    else console.log(`${what} is there: “${title}”`);
  }
}
