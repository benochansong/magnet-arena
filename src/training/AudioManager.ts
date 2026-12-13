import type { Cue } from './CollisionSystem.ts';
import type { ShieldManager } from './shield/ShieldManager.ts';
import { limits } from './destruction/DestructionConfig.ts';
import { plans } from './titan/AssemblyConfig.ts';
const industrial: Record<string, number> = {
  ...Object.fromEntries(plans.map((plan) => [plan.name, plan.sound])),
  assemble: 402,
  bind: 848,
  online: 1170,
  armorBreak: 106,
  dismantle: 332,
  railImpact: 162,
  titanHit: 91,
  footfall: 59,
  slamWave: 51,
  windUp: 708,
  rolling: 83,
  salvage: 390,
  fracture: 547,
  dent: 196,
  grind: 329,
  collapseWarning: 774,
  joint: 295,
  doorBreak: 119,
  'ARENA BREAKER': 58,
  girderDrop: 83,
  containerHit: 114,
  machineBreak: 155,
  arc: 1550,
  'METAL TEARING': 615,
  scrapDrop: 464,
  'CHAIN DESTRUCTION': 392,
  'STRUCTURE BREAK': 221,
  'TOTAL DESTRUCTION': 48,
};
const tones: Partial<Record<Cue['type'], number>> = {
  pulse: 122,
  cone: 202,
  vortex: 318,
  implode: 91,
  overdrive: 74,
  burstCharge: 540,
  full: 1050,
  core: 113,
  fuse: 827,
  cascade: 960,
  discharge: 140,
  perfectBurst: 1260,
  scatter: 415,
  invalid: 120,
  form: 340,
  place: 740,
  block: 860,
  brace: 88,
  damage: 250,
  shatter: 138,
  collapse: 60,
  rebuild: 640,
  perfect: 1280,
  primed: 1050,
  counter: 176,
  disengage: 190,
  shortage: 175,
  tether: 520,
  boost: 134,
  jump: 275,
  land: 95,
  bump: 82,
  ready: 840,
  denied: 164,
  step: 182,
  run: 226,
  spawn: 385,
  charge: 690,
  rush: 100,
  bolt: 870,
  shield: 453,
  stomp: 75,
  slam: 57,
  drone: 235,
  scout: 164,
  wound: 93,
  break: 310,
  critical: 1020,
  destroy: 78,
  combo: 930,
  win: 540,
  loss: 125,
  warning: 435,
};
export class AudioManager {
  voices = 0;
  gainScale = 1;
  ring?: OscillatorNode;
  ringGain?: GainNode;
  wind?: GainNode;
  air?: OscillatorNode;
  lastPlayed = new Map<string, number>();
  ctx?: AudioContext;
  master?: GainNode;
  hum?: GainNode;
  field?: OscillatorNode;
  volume = 0.32;
  muted = false;
  last = -1;
  beat = 0;
  bar = 0;
  theme = 'MENU';
  note(hz: number, duration: number, volume: number, delay = 0) {
    const c = this.ctx;
    if (!c || c.state !== 'running' || this.muted || this.voices >= 18) return;
    this.voices++;
    const osc = c.createOscillator(),
      gain = c.createGain(),
      t = c.currentTime + delay;
    osc.type = 'triangle';
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain).connect(this.master!);
    osc.start(t);
    osc.stop(t + duration + 0.01);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
      this.voices--;
    };
  }
  ambience(i: number) {
    const hz = [55, 73, 220, 98, 46][i];
    this.note(hz, 1.95, 0.035);
    this.note(hz * 2, 0.7, 0.023, 0.38);
    if (i === 0 || i === 1)
      for (let j = 0; j < 3; j++)
        this.note(135 + i * 78, 0.09, 0.025, 0.26 * j);
    if (i === 2) this.note(660, 0.38, 0.018, 0.89);
    if (i === 3) this.note(99, 0.9, 0.025, 0.11);
    if (i === 4) this.note(69, 1.6, 0.025, 0.7);
  }
  signal(name: string) {
    const pitches: Record<string, number[]> = {
      choice: [294, 440, 588],
      common: [330, 494],
      rare: [330, 494, 660],
      epic: [392, 587, 784, 988],
      legend: [440, 659, 880, 1320],
      reroll: [523, 392, 523],
      synergy: [392, 494, 659],
      master: [523, 659, 784, 1047],
      evolve: [330, 440, 659, 880, 1320],
      unlock: [587, 740, 880, 1175],
      giant: [82, 164, 247],
      awaken: [110, 220, 440],
      start: [220, 440],
      elite: [146, 155, 146],
      mission: [330, 494],
      reinforce: [180, 180],
      timer: [740, 740],
      missionClear: [392, 494],
      clear: [294, 440, 587],
      stage: [392, 494, 587, 784],
      record: [880, 1175],
      win: [330, 392, 494, 660, 784],
      loss: [196, 165, 123, 82],
    };
    pitches[name]?.forEach((p, i) => this.note(p, 0.32, 0.14, i * 0.115));
  }
  music(theme: string) {
    const c = this.ctx;
    if (!c || this.muted || (c.currentTime < this.beat && theme === this.theme))
      return;
    const styles: Record<string, number[]> = {
      MENU: [110, 0.72, 1],
      PREPARATION: [82, 0.48, 1],
      WAVE_START: [98, 0.29, 2],
      NORMAL_COMBAT: [73, 0.26, 2],
      INTENSE_COMBAT: [73, 0.19, 3],
      ELITE_COMBAT: [65, 0.21, 3],
      BOSS_COMBAT: [55, 0.165, 4],
      BOSS_RAGE: [61, 0.152, 4],
      ASCENSION: [46, 0.136, 4],
      INTERMISSION: [110, 0.54, 1],
      VICTORY: [147, 0.37, 2],
      GAME_OVER: [65, 0.67, 1],
    };
    const [root, period, layers] = styles[theme];
    this.theme = theme;
    this.beat = c.currentTime + period;
    const i = this.bar++ % 8;
    this.note(
      root * [1, 1, 1.5, 1, 1.19, 1, 1.5, 1.78][i],
      period * 1.6,
      0.055
    );
    if (layers >= 2 && i % 2 === 0) this.note(root * 0.5, 0.18, 0.12);
    if (layers >= 3) this.note(root * (i % 3 ? 3 : 4), 0.09, 0.024, 0.07);
    if (layers >= 4 && i % 4 === 3) this.note(root * 2.12, 0.33, 0.065);
  }
  async unlock() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -10;
      limiter.ratio.value = 6;
      this.master.connect(limiter).connect(this.ctx.destination);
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
      this.wind = this.ctx.createGain();
      this.wind.gain.value = 0;
      this.air = this.ctx.createOscillator();
      this.air.type = 'triangle';
      this.air.connect(this.wind).connect(this.master);
      this.air.start();
      this.ring = this.ctx.createOscillator();
      this.ring.type = 'triangle';
      this.ringGain = this.ctx.createGain();
      this.ringGain.gain.value = 0;
      this.ring.connect(this.ringGain).connect(this.master);
      this.ring.start();
    }
    await this.ctx.resume();
    this.update(false);
  }
  update(
    pull: boolean,
    charge = 0,
    speed = 0,
    airborne = false,
    shield?: ShieldManager
  ) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.ringGain!.gain.setTargetAtTime(shield?.engaged ? 0.048 : 0, t, 0.055);
    if (shield?.engaged)
      this.ring!.frequency.setTargetAtTime(
        73 +
          shield.spec.rpmDeg * 0.58 -
          shield.session.field.mass * 0.26 +
          (shield.ready ? 105 : 0),
        t,
        0.08
      );
    this.wind!.gain.setTargetAtTime(
      Math.max(0, speed - 8) * 0.003 + (airborne ? 0.02 : 0),
      t,
      0.08
    );
    this.air!.frequency.setTargetAtTime(65 + speed * 6, t, 0.06);
    this.master!.gain.setTargetAtTime(this.muted ? 0 : this.volume, t, 0.03);
    const burst = shield?.session.burst;
    const spin = burst?.vortex;
    const level = burst?.charging ? burst.level : 0;
    this.gainScale = burst?.rules.volume ?? 1;
    this.hum!.gain.setTargetAtTime(
      spin
        ? 0.08
        : level
          ? 0.06 + level * 0.06
          : pull
            ? 0.09 + charge * 0.05
            : 0,
      t,
      0.06
    );
    this.field!.frequency.setTargetAtTime(
      spin
        ? 190 + Math.sin(t * 16) * 60
        : level
          ? 150 + level * 470
          : 110 + charge * 150,
      t,
      0.07
    );
  }
  play(e: Cue, listener?: { x: number; z: number }) {
    if (this.ctx?.state !== 'running' || this.voices >= 18) return;
    const c = this.ctx,
      t = c.currentTime;
    if (e.type === 'impact' && t - this.last < 0.08) return;
    if (e.type === 'impact') this.last = t;
    const key =
      e.type === 'structure' || e.type === 'titan'
        ? (e.label ?? e.type)
        : e.type;
    if (t - (this.lastPlayed.get(key) ?? -1) < 0.075) return;
    this.voices++;
    const o = c.createOscillator(),
      g = c.createGain(),
      heavy = (e.mass ?? 1) > 24;
    this.lastPlayed.set(key, t);
    const pitch =
      industrial[key] ??
      tones[e.type] ??
      (e.type === 'overheat'
        ? 220
        : e.type === 'empty'
          ? 630
          : e.type === 'hit'
            ? heavy
              ? 230
              : 490
            : e.type === 'shot'
              ? (heavy ? 135 : 340) / (e.strength ?? 1)
              : 760);
    const blast = [
      'pulse',
      'cone',
      'discharge',
      'overdrive',
      'core',
      'implode',
    ].includes(e.type);
    const duration =
      key === 'collapseWarning' || key === 'ARENA BREAKER'
        ? 0.52
        : blast
          ? 0.42
          : e.type === 'perfect' || e.type === 'counter' || e.type === 'primed'
            ? 0.33
            : heavy
              ? 0.23
              : 0.12;
    o.type =
      e.type === 'empty'
        ? 'square'
        : key === 'grind' || key === 'arc'
          ? 'sawtooth'
          : 'triangle';
    o.frequency.setValueAtTime(pitch, t);
    o.frequency.exponentialRampToValueAtTime(
      pitch *
        (key === 'collapseWarning' ||
        key === 'METAL TEARING' ||
        e.type === 'tether' ||
        e.type === 'jump' ||
        e.type === 'primed' ||
        e.type === 'form'
          ? 1.8
          : 0.24),
      t + duration
    );
    const dx = e.x - (listener?.x ?? e.x),
      dz = e.z - (listener?.z ?? e.z);
    const pan = c.createStereoPanner();
    pan.pan.value = Math.max(-1, Math.min(1, dx / 16));
    g.gain.setValueAtTime(
      (e.type === 'structure'
        ? limits.sound *
          Math.min(
            0.25,
            (0.055 + Math.sqrt(e.mass ?? 1) * 0.014) * (e.strength ?? 1)
          )
        : blast
          ? 0.22 * this.gainScale
          : tones[e.type]
            ? 0.1
            : 0.18) /
        (1 + Math.hypot(dx, dz) * 0.09),
      t
    );
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    o.connect(g).connect(pan).connect(this.master!);
    o.start();
    o.stop(t + duration);
    o.onended = () => {
      this.voices--;
      o.disconnect();
      g.disconnect();
      pan.disconnect();
    };
  }
}
