/* Отдаёт звук микрофона кусками по 2048 отсчётов. Ничего не хранит. */
class Tap extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(2048); this.k = 0; }
  process(inputs) {
    const x = inputs[0] && inputs[0][0]; if (!x) return true;
    for (let i = 0; i < x.length; i++) { this.b[this.k++] = x[i]; if (this.k === 2048) { this.port.postMessage(this.b, [this.b.buffer]); this.b = new Float32Array(2048); this.k = 0; } }
    return true;
  }
}
registerProcessor('tap', Tap);
