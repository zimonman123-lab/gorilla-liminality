// Hands the microphone on, a sixtieth of a second at a time.
class Mic extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(1024); this.i = 0; this.port.onmessage = ({ data }) => { this.to = data.to; }; }
  process([[x]]) { if (this.to && x) { this.b.set(x, this.i); if ((this.i += x.length) >= 1024) { const b = this.b; this.to.postMessage(b, [b.buffer]); this.b = new Float32Array(1024); this.i = 0; } } return true; }
}
registerProcessor('mic', Mic);
