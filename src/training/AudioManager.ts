import { weight } from './visual/Impact.ts';
export const groups = [
  'music',
  'ambience',
  'player',
  'enemy',
  'impact',
  'environment',
  'boss',
  'ui',
] as const;
export type Channel = (typeof groups)[number];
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
  buses = new Map<Channel, GainNode>();
  levels: Record<Channel, number> = {
    music: 0.72,
    ambience: 0.6,
    player: 1,
    enemy: 0.9,
    impact: 0.9,
    environment: 0.85,
    boss: 1,
    ui: 0.85,
  };
  stage = 0;
  mode = 0;
  noise?: AudioBuffer;
  cycle = 0;
  mix() {
    if (!this.ctx) return;
    for (const [key, b] of this.buses) {
      b.gain.cancelScheduledValues(this.ctx.currentTime);
      b.gain.setTargetAtTime(this.levels[key], this.ctx.currentTime, 0.035);
    }
  }
  clear(key: Channel) {
    if (!this.ctx) return;
    const old = this.buses.get(key)!;
    old.gain.cancelScheduledValues(this.ctx.currentTime);
    old.gain.setTargetAtTime(0, this.ctx.currentTime, 0.014);
    setTimeout(() => old.disconnect(), 95);
    const bus = this.ctx.createGain();
    bus.gain.value = this.levels[key];
    bus.connect(this.master!);
    this.buses.set(key, bus);
  }
  scene(n: number) {
    this.stage = n;
    this.beat = 0;
    this.bar = 0;
    this.lastPlayed.clear();
    for (const src of this.transients) {
      src.stop();
      src.onended?.call(src, new Event('ended'));
    }
    for (const key of groups) this.clear(key);
    if (this.ctx)
      for (const gain of [this.hum!, this.wind!, this.ringGain!]) {
        gain.disconnect();
        gain.gain.cancelScheduledValues(this.ctx.currentTime);
        gain.gain.value = 0;
        gain.connect(this.buses.get('player')!);
      }
  }
  transients = new Set<AudioScheduledSourceNode>();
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
  note(
    hz: number,
    duration: number,
    volume: number,
    delay = 0,
    bus: Channel = 'ui',
    pan = 0
  ) {
    const c = this.ctx;
    if (
      !c ||
      c.state !== 'running' ||
      this.muted ||
      this.voices >= (bus === 'boss' ? 24 : 16)
    )
      return;
    this.voices++;
    const osc = c.createOscillator(),
      gain = c.createGain(),
      t = c.currentTime + delay;
    osc.type = bus === 'music' && hz < 100 ? 'sine' : 'triangle';
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    const stereo = c.createStereoPanner();
    stereo.pan.value = pan;
    osc.connect(gain).connect(stereo).connect(this.buses.get(bus)!);
    osc.start(t);
    osc.stop(t + duration + 0.01);
    this.transients.add(osc);
    osc.onended = () => {
      osc.onended = null;
      this.transients.delete(osc);
      osc.disconnect();
      gain.disconnect();
      stereo.disconnect();
      this.voices--;
    };
  }
  ambience(i: number, pan = 0) {
    const hz = [55, 73, 220, 98, 46][i];
    this.note(hz, 1.95, 0.04, 0, 'ambience', pan);
    this.note(hz * 2.01, 0.78, 0.023, 0.38, 'ambience', -pan);
    for (let j = 0; j < 3; j++)
      this.note(
        hz * [2.48, 1.31, 3, 4.86, 1.5][i],
        i === 2 ? 0.61 : 0.094,
        0.028,
        0.22 * j,
        'ambience',
        pan
      );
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
    if (theme !== this.theme) {
      this.clear('music');
      this.bar = 0;
    }
    const [base, rate, layers] = styles[theme] ?? styles.PREPARATION;
    const root = base * [1, 0.89, 1.34, 1.12, 0.75][this.stage],
      period = rate * [1, 1.08, 0.94, 0.85, 0.97][this.stage];
    this.theme = theme;
    this.beat = c.currentTime + period;
    const i = this.bar++ % 16;
    const seq = [
      [0, 0, 7, 0, 3, 0, 7, 10],
      [0, 0, 1, 0, 0, 6, 5, 1],
      [0, 7, 12, 14, 3, 10, 7, 14],
      [0, 12, 7, 0, 5, 12, 3, 10],
      [0, 3, 0, 7, 0, 8, 7, 3],
    ][this.stage];
    const note = root * 2 ** (seq[i % 8] / 12);
    this.note(note, period * 1.8, 0.069, 0, 'music');
    if (i % 4 === 0)
      this.note(root * (i === 8 ? 3 : 2), period * 4, 0.032, 0, 'music', 0.32);
    if (layers >= 2 && i % 2 === 0) this.note(52, 0.16, 0.16, 0, 'music');
    if (layers >= 3)
      this.note(note * 3, 0.086, 0.038, 0.045, 'music', i % 2 ? -0.38 : 0.38);
    if (layers === 4 || theme === 'VICTORY')
      this.note(
        note * (i % 3 ? 4 : 6),
        period * 1.35,
        0.045,
        period * 0.5,
        'music'
      );
  }
  async unlock() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -10;
      limiter.ratio.value = 6;
      this.master.connect(limiter).connect(this.ctx.destination);
      for (const key of groups) {
        const bus = this.ctx.createGain();
        bus.connect(this.master);
        this.buses.set(key, bus);
      }
      this.mix();
      this.noise = this.ctx.createBuffer(
        1,
        Math.ceil(this.ctx.sampleRate * 0.4),
        this.ctx.sampleRate
      );
      const samples = this.noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++)
        samples[i] = Math.random() * 2 - 1;

      this.field = this.ctx.createOscillator();
      this.field.type = 'triangle';
      this.field.frequency.value = 110;
      this.hum = this.ctx.createGain();
      this.hum.gain.value = 0;
      this.field.connect(this.hum).connect(this.buses.get('player')!);
      this.field.start();
      this.wind = this.ctx.createGain();
      this.wind.gain.value = 0;
      this.air = this.ctx.createOscillator();
      this.air.type = 'triangle';
      this.air.connect(this.wind).connect(this.buses.get('player')!);
      this.air.start();
      this.ring = this.ctx.createOscillator();
      this.ring.type = 'triangle';
      this.ringGain = this.ctx.createGain();
      this.ringGain.gain.value = 0;
      this.ring.connect(this.ringGain).connect(this.buses.get('player')!);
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
    const field = shield?.session.field;
    if (field) this.mode = field.attack;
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
          : (field?.chargingHeavy
              ? 72
              : [110, 245, 151][field?.pullMode ?? 0]) +
            charge * 150,
      t,
      0.07
    );
  }
  private lastDuck = -1;
  play(e: Cue, listener?: { x: number; z: number }) {
    const alarm = ['warning', 'charge', 'overheat', 'perfect'].includes(e.type);
    if (
      this.ctx?.state !== 'running' ||
      this.muted ||
      this.voices >= (alarm ? 24 : 18)
    )
      return;
    const c = this.ctx,
      t = c.currentTime;
    if (e.type === 'impact' && t - this.last < 0.08) return;
    if (e.type === 'impact') this.last = t;
    const key =
      e.type === 'structure' || e.type === 'titan'
        ? (e.label ?? e.type)
        : e.type;
    if (t - (this.lastPlayed.get(key) ?? -1) < 0.075) return;
    if (alarm && t - this.lastDuck > 0.12) {
      const gain = this.buses.get('music')?.gain;
      if (gain) {
        gain.cancelScheduledValues(t);
        gain.setTargetAtTime(this.levels.music * 0.52, t, 0.018);
        gain.setTargetAtTime(this.levels.music, t + 0.23, 0.13);
        this.lastDuck = t;
      }
    }
    this.voices++;
    const o = c.createOscillator(),
      g = c.createGain(),
      heavy = (e.mass ?? 1) > 24;
    this.lastPlayed.set(key, t);
    const w = weight(e);
    const pitch =
      (e.type === 'impact'
        ? [1190, 483, 184, 83][w]
        : e.type === 'shot'
          ? [527, 823, 267, 101, 198][this.mode]
          : undefined) ??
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
    o.frequency.setValueAtTime(
      pitch * (1 + 0.039 * Math.sin(++this.cycle * 4.4)),
      t
    );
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
        : e.type === 'impact'
          ? 0.055 + 0.039 * w
          : blast
            ? 0.22 * this.gainScale
            : tones[e.type]
              ? 0.1
              : 0.18) /
        (1 + Math.hypot(dx, dz) * 0.09),
      t
    );
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    const bus: Channel = e.boss
      ? 'boss'
      : e.type === 'structure'
        ? 'environment'
        : [
              'spawn',
              'charge',
              'rush',
              'bolt',
              'stomp',
              'slam',
              'drone',
              'scout',
            ].includes(e.type)
          ? 'enemy'
          : ['impact', 'hit', 'critical', 'destroy', 'break'].includes(e.type)
            ? 'impact'
            : 'player';
    o.connect(g).connect(pan).connect(this.buses.get(bus)!);
    if (
      (bus === 'impact' ||
        bus === 'environment' ||
        blast ||
        e.type === 'titan' ||
        e.type === 'perfect') &&
      this.voices < 17
    ) {
      const src = c.createBufferSource(),
        filter = c.createBiquadFilter(),
        amp = c.createGain();
      src.buffer = this.noise!;
      filter.type = 'bandpass';
      filter.frequency.value = [5900, 3400, 1850, 860][w];
      amp.gain.setValueAtTime(0.19 + w * 0.042, t);
      amp.gain.exponentialRampToValueAtTime(
        0.0001,
        t + Math.min(0.38, duration)
      );
      src.connect(filter).connect(amp).connect(g);
      this.voices++;
      this.transients.add(src);
      src.onended = () => {
        src.onended = null;
        this.transients.delete(src);
        this.voices--;
        src.disconnect();
        filter.disconnect();
        amp.disconnect();
      };
      src.start(t);
      src.stop(t + duration);
      this.note(
        blast ? 46 : [1250, 572, 115, 62][w],
        0.12 + w * 0.12,
        (0.03 + w * 0.027) / (1 + Math.hypot(dx, dz) * 0.102),
        0.018,
        bus,
        pan.pan.value
      );
    }
    o.start();
    o.stop(t + duration);
    this.transients.add(o);
    o.onended = () => {
      o.onended = null;
      this.transients.delete(o);
      this.voices--;
      o.disconnect();
      g.disconnect();
      pan.disconnect();
    };
  }
}
