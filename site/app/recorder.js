// Runs in the browser's own thread for sound: passes on what the microphone hears, in pieces of 20 thousandths of a second.
// microphone.js starts it.
registerProcessor('recorder', class extends AudioWorkletProcessor {
  constructor() {
    super();
    this.piece = new Float32Array(Math.round(sampleRate / 50));
    this.filled = 0;
  }

  process([[samples]]) {
    for (const value of samples ?? []) {
      this.piece[this.filled++] = value;
      if (this.filled < this.piece.length) continue;
      this.port.postMessage(this.piece); // sends a copy
      this.filled = 0;
    }
    return true;
  }
});
