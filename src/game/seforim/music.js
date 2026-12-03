// Small step sequencer: a tune per chapter, synthesized with WebAudio (original tunes, and the
// traditional niggun "Didan Notzach" for the opening and the dance).
// Notes are MIDI numbers (0 = rest); one step = a 16th note.

// "Didan Notzach" – a traditional Chabad niggun (melody: Chabad chassidim), in F major. The 8 bars
// of the sheet music; the player loops them, as its repeat sign asks. Chords: F, C7, Gm.
const DIDAN_NOTZACH = {
  melody: [65, 0, 69, 0, 72, 0, 69, 0, 70, 0, 67, 0, 69, 0, 65, 0, 65, 0, 69, 0, 72, 0, 69, 0, 70, 0, 67, 0, 72, 0, 0, 0, 65, 0, 69, 0, 72, 0, 69, 0, 70, 0, 67, 0, 69, 0, 65, 0, 65, 0, 69, 0, 72, 0, 69, 0, 70, 0, 67, 0, 65, 0, 0, 0, 67, 0, 0, 0, 67, 0, 0, 0, 67, 0, 0, 0, 67, 0, 0, 0, 0, 0, 70, 0, 67, 0, 70, 0, 69, 0, 0, 67, 65, 0, 0, 0, 67, 0, 0, 0, 67, 0, 0, 0, 67, 0, 0, 0, 67, 0, 0, 0, 0, 0, 70, 0, 67, 0, 70, 0, 69, 0, 0, 67, 65, 0, 0, 0],
  bass: [41, 0, 0, 0, 48, 0, 0, 0, 36, 0, 0, 0, 41, 0, 0, 0, 41, 0, 0, 0, 48, 0, 0, 0, 36, 0, 0, 0, 41, 0, 0, 0, 41, 0, 0, 0, 48, 0, 0, 0, 36, 0, 0, 0, 41, 0, 0, 0, 41, 0, 0, 0, 48, 0, 0, 0, 36, 0, 0, 0, 41, 0, 0, 0, 43, 0, 0, 0, 50, 0, 0, 0, 43, 0, 0, 0, 50, 0, 0, 0, 36, 0, 0, 0, 43, 0, 0, 0, 41, 0, 0, 0, 48, 0, 0, 0, 43, 0, 0, 0, 50, 0, 0, 0, 43, 0, 0, 0, 50, 0, 0, 0, 36, 0, 0, 0, 43, 0, 0, 0, 41, 0, 0, 0, 48, 0, 0, 0],
};

const THEMES = {
  intro: {
    // the niggun, slow and soft, under the narration
    bpm: 76, mood: 'soft',
    ...DIDAN_NOTZACH,
  },
  lubavitch: {
    bpm: 112, mood: 'folk',
    melody: [67, 0, 71, 72, 74, 0, 72, 71, 69, 0, 71, 0, 67, 0, 0, 0, 67, 0, 71, 72, 74, 0, 76, 74, 72, 0, 71, 69, 67, 0, 0, 0],
    bass: [43, 0, 0, 0, 50, 0, 0, 0, 48, 0, 0, 0, 43, 0, 0, 0, 43, 0, 0, 0, 50, 0, 0, 0, 48, 0, 50, 0, 43, 0, 0, 0],
    perc: true,
  },
  otwock: {
    bpm: 72, mood: 'soft',
    melody: [69, 0, 0, 72, 71, 0, 69, 0, 68, 0, 0, 0, 69, 0, 0, 0, 72, 0, 0, 76, 74, 0, 72, 0, 71, 0, 0, 68, 69, 0, 0, 0],
    bass: [45, 0, 0, 0, 0, 0, 0, 0, 40, 0, 0, 0, 0, 0, 0, 0, 41, 0, 0, 0, 0, 0, 0, 0, 40, 0, 0, 0, 0, 0, 0, 0],
  },
  ship: {
    bpm: 96, mood: 'waves',
    melody: [64, 0, 0, 67, 0, 0, 71, 0, 0, 69, 0, 0, 67, 0, 0, 0, 66, 0, 0, 69, 0, 0, 72, 0, 0, 71, 0, 0, 67, 0, 0, 0],
    bass: [40, 0, 0, 47, 0, 0, 40, 0, 0, 47, 0, 0, 38, 0, 0, 45, 0, 0, 38, 0, 0, 45, 0, 0, 40, 0, 0, 47, 0, 0, 40, 0],
  },
  770: {
    bpm: 104, mood: 'pizz',
    melody: [60, 0, 63, 0, 67, 0, 63, 0, 62, 0, 65, 0, 68, 0, 65, 0, 63, 0, 67, 0, 70, 0, 67, 0, 66, 0, 67, 0, 0, 0, 0, 0],
    bass: [36, 0, 0, 0, 43, 0, 0, 0, 38, 0, 0, 0, 44, 0, 0, 0, 39, 0, 0, 0, 43, 0, 0, 0, 42, 0, 43, 0, 0, 0, 0, 0],
    perc: true,
  },
  celebration: {
    // the niggun at dancing speed
    bpm: 132, mood: 'folk',
    ...DIDAN_NOTZACH,
    perc: true,
  },
};

