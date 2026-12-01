// Tiny synthesized sound effects (no audio files needed).
export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  tone({ freq = 440, to = freq, dur = 0.15, type = 'sine', gain = 0.15, delay = 0 }) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  collect(combo = 0) {
    const base = 660 * Math.pow(1.06, Math.min(combo, 12));
    this.tone({ freq: base, to: base * 1.5, dur: 0.12, type: 'triangle', gain: 0.12 });
    this.tone({ freq: base * 1.5, to: base * 2, dur: 0.18, type: 'sine', gain: 0.1, delay: 0.07 });
  }

  step() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    if (!this.stepNoise) {
      const buf = ctx.createBuffer(1, ctx.sampleRate * 0.06, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4);
      this.stepNoise = buf;
    }
    const src = ctx.createBufferSource();
    src.buffer = this.stepNoise;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 900;
    const g = ctx.createGain();
    g.gain.value = 0.06;
    src.connect(f).connect(g).connect(ctx.destination);
    src.start();
  }

  land() { this.tone({ freq: 140, to: 60, dur: 0.12, type: 'sine', gain: 0.12 }); }

  jump() { this.tone({ freq: 220, to: 520, dur: 0.16, type: 'square', gain: 0.04 }); }
  hit() { this.tone({ freq: 300, to: 60, dur: 0.35, type: 'sawtooth', gain: 0.12 }); }
  splash() { this.tone({ freq: 900, to: 120, dur: 0.4, type: 'sine', gain: 0.1 }); }

  win() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone({ freq: f, dur: 0.25, type: 'triangle', gain: 0.12, delay: i * 0.11 }));
  }

  lose() {
    [392, 330, 262, 196].forEach((f, i) => this.tone({ freq: f, dur: 0.3, type: 'triangle', gain: 0.12, delay: i * 0.15 }));
  }

  dispose() {
    if (this.ctx) this.ctx.close();
    this.ctx = null;
  }
}
