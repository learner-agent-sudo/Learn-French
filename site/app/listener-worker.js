// The listener at work, in a thread of its own. listener.js starts it, and sends it recordings.
import * as runtime from '../listener/ort.wasm.bundle.min.mjs'; // ONNX Runtime Web 1.31.1, which runs the model
import { closest, fit, judge, mistaken, prepare } from './ear.js';
import { release } from './files.js';

const MARGIN = 5_600; // samples of silence that the model needs before and after a short phrase
const ROOM = 5120; // the most memory for the runtime, in pieces of 64 kB: 320 MB. It needs 145 MB to start, and 300 for the longest recording.
let session;

// The runtime wants to be able to grow to 4 GB, and the browser sets as much room aside for it as it can. That is too much where the
// browser is a 32-bit program, as it may be on some Android phones: there, everything together has no more than 4 GB.
const { Memory } = WebAssembly;
WebAssembly.Memory = function Limited(size) {
  return new Memory({ ...size, maximum: Math.min(size.maximum, ROOM) });
};

/** Start the model. files: where they are kept: the plan of the model, its numbers in parts, and the runtime's program. */
async function wake({ files }) {
  const store = await caches.open('listener');
  const read = async ({ address }) => new Uint8Array(await (await store.match(address)).arrayBuffer());
  const [plan, ...parts] = files;
  const program = parts.pop();
  const numbers = new Uint8Array(parts.reduce((sum, { size }) => sum + size, 0));
  let filled = 0;
  for (const part of parts) { // one after another, to spare the phone's memory
    const piece = await read(part);
    numbers.set(piece, filled);
    filled += part.size;
    release(piece);
  }
  runtime.env.wasm.wasmBinary = await read(program);
  runtime.env.wasm.numThreads = 1; // more would need headers that GitHub Pages cannot send
  session = await runtime.InferenceSession.create(await read(plan), {
    executionProviders: ['wasm'],
    externalData: [{ path: 'model', data: numbers }], // "model" is what the plan calls them
    graphOptimizationLevel: 'all',
    extra: { session: { disable_quant_qdq: '1' } }, // keeps the multiplications in whole numbers, which is three times faster
  });
  release(numbers); // the runtime has its own copy now
  release(runtime.env.wasm.wasmBinary);
}

/** What was said? -> said: the number of the phrase. marks: one for every sound and silent letter of it, see ear.js. fit: how well it all fits. other: what was said instead of any of the phrases. */
async function hear({ samples, phrases, others, strict }) {
  const mean = samples.reduce((sum, value) => sum + value, 0) / (samples.length + 2 * MARGIN);
  const input = new Float32Array(samples.length + 2 * MARGIN).fill(-mean);
  samples.forEach((value, i) => { input[MARGIN + i] = value - mean; });
  const spread = Math.sqrt(input.reduce((sum, value) => sum + value ** 2, 0) / input.length + 1e-7);
  const { logits, early } = await session.run({ input_values: new runtime.Tensor('float32', input.map((value) => value / spread), [1, input.length]) });
  const tables = { late: prepare(logits.data, 'late'), early: prepare(early.data, 'early') };
  const sounds = phrases.map((groups) => groups.flatMap((group) => group.sounds ?? []));
  const said = closest(tables, sounds);
  return { said, marks: judge(tables, phrases[said], strict), fit: fit(tables, sounds[said]), other: mistaken(tables, sounds[said], others) };
}

const tasks = { wake, hear };
onmessage = async ({ data: { job, task, ...details } }) => {
  try {
    postMessage({ job, result: await tasks[task](details) });
  } catch (error) {
    postMessage({ job, error: String(error?.message ?? error) });
  }
};