const freq = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class Music {
  constructor(sfx) {
    this.sfx = sfx;
    this.theme = null;
    this.step = 0;
    this.nextTime = 0;
    this.timer = null;
  }

  get ctx() { return this.sfx.ctx; }

  play(name) {
    if (this.themeName === name) return;
    this.stop();
    this.themeName = name;
    this.theme = THEMES[name] || null;
    if (!this.theme || !this.ctx) return;
    this.out = this.ctx.createGain();
    this.out.gain.value = 0;
    this.out.gain.linearRampToValueAtTime(0.9, this.ctx.currentTime + 1.5);
    this.out.connect(this.ctx.destination);
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.t0 = this.nextTime;
    this.timer = setInterval(() => this.schedule(), 50);
  }

  /** Audio clock (falls back to the page clock when audio is unavailable). */
  now() {
    return this.ctx ? this.ctx.currentTime : performance.now() / 1000;
  }

  beatDur() {
    return 60 / ((this.theme && this.theme.bpm) || 120);
  }

  /** Time of the next bar line that is at least `lead` seconds away. */
  nextBar(lead = 0) {
    const bar = this.beatDur() * 4;
    const t0 = this.t0 ?? this.now();
    const from = this.now() + lead;
    return t0 + Math.ceil((from - t0) / bar) * bar;
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
    if (this.out && this.ctx) {
      const out = this.out;
      out.gain.cancelScheduledValues(this.ctx.currentTime);
      out.gain.setValueAtTime(out.gain.value, this.ctx.currentTime);
      out.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 0.6);
      setTimeout(() => out.disconnect(), 800);
    }
    this.out = null;
    this.themeName = null;
  }

  schedule() {
    const ctx = this.ctx;
    const th = this.theme;
    if (!ctx || !th || !this.out) return;
    const stepDur = 60 / th.bpm / 4;
    while (this.nextTime < ctx.currentTime + 0.2) {
      const i = this.step % th.melody.length;
      const t = this.nextTime;
      if (!this.sfx.muted) {
        const m = th.melody[i];
        if (m) this.note(freq(m), t, stepDur * (th.mood === 'soft' ? 3 : 1.6), th.mood === 'pizz' ? 'pizz' : 'lead');
        const b = th.bass[i % th.bass.length];
        if (b) this.note(freq(b), t, stepDur * 3, 'bass');
        if (th.perc && i % 4 === 0) this.click(t, i % 8 === 0 ? 0.05 : 0.025);
      }
      this.nextTime += stepDur;
      this.step++;
    }
  }

  note(f, t, dur, kind) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const level = kind === 'bass' ? 0.05 : kind === 'pizz' ? 0.05 : 0.035;
    o.type = kind === 'bass' ? 'sine' : kind === 'pizz' ? 'triangle' : 'triangle';
    o.frequency.setValueAtTime(f, t);
    if (kind === 'lead') {
      // gentle vibrato
      const lfo = ctx.createOscillator();
      const lg = ctx.createGain();
      lfo.frequency.value = 5.5;
      lg.gain.value = f * 0.006;
      lfo.connect(lg).connect(o.frequency);
      lfo.start(t);
      lfo.stop(t + dur + 0.1);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(level, t + (kind === 'pizz' ? 0.005 : 0.03));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  click(t, level) {
    const ctx = this.ctx;
    if (!this.noise) {
      const buf = ctx.createBuffer(1, ctx.sampleRate * 0.1, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
      this.noise = buf;
    }
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 2500;
    const g = ctx.createGain();
    g.gain.value = level;
    src.connect(f).connect(g).connect(this.out);
    src.start(t);
  }
}
