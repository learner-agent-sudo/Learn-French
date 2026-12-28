// The listener at work, in a thread of its own. listener.js starts it, and sends it recordings.
import * as runtime from '../listener/ort.wasm.bundle.min.mjs'; // ONNX Runtime Web 1.31.1, which runs the model
import { fit, judge, mistaken, prepare } from './ear.js';

const MARGIN = 5_600; // samples of silence that the model needs before and after a short phrase
let session;

/** Put the model together and start it. files: where they are kept. The last one is the runtime's program. */
async function wake({ files }) {
  const store = await caches.open('listener');
  const read = async ({ address }) => new Uint8Array(await (await store.match(address)).arrayBuffer());
  const parts = files.slice(0, -1);
  const model = new Uint8Array(parts.reduce((sum, { size }) => sum + size, 0));
  let filled = 0;
  for (const part of parts) { // one after another, to spare the phone's memory
    model.set(await read(part), filled);
    filled += part.size;
  }
  runtime.env.wasm.wasmBinary = await read(files.at(-1));
  runtime.env.wasm.numThreads = 1; // more would need headers that GitHub Pages cannot send
  session = await runtime.InferenceSession.create(model, {
    executionProviders: ['wasm'],
    graphOptimizationLevel: 'all',
    extra: { session: { disable_quant_qdq: '1' } }, // keeps the multiplications in whole numbers, which is three times faster
  });
}

/** What was said? -> marks: one for every sound and silent letter, see ear.js. fit: how well it all fits. other: the phrase that was said instead. */
async function hear({ samples, groups, sounds, others }) {
  const mean = samples.reduce((sum, value) => sum + value, 0) / (samples.length + 2 * MARGIN);
  const input = new Float32Array(samples.length + 2 * MARGIN).fill(-mean);
  samples.forEach((value, i) => { input[MARGIN + i] = value - mean; });
  const spread = Math.sqrt(input.reduce((sum, value) => sum + value ** 2, 0) / input.length + 1e-7);
  const { logits, early } = await session.run({ input_values: new runtime.Tensor('float32', input.map((value) => value / spread), [1, input.length]) });
  const tables = { late: prepare(logits.data, 'late'), early: prepare(early.data, 'early') };
  return { marks: judge(tables, groups), fit: fit(tables, sounds), other: mistaken(tables, sounds, others) };
}

const tasks = { wake, hear };
onmessage = async ({ data: { job, task, ...details } }) => {
  try {
    postMessage({ job, result: await tasks[task](details) });
  } catch (error) {
    postMessage({ job, error: String(error?.message ?? error) });
  }
};
