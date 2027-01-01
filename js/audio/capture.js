/* Захват звука. Единственное место, которое знает про микрофон: заменить его можно, не трогая слух.
   Снаружи: start, stop, reset, now, get, tick, sr, on, floor, via. Звук живёт только в памяти до конца задания. */
(function (root) {
  'use strict';
  const LEN = 2048, MAX = 600; // секунд, больше десяти минут подряд не держим
  const wait = ms => new Promise(r => setTimeout(r, ms));
  class Tape { // лента из равных кусков
    constructor(sr) { this.sr = sr; this.reset(); }
    reset() { this.chunks = []; this.n = 0; this.drop = 0; }
    push(x) { this.chunks.push(x); this.n += x.length; while (this.n - this.drop > this.sr * MAX) this.drop += this.chunks.shift().length; }
    now() { return this.n / this.sr; }
    get(a = 0, b = this.now()) {
      const s = Math.max(0, Math.round(a * this.sr)), e = Math.min(this.n, Math.round(b * this.sr)), out = new Float32Array(Math.max(0, e - s));
      for (let k = Math.max(0, Math.floor((s - this.drop) / LEN)); k < this.chunks.length; k++) { const p = this.drop + k * LEN, c = this.chunks[k]; if (p >= e) break; const i = Math.max(s, p), j = Math.min(e, p + LEN); if (j > i) out.set(c.subarray(i - p, j - p), i - s); }
      return out;
    }
  }
  function mic(cb) { // cb.state(on), cb.lost(): система забрала микрофон
    const M = { ctx: null, stream: null, node: null, src: null, sr: 48000, on: false, floor: 0, via: '', tape: new Tape(48000), locked: false, lock: null,
      async start() { // вызывать только из нажатия
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!this.ctx || this.ctx.state === 'closed') this.ctx = new AC({ latencyHint: 'interactive' });
        const wake = this.ctx.resume();
        if (this.on && this.stream.getAudioTracks()[0].readyState === 'live') { await Promise.race([wake, wait(1500)]); this.reset(); return; }
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw { name: 'NotAllowedError' };
        this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
        await Promise.race([wake, wait(1500)]); if (this.ctx.state !== 'running') this.ctx.resume();
        this.sr = this.ctx.sampleRate; this.tape = new Tape(this.sr); this.src = this.ctx.createMediaStreamSource(this.stream);
        const mute = this.ctx.createGain(); mute.gain.value = 0; const take = x => this.tape.push(x); this.node = null;
        if (this.ctx.audioWorklet && window.AudioWorkletNode) try { await this.ctx.audioWorklet.addModule('js/audio/worklet.js'); this.node = new AudioWorkletNode(this.ctx, 'tap', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' }); this.node.port.onmessage = e => take(e.data); this.via = 'worklet'; } catch { this.node = null; }
        if (!this.node) this.script(take);
        this.src.connect(this.node); this.node.connect(mute); mute.connect(this.ctx.destination); this.on = true; cb.state(true);
        for (let i = 0; i < 20 && !this.tape.n; i++) await wait(100);
        if (!this.tape.n && this.via === 'worklet') { this.node.port.onmessage = null; this.node.disconnect(); this.script(take); this.src.connect(this.node); this.node.connect(mute); for (let i = 0; i < 20 && !this.tape.n; i++) await wait(100); } // современный способ молчит: берём старый
        if (!this.tape.n) { this.stop(); throw { name: 'Silent' }; }
        const tr = this.stream.getAudioTracks()[0], ctx = this.ctx; tr.onended = () => this.taken(); ctx.onstatechange = () => { if (ctx.state !== 'running' && !document.hidden) this.taken(); };
        try { this.lock = await navigator.wakeLock.request('screen'); this.locked = true; } catch { this.locked = false; }
      },
      script(take) { this.node = this.ctx.createScriptProcessor(LEN, 1, 1); this.node.onaudioprocess = e => take(new Float32Array(e.inputBuffer.getChannelData(0))); this.via = 'script'; },
      taken() { if (this.on) { this.stop(); cb.lost(); } },
      reset() { this.tape.reset(); }, now() { return this.tape.now(); }, get(a, b) { return this.tape.get(a, b); },
      stop() {
        if (this.stream) this.stream.getTracks().forEach(t => { t.onended = null; t.stop(); }); if (this.ctx) this.ctx.onstatechange = null;
        if (this.node) { this.node.onaudioprocess = null; if (this.node.port) this.node.port.onmessage = null; this.node.disconnect(); this.src.disconnect(); this.node = null; }
        if (this.lock) { this.lock.release().catch(() => { }); this.lock = null; } this.reset(); this.on = false; cb.state(false);
      },
      tick(when, strong, low) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + Math.max(0, when); o.frequency.value = low ? 900 : 4200; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(strong ? .9 : .5, t + .008); g.gain.linearRampToValueAtTime(0, t + .03); o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + .04); }
    };
    return M;
  }
  root.CAPTURE = { mic, Tape, LEN, MAX };
})(typeof self !== 'undefined' ? self : globalThis);
if (typeof module !== 'undefined') module.exports = globalThis.CAPTURE;
