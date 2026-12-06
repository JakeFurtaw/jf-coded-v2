/* Sound effects, synthesized on the fly with the Web Audio API. No audio files. */
(function (root) {
  'use strict';
  const NNW = (root.NNW = root.NNW || {});
  const SETTINGS_KEY = 'neural-net-worth.settings';

  // One note per venture, climbing a pentatonic scale so any mix sounds in tune.
  const SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];
  const note = (i) => SCALE[Math.max(0, Math.min(SCALE.length - 1, i | 0))];

  // Recipe gains are relative to each other; this sets how loud the whole set is.
  const LOUDNESS = 3.2;

  // Schedules one enveloped oscillator. Times are seconds from "now".
  function tone(ctx, out, o) {
    const t0 = ctx.currentTime + (o.at || 0);
    const dur = o.dur || 0.12;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.freq, t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + dur);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime((o.gain || 0.2) * LOUDNESS, t0 + (o.attack || 0.006));
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp);
    amp.connect(out);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  // Each recipe takes the venture index (when there is one) as its argument.
  const RECIPES = {
    // small interface click: tabs, buy amount
    tick(ctx, out) {
      tone(ctx, out, { freq: 1500, to: 1100, type: 'triangle', dur: 0.035, gain: 0.07 });
    },
    // starting a run by hand
    run(ctx, out, i) {
      tone(ctx, out, { freq: note(i), to: note(i) * 1.5, type: 'triangle', dur: 0.09, gain: 0.16 });
    },
    // a hand-started run pays out
    payout(ctx, out, i) {
      tone(ctx, out, { freq: note(i) * 2, dur: 0.1, gain: 0.13 });
      tone(ctx, out, { freq: note(i) * 3, dur: 0.22, gain: 0.11, at: 0.07 });
    },
    buy(ctx, out, i) {
      tone(ctx, out, { freq: note(i) * 0.5, to: note(i), type: 'square', dur: 0.07, gain: 0.05 });
      tone(ctx, out, { freq: note(i) * 2, dur: 0.12, gain: 0.1, at: 0.03 });
    },
    // clicked something you cannot afford
    deny(ctx, out) {
      tone(ctx, out, { freq: 150, to: 95, type: 'triangle', dur: 0.12, gain: 0.16 });
    },
    // first unit of a new venture
    launch(ctx, out, i) {
      [1, 1.5, 2].forEach((m, k) => tone(ctx, out, { freq: note(i) * m, type: 'triangle', dur: 0.18, gain: 0.13, at: k * 0.07 }));
    },
    hire(ctx, out, i) {
      [1, 1.25, 1.5, 2].forEach((m, k) => tone(ctx, out, { freq: note(i) * m, dur: 0.16, gain: 0.12, at: k * 0.06 }));
    },
    upgrade(ctx, out) {
      tone(ctx, out, { freq: 523.25, type: 'triangle', dur: 0.3, gain: 0.1 });
      tone(ctx, out, { freq: 783.99, type: 'triangle', dur: 0.3, gain: 0.09, at: 0.02 });
      tone(ctx, out, { freq: 1046.5, dur: 0.4, gain: 0.08, at: 0.09 });
    },
    milestone(ctx, out, i) {
      [1, 1.5, 2, 3].forEach((m, k) => tone(ctx, out, { freq: note(i) * m, dur: 0.2, gain: 0.11, at: k * 0.055 }));
    },
    // every venture reached the same count
    synergy(ctx, out) {
      [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, k) => {
        tone(ctx, out, { freq: f, type: 'triangle', dur: 0.5, gain: 0.09, at: k * 0.07 });
      });
    },
    // a hype wave is on offer
    ping(ctx, out) {
      tone(ctx, out, { freq: 1318.5, dur: 0.5, gain: 0.1 });
      tone(ctx, out, { freq: 1975.5, dur: 0.6, gain: 0.06, at: 0.09 });
    },
    // caught the hype wave
    hype(ctx, out) {
      tone(ctx, out, { freq: 220, to: 1760, type: 'sawtooth', dur: 0.45, gain: 0.05 });
      [880, 1108.7, 1318.5].forEach((f, k) => tone(ctx, out, { freq: f, dur: 0.45, gain: 0.08, at: 0.3 + k * 0.05 }));
    },
    // a lucky seed landed on the page
    seed(ctx, out) {
      [1568, 2093, 2637, 3136].forEach((f, k) => tone(ctx, out, { freq: f, dur: 0.16, gain: 0.07, at: k * 0.06 }));
    },
    // a seed paid cash
    windfall(ctx, out) {
      [659.25, 880, 1318.5].forEach((f, k) => tone(ctx, out, { freq: f, type: 'triangle', dur: 0.14, gain: 0.11, at: k * 0.06 }));
      tone(ctx, out, { freq: 1760, dur: 0.45, gain: 0.1, at: 0.19 });
    },
    // a seed multiplied all revenue for a while
    surge(ctx, out) {
      tone(ctx, out, { freq: 110, to: 1320, type: 'sawtooth', dur: 0.5, gain: 0.05 });
      [659.25, 987.77, 1318.5, 1975.5].forEach((f, k) => tone(ctx, out, { freq: f, type: 'triangle', dur: 0.3, gain: 0.08, at: 0.32 + k * 0.06 }));
    },
    // the rare big payout
    jackpot(ctx, out) {
      [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568].forEach((f, k) => {
        tone(ctx, out, { freq: f, type: 'triangle', dur: 0.22, gain: 0.1, at: k * 0.07 });
      });
      [1046.5, 1318.5, 1568, 2093].forEach((f) => tone(ctx, out, { freq: f, dur: 1.1, gain: 0.06, at: 0.46 }));
    },
    // paradigm shift: a longer fall, then a wider chord than a retrain
    paradigm(ctx, out) {
      tone(ctx, out, { freq: 880, to: 41, type: 'sawtooth', dur: 1.1, gain: 0.07 });
      tone(ctx, out, { freq: 440, to: 41, type: 'triangle', dur: 1.1, gain: 0.08 });
      [196, 293.66, 392, 587.33, 783.99, 1174.7, 1568].forEach((f, k) => {
        tone(ctx, out, { freq: f, type: k % 2 ? 'sine' : 'triangle', dur: 1.5, gain: 0.07, at: 1.0 + k * 0.09 });
      });
    },
    // the game is finished
    ending(ctx, out) {
      [261.63, 329.63, 392, 523.25, 659.25, 783.99, 1046.5].forEach((f, k) => {
        tone(ctx, out, { freq: f, type: 'triangle', dur: 0.3, gain: 0.1, at: k * 0.11 });
      });
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f) => tone(ctx, out, { freq: f, dur: 2.4, gain: 0.06, at: 0.8 }));
    },
    // prestige: everything powers down, then comes back brighter
    retrain(ctx, out) {
      tone(ctx, out, { freq: 660, to: 55, type: 'sawtooth', dur: 0.7, gain: 0.07 });
      [261.63, 392, 523.25, 659.25, 783.99, 1046.5].forEach((f, k) => {
        tone(ctx, out, { freq: f, type: 'triangle', dur: 0.9, gain: 0.08, at: 0.65 + k * 0.08 });
      });
    },
  };

  const MIN_GAP = 0.04;   // seconds between repeats of the same sound

  const Sound = {
    enabled: true,
    volume: 0.6,
    ctx: null,
    master: null,
    last: {},
    RECIPES,

    load() {
      try {
        const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY));
        if (saved && typeof saved === 'object') {
          if (typeof saved.sound === 'boolean') this.enabled = saved.sound;
          if (typeof saved.volume === 'number' && saved.volume >= 0 && saved.volume <= 1) this.volume = saved.volume;
        }
      } catch (e) { /* keep defaults */ }
    },

    store() {
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify({ sound: this.enabled, volume: this.volume }));
      } catch (e) { /* storage unavailable */ }
    },

    // Browsers only allow audio to start from a click or key press, so the
    // audio context is created the first time a sound is asked for.
    ready() {
      if (this.ctx) return true;
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return false;
      try {
        this.ctx = new AC();
        const limiter = this.ctx.createDynamicsCompressor();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.volume;
        this.master.connect(limiter);
        limiter.connect(this.ctx.destination);
      } catch (e) {
        this.ctx = null;
        return false;
      }
      return true;
    },

    play(name, arg) {
      if (!this.enabled || this.volume <= 0 || !RECIPES[name]) return;
      if (!this.ready()) return;
      if (this.ctx.state === 'suspended') this.ctx.resume();
      const now = this.ctx.currentTime;
      if (now - (this.last[name] || -1) < MIN_GAP) return;
      this.last[name] = now;
      try { RECIPES[name](this.ctx, this.master, arg); } catch (e) { /* never let audio break the game */ }
    },

    setEnabled(on) {
      this.enabled = !!on;
      this.store();
    },

    setVolume(v) {
      this.volume = Math.max(0, Math.min(1, v));
      if (this.master) this.master.gain.value = this.volume;
      this.store();
    },
  };

  NNW.Sound = Sound;
})(typeof globalThis !== 'undefined' ? globalThis : this);
