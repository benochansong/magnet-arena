import type { Cue } from './CollisionSystem.ts';
export class AudioManager {
  ctx?: AudioContext;
  master?: GainNode;
  hum?: GainNode;
  field?: OscillatorNode;
  volume = 0.32;
  muted = false;
  last = -1;
  async unlock() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      const ambient = this.ctx.createOscillator(),
        gain = this.ctx.createGain();
      gain.gain.value = 0.025;
      ambient.frequency.value = 48;
      ambient.connect(gain).connect(this.master);
      ambient.start();
      this.field = this.ctx.createOscillator();
      this.field.type = 'triangle';
      this.field.frequency.value = 110;
      this.hum = this.ctx.createGain();
      this.hum.gain.value = 0;
      this.field.connect(this.hum).connect(this.master);
      this.field.start();
    }
    await this.ctx.resume();
    this.update(false);
  }
  update(pull: boolean, charge = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master!.gain.setTargetAtTime(this.muted ? 0 : this.volume, t, 0.03);
    this.hum!.gain.setTargetAtTime(pull ? 0.09 + charge * 0.05 : 0, t, 0.06);
    this.field!.frequency.setTargetAtTime(110 + charge * 150, t, 0.07);
  }
  play(e: Cue) {
    if (this.ctx?.state !== 'running') return;
    const c = this.ctx,
      t = c.currentTime;
    if (e.type === 'impact' && t - this.last < 0.08) return;
    if (e.type === 'impact') this.last = t;
    const o = c.createOscillator(),
      g = c.createGain(),
      heavy = (e.mass ?? 1) > 24;
    const pitch =
      e.type === 'overheat'
        ? 220
        : e.type === 'empty'
          ? 630
          : e.type === 'hit'
            ? heavy
              ? 230
              : 490
            : e.type === 'shot'
              ? (heavy ? 135 : 340) / (e.strength ?? 1)
              : 760;
    const duration = heavy ? 0.23 : 0.12;
    o.type = e.type === 'empty' ? 'square' : 'triangle';
    o.frequency.setValueAtTime(pitch, t);
    o.frequency.exponentialRampToValueAtTime(pitch * 0.24, t + duration);
    g.gain.setValueAtTime(0.21, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    o.connect(g).connect(this.master!);
    o.start();
    o.stop(t + duration);
    o.onended = () => {
      o.disconnect();
      g.disconnect();
    };
  }
}
