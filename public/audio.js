export class AudioFX {
  constructor() { this.ctx = null; this.enabled = true; this.volume = 0.45; }
  init() { if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)(); if (this.ctx.state === 'suspended') this.ctx.resume(); }
  tone(freq, duration=0.12, type='sine', gain=0.15) { if (!this.enabled) return; this.init(); const o=this.ctx.createOscillator(), g=this.ctx.createGain(); o.type=type; o.frequency.value=freq; g.gain.setValueAtTime(gain*this.volume,this.ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001,this.ctx.currentTime+duration); o.connect(g).connect(this.ctx.destination); o.start(); o.stop(this.ctx.currentTime+duration); }
  roll() { this.tone(95,0.4,'sawtooth',0.05); }
  hit(strength=0.5) { this.tone(110+strength*90,0.25,'triangle',0.2); this.tone(360+strength*160,0.12,'square',0.06); }
  result(kind) { this.tone(kind==='strike'?660:kind==='spare'?520:330,0.35,'sine',0.18); }
  click() { this.tone(440,0.06,'sine',0.04); }
}
