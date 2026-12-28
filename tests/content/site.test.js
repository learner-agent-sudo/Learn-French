// The published folder must be complete, and must not load anything from another website without being asked.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, extname, join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const site = fileURLToPath(new URL('../../site', import.meta.url));
const files = readdirSync(site, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name));
const text = (file) => readFileSync(file, 'utf8');
const ofType = (...types) => files.filter((file) => types.includes(extname(file)));

test('every file that the page, the styles and the code refer to exists', () => {
  const references = [
    ...ofType('.html').flatMap((file) => [...text(file).matchAll(/(?:src|href)="([^"#]+)"/g)].map((match) => [file, match[1]])),
    ...ofType('.css').flatMap((file) => [...text(file).matchAll(/url\("([^"]+)"\)/g)].map((match) => [file, match[1]])),
    ...ofType('.js').flatMap((file) => [...text(file).matchAll(/(?:from |new URL\()'(\.[^']+)'/g)].map((match) => [file, match[1]])),
  ].filter(([, reference]) => !reference.startsWith('data:')); // a drawing inside the stylesheet itself
  assert.ok(references.length > 10, 'the search for references works');
  for (const [file, reference] of references) {
    assert.ok(existsSync(join(dirname(file), reference)), `${relative(site, file)} refers to ${reference}, which does not exist`);
  }
});

test('a phone can put the app on its Home Screen', () => {
  const manifest = JSON.parse(text(join(site, 'app.webmanifest')));
  assert.equal(manifest.display, 'standalone');
  assert.equal(join(site, manifest.start_url), join(site, manifest.scope));
  const sizeOf = (file) => { const png = readFileSync(join(site, file)); return `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`; }; // where a PNG file keeps its size
  for (const { src, sizes } of manifest.icons) assert.equal(sizeOf(src), sizes, src);
  assert.ok(['192x192', '512x512'].every((size) => manifest.icons.some((icon) => icon.sizes === size && !icon.purpose)), 'the sizes that Android asks for');
  assert.equal(sizeOf(text(join(site, 'index.html')).match(/rel="apple-touch-icon" href="([^"]+)"/)[1]), '180x180');
});

test('nothing is loaded from another website, except a video that the learner asks for', () => {
  // This is what makes the browser refuse everything else. Every exception must be a deliberate one.
  const [, rules] = text(join(site, 'index.html')).match(/Content-Security-Policy" content="([^"]+)"/);
  assert.equal(rules, "default-src 'self'; img-src 'self' data:; frame-src https://www.youtube-nocookie.com; object-src 'none'; base-uri 'none'; form-action 'none'");
  for (const file of ofType('.html', '.css', '.js', '.webmanifest')) {
    const outside = [...text(file).replace(rules, '').matchAll(/https?:\/\/[^\s"')]+/g)].map((match) => match[0]).filter((url) => !url.startsWith('http://www.w3.org/'));
    // Two pages may name other websites, as links the reader chooses to open. The file about videos may only name YouTube's.
    if (basename(file) === 'video.js') assert.deepEqual([...new Set(outside.map((url) => new URL(url).host))].sort(), ['developers.google.com', 'www.youtube-nocookie.com', 'www.youtube.com']);
    else if (!['about.js', 'phone.js'].includes(basename(file))) assert.deepEqual(outside, [], relative(site, file));
  }
});

test('the list of units is complete', () => {
  const units = JSON.parse(text(join(site, 'units/index.json')));
  assert.equal(units.length, 10);
  units.forEach((unit, position) => {
    assert.equal(unit.number, position + 1);
    assert.match(unit.id, /^\d\d-[a-z0-9-]+$/);
    assert.ok(unit.title && unit.goal);
    assert.equal(unit.ready, existsSync(join(site, `units/${unit.id}.json`)), `${unit.id}: "ready" must match whether its lesson file exists`);
  });
});

test('the ready-made test system has the same version of Playwright as this project', () => {
  const project = fileURLToPath(new URL('../../', import.meta.url));
  const { devDependencies } = JSON.parse(text(join(project, 'package.json')));
  const images = [...text(join(project, '.github/workflows/test-and-publish.yml')).matchAll(/mcr\.microsoft\.com\/playwright:v([\d.]+)-/g)].map((match) => match[1]);
  assert.deepEqual(images, [devDependencies['@playwright/test']]);
});
