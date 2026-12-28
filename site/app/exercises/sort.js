// Put each phrase in one of two boxes, such as "A friend" or "A stranger".
import { h } from '../dom.js';
import { entry } from '../french.js';
import { shuffle } from '../practice.js';
import { listenSmall } from '../sound.js';
import { explain, french } from '../write.js';
import { mark, question } from './parts.js';

export function sort({ ask, boxes, items, why }, lesson) {
  const { unit } = lesson;
  const chosen = {};
  const rows = shuffle(Object.keys(items)).map((id) => {
    const labels = boxes.map((box) => ({ box, label: h('label', {}, h('input', { type: 'radio', name: `sort-${id}`, value: box, onchange: () => {
      chosen[id] = box;
      lesson.ready(Object.keys(chosen).length === rows.length);
    } }), h('span', {}, box)) }));
    const row = h('fieldset', { class: 'sort-row' },
      h('legend', {}, listenSmall(unit, id), french(entry(unit, id).fr)),
      h('div', { class: 'sort-boxes' }, labels.map(({ label }) => label)));
    return { id, row, labels };
  });
  return {
    title: question(explain(ask)),
    body: [h('div', { class: 'sort' }, rows.map(({ row }) => row))],
    check() {
      const wrong = rows.filter(({ id }) => chosen[id] !== items[id]).map(({ id }) => id);
      for (const { id, row, labels } of rows) {
        row.querySelectorAll('input').forEach((input) => { input.disabled = true; });
        for (const { box, label } of labels) {
          if (box === items[id]) mark(label, true, 'Right answer');
          else if (box === chosen[id]) mark(label, false, 'Your answer');
        }
      }
      return {
        verdict: wrong.length ? 'wrong' : 'right', notes: wrong.slice(0, 3).map((id) => why[id]),
        results: Object.fromEntries(rows.filter(({ id }) => unit.phrases[id]).map(({ id }) => [id, Number(!wrong.includes(id))])),
      };
    },
  };
}
