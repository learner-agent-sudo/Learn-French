// The files that let the app hear a learner. A phone refuses a file that differs from the list, so the list must be right.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { EARLY } from '../../site/app/ear.js';

const file = (path) => readFileSync(new URL(`../../${path}`, import.meta.url));
const list = JSON.parse(file('site/listener/files.json'));

test('every file of the listener is exactly what the list says', () => {
  for (const { name, size, sha256 } of list) {
    const bytes = file(`site/listener/${name}`);
    assert.equal(bytes.length, size, name);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), sha256, name);
    assert.ok(size < 50e6, `${name}: GitHub warns about files over 50 MB`);
  }
  assert.equal(list[0].name, 'model.onnx', 'the worker expects the plan of the model first');
  assert.match(list.at(-1).name, /\.wasm$/, 'the worker expects the program last');
  const unlisted = readdirSync(new URL('../../site/listener', import.meta.url)).filter((name) => !list.some((item) => item.name === name));
  assert.deepEqual(unlisted.sort(), ['LICENCES.txt', 'files.json', 'ort.wasm.bundle.min.mjs']);
});

test('the download is as large as the app and its documents say', () => {
  const megabytes = list.reduce((sum, { size }) => sum + size, 0) / 1e6;
  assert.ok(Math.abs(megabytes - 110) < 1.5, `${megabytes} MB`);
});

test('the app and the script that built the listener name the same sounds', () => {
  const script = file('tools/listener/build.py').toString();
  const [, listed] = script.match(/^EARLY = \[(.+)\]$/m);
  const names = [...listed.matchAll(/(\*?)"([^"]*)"/g)].flatMap(([, spread, text]) => {
    const plain = text.replaceAll('\\u0303', '\u0303');
    return spread ? [...plain] : [plain];
  });
  assert.deepEqual(names.map((name) => name.normalize('NFD')), EARLY.map((name) => name.normalize('NFD')));
});
