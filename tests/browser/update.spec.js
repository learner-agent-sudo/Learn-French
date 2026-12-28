// After an update, a browser may keep some old files for ten minutes. The app has to start all the same.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { expect, test } from '@playwright/test'; // not watch.js: the first start goes wrong on purpose

const SITE = new URL('../../site/', import.meta.url);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const OLD = "export const progress = () => ({ lessons: {}, log: [], session: null });"; // store.js, before it could do more

/** A website that lets browsers keep each file for ten minutes, as GitHub does. */
async function website() {
  const asked = [];
  const site = { asked, times: (name) => asked.filter((other) => other === name).length, updated: false };
  const server = createServer(async (request, response) => {
    const name = new URL(request.url, 'http://localhost').pathname.slice(1) || 'index.html';
    asked.push(name);
    const body = name === 'app/store.js' && !site.updated ? OLD : await readFile(new URL(name, SITE)).catch(() => null);
    response.writeHead(body ? 200 : 404, { 'content-type': TYPES[extname(name)] ?? 'application/octet-stream', 'cache-control': 'max-age=600' }).end(body);
  });
  await new Promise((ready) => { server.listen(0, '127.0.0.1', ready); });
  return Object.assign(site, { address: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() });
}

test('old and new files are mixed: all are fetched again, and the app starts', async ({ page, browserName }) => {
  const site = await website();
  const problems = [];
  page.on('pageerror', (error) => problems.push(String(error)));
  await page.goto(`${site.address}icon.svg`);
  await page.evaluate(() => fetch('/app/store.js').then((response) => response.text())); // the browser keeps the old file
  site.updated = true;
  await page.goto(site.address);
  await expect(page.getByRole('heading', { level: 1, name: 'Learn French' })).toBeVisible();
  if (browserName === 'chromium') { // Safari's engine, as it runs here, keeps nothing. So there, the first start already goes well.
    expect(problems, 'the first start went wrong').toEqual([expect.stringContaining("'./store.js' does not provide an export")]);
    expect(site.times('app/store.js'), 'the old file, and the new one').toBe(2);
  }
  site.close();
});

test('if that does not help, the app does not try for ever', async ({ page }) => {
  const site = await website();
  await page.goto(site.address);
  await expect(page.getByRole('heading', { name: 'The app is still loading' })).toBeVisible();
  await expect.poll(() => site.times('index.html')).toBe(2);
  await page.waitForTimeout(1500);
  expect(site.times('index.html'), 'one more start, and no third').toBe(2);
  await expect(page.getByRole('heading', { name: 'The app is still loading' })).toBeVisible();
  site.close();
});
