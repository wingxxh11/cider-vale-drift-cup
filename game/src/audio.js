// Tiny WebAudio synth: countdown beeps, pickup chime, boost whoosh,
// spin wobble and a finish fanfare. No audio files, starts on first input.
export class KartAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }
  ensure() {
    if (!this.ctx) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { this.ctx = null; }
    }
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
  }
  tone(freq, dur = 0.15, type = "sine", gain = 0.12, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }
  countdown(final) { this.tone(final ? 880 : 440, final ? 0.5 : 0.18, "square", 0.08); }
  pickup() { this.tone(660, 0.1, "triangle", 0.12, 990); }
  boost() { this.tone(220, 0.45, "sawtooth", 0.06, 720); }
  spin() { this.tone(520, 0.7, "triangle", 0.1, 130); }
  shield() { this.tone(520, 0.25, "sine", 0.1, 780); }
  lap() { this.tone(784, 0.16, "triangle", 0.12); setTimeout(() => this.tone(1046, 0.22, "triangle", 0.12), 130); }
  fanfare() {
    [523, 659, 784, 1046].forEach((f, i) =>
      setTimeout(() => this.tone(f, 0.32, "triangle", 0.13), i * 150));
  }
}
