// Ovoz Web Audio API bilan sintez qilinadi - tashqi mp3 kerak emas.
export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = true;
  }

  // Brauzer faqat foydalanuvchi bosgandan keyin ovozga ruxsat beradi.
  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.32;
    this.master.connect(this.ctx.destination);
    // Qayta ishlatiladigan shovqin buferi
    const len = Math.floor(this.ctx.sampleRate * 0.35);
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  setEnabled(on) {
    this.enabled = on;
    if (this.master) this.master.gain.value = on ? 0.32 : 0;
  }

  _tone(freq, dur, type, vol, slideTo) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.25, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  _noise(dur, vol, filterFreq) {
    if (!this.ctx || !this.enabled || !this.noiseBuf) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = filterFreq || 900;
    f.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol || 0.3, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f);
    f.connect(g);
    g.connect(this.master);
    s.start(t);
    s.stop(t + dur);
  }

  tick() {
    this._tone(520, 0.09, 'square', 0.16);
  }

  go() {
    this._tone(880, 0.16, 'square', 0.2, 1320);
  }

  kick() {
    this._tone(180, 0.1, 'sine', 0.32, 90);
    this._noise(0.06, 0.16, 600);
  }

  goal() {
    if (!this.ctx || !this.enabled) return;
    const notes = [523, 659, 784, 1046];
    for (let i = 0; i < notes.length; i++) {
      setTimeout(() => this._tone(notes[i], 0.18, 'triangle', 0.26), i * 85);
    }
  }

  shoot() {
    this._noise(0.09, 0.22, 1600);
    this._tone(320, 0.08, 'sawtooth', 0.16, 140);
  }

  hit() {
    this._noise(0.16, 0.3, 320);
    this._tone(120, 0.16, 'square', 0.22, 60);
  }

  boost() {
    this._tone(300, 0.22, 'sawtooth', 0.16, 900);
  }

  pop() {
    this._tone(700, 0.07, 'triangle', 0.2, 1000);
  }

  splash() {
    this._noise(0.35, 0.28, 500);
    this._tone(220, 0.25, 'sine', 0.16, 80);
  }

  win() {
    if (!this.ctx || !this.enabled) return;
    const notes = [523, 659, 784, 1046, 1318];
    for (let i = 0; i < notes.length; i++) {
      setTimeout(() => this._tone(notes[i], 0.24, 'triangle', 0.28), i * 105);
    }
  }

  lose() {
    this._tone(340, 0.24, 'triangle', 0.2, 180);
  }
}
