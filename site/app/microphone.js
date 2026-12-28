// Records the learner while they read aloud. The microphone is on only while a recording is made, and nothing is saved or sent.
import { evenOut, follow, loudness, resample } from './speech.js';

const RATE = 16_000; // samples per second, as the listener wants them
const NOISE = 13; // with fewer decibels between voice and room, the listener would only guess

/** Why the browser gives no microphone. */
async function reason({ name }) {
  if (name === 'NotAllowedError') { // the learner closed the question, or the site is blocked: then the browser will not ask again
    const { state } = await navigator.permissions?.query({ name: 'microphone' }).catch(() => ({})) ?? {};
    return state === 'prompt' ? 'closed' : 'blocked';
  }
  return { NotFoundError: 'missing', NotReadableError: 'busy', AbortError: 'busy' }[name] ?? 'missing';
}

/**
 * Record what the learner reads aloud. It ends by itself after the last word; options: see follow() in speech.js.
 * report is told 'on' once the microphone hears, 'speaking' once there is speech, and in between how loud it is, from 0 to 1.
 * -> stop(): ends the recording and keeps it. leave(): throws it away. over: a promise of
 *    { samples, own, clear }  for the listener, for the learner's ear, and how far the voice stands out from the room
 *    { problem }              'blocked', 'closed', 'missing', 'busy', 'dead' (only zeros), 'silence', 'noise' or 'left'
 */
export function record(options, report) {
  let end;
  let stream;
  let context;
  const ended = new Promise((resolve) => { end = resolve; });
  const hidden = () => { if (document.hidden && context) end('left'); }; // not while the browser asks for the microphone
  const leave = () => end('left');
  document.addEventListener('visibilitychange', hidden);
  addEventListener('hashchange', leave);

  async function listen() {
    try {
      // The browser's filters for phone calls would change the sounds that are to be judged.
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch (error) {
      return { problem: await reason(error) };
    }
    context = new AudioContext();
    await context.audioWorklet.addModule(new URL('./recorder.js', import.meta.url));
    const recorder = new AudioWorkletNode(context, 'recorder');
    const take = follow(context.sampleRate, options);
    let before = 'starting';
    recorder.port.onmessage = ({ data }) => {
      const state = take.add(data);
      if (state === 'over') return end('over');
      if (before === 'starting' && state !== before) report('on');
      if (before !== 'speaking' && state === 'speaking') report('speaking');
      before = state;
      return report(Math.min(1, Math.max(0, (loudness(data) + 60) / 45)));
    };
    stream.getAudioTracks()[0].addEventListener('ended', leave); // the phone took the microphone away
    context.createMediaStreamSource(stream).connect(recorder).connect(context.destination); // the recorder itself makes no sound
    await context.resume();
    if (await ended === 'left') return { problem: 'left' };
    const { sound, clear, dead } = take.result();
    if (!sound) return { problem: dead ? 'dead' : 'silence' };
    if (clear < NOISE) return { problem: 'noise' };
    return { samples: resample(sound, context.sampleRate, RATE), own: { sound: evenOut(sound), rate: context.sampleRate }, clear };
  }

  const over = listen().finally(() => {
    stream?.getTracks().forEach((track) => track.stop());
    context?.close();
    document.removeEventListener('visibilitychange', hidden);
    removeEventListener('hashchange', leave);
  });
  return { stop: () => end('over'), leave, over };
}
