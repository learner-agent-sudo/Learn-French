// The films of the conversations: every file is there, says where it comes from, and has a time for each word of its captions.
// Whether the captions say what is said is checked by tools/audio/check.py, which listens to the films.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { test } from 'node:test';
import { plain, tokens } from '../../site/app/french.js';

const root = new URL('../../', import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const units = readdirSync(new URL('site/units/', root)).filter((name) => /^\d/.test(name)).map((name) => read(`site/units/${name}`)).filter((unit) => unit.conversation);
const { archives, films: origins } = read('tools/audio/films.json');

test('there are films, and none that no conversation uses', () => {
  assert.ok(units.length);
  const folders = units.map(({ id }) => id).sort();
  assert.deepEqual(readdirSync(new URL('site/films/', root)).sort(), folders.flatMap((id) => [id, `${id}.json`]).sort());
  assert.deepEqual(Object.keys(origins).sort(), folders);
});

for (const { id, number, conversation } of units) {
  test(`unit ${number}: every film is complete, small, and says where it comes from`, () => {
    assert.deepEqual(Object.keys(origins[id]), Object.keys(conversation.films));
    assert.ok(Object.values(conversation.films).some(({ sound }) => !sound), 'one film has a picture, for the page with all conversations');
    const files = Object.keys(conversation.films).flatMap((name) => ['webm', 'mp4', ...(origins[id][name].still === undefined ? [] : ['webp'])].map((kind) => `${name}.${kind}`));
    assert.deepEqual(readdirSync(new URL(`site/films/${id}/`, root)).sort(), files.sort());
    const known = read(`site/films/${id}.json`);
    for (const [name, { by, sound = false }] of Object.entries(conversation.films)) {
      assert.ok(['fi', 'fsi'].includes(by), `${name}: a known source`);
      assert.equal(sound, !existsSync(new URL(`site/films/${id}/${name}.webp`, root)), `${name}: "sound" says that there is no picture`);
      const { cuts } = origins[id][name];
      assert.ok(cuts.length && cuts.every(([archive, , from, to]) => archives[archive] && to > from), name);
      const seconds = cuts.reduce((sum, [, , from, to]) => sum + to - from, 0);
      assert.ok(Math.abs(seconds - known[name].seconds) < 0.15, `${name} is as long as its cuts: ${seconds}, ${known[name].seconds}`);
      for (const kind of ['webm', 'mp4']) {
        const { size } = statSync(new URL(`site/films/${id}/${name}.${kind}`, root));
        assert.ok(size > 5_000 * seconds && size < 60_000 * seconds + 20_000, `${name}.${kind} has ${Math.round(size / seconds / 1000)} kB a second`);
      }
    }
  });

  test(`unit ${number}: every word of the captions has its time`, () => {
    const known = read(`site/films/${id}.json`);
    assert.deepEqual(Object.keys(known), Object.keys(conversation.films));
    for (const [name, { lines }] of Object.entries(conversation.films)) {
      const { seconds, lines: times } = known[name];
      assert.deepEqual(Object.keys(times), Object.keys(lines), name);
      let before = 0;
      for (const [line, { who, fr, en, ipa }] of Object.entries(lines)) {
        const [starts, end] = times[line];
        assert.ok(who && en && plain(fr), `${name}/${line} is complete`);
        assert.equal(starts.length, tokens(fr).length, `${name}/${line}: "${fr}"`);
        assert.equal(ipa.split(' ').length, starts.length, `${name}/${line}: [${ipa}] has a space between two words`);
        for (const at of [...starts, end]) {
          assert.ok(at >= before && at <= seconds, `${name}/${line}: ${at} is not after ${before}`);
          before = at;
        }
      }
    }
  });
}
