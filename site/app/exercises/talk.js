// A short conversation. The other person speaks, and the learner chooses each reply.
import { h } from '../dom.js';
import { entry } from '../french.js';
import { listenSmall, say } from '../sound.js';
import { explain, french } from '../write.js';
import { choices, question, scores } from './parts.js';

export function talk({ scene, lines }, lesson) {
  const { unit } = lesson;
  const script = h('ol', { class: 'script', 'aria-label': 'Conversation' });
  const reply = h('div', { class: 'reply' });
  let at = 0;
  let list;
  let allRight = true;

  const spoken = (who, id) => {
    const { fr, en } = entry(unit, id);
    return h('li', { class: who === 'You' ? 'mine' : 'theirs', tabindex: '-1' },
      h('span', { class: 'who' }, who), listenSmall(unit, id), h('span', { class: 'says' }, french(fr), ' ', h('span', { class: 'meaning' }, en)));
  };

  /** Play the conversation up to the learner's next reply, and return the first new line. */
  function goOn() {
    let first;
    for (; lines[at] && !lines[at].choices; at++) {
      const { who, says, then } = lines[at];
      const line = says ? spoken(who, says) : h('li', { class: 'then', tabindex: '-1' }, explain(then));
      script.append(line);
      first ??= line;
      if (says && !lesson.quiet) say(unit, says);
    }
    if (lines[at]) {
      list = choices(lesson, lines[at].choices, { speak: true, labelledby: 'reply' });
      reply.replaceChildren(h('h2', { id: 'reply' }, 'What do you say?'), list.element);
    } else reply.replaceChildren();
    return first;
  }

  return {
    title: question(explain(scene)),
    body: [script, reply],
    start: () => { goOn(); },
    check() {
      const { answer, why } = lines[at];
      const picked = list.picked();
      const right = picked === answer;
      allRight &&= right;
      list.reveal(answer);
      at += 1;
      return {
        verdict: right ? 'right' : 'wrong', answer, notes: right ? [] : [why[picked]], results: scores(unit, answer, Number(right)),
        more: lines.slice(at).some((line) => line.choices), done: allRight,
      };
    },
    /** After a reply: put it in the conversation and go on. */
    next() {
      script.append(spoken('You', lines[at - 1].answer));
      (goOn() ?? script.lastElementChild).focus();
    },
  };
}
