import { Vec3 } from 'cannon-es';
import { TrainingSession } from '../TrainingSession.ts';
import type { Command } from '../PlayerController.ts';
import type { MetalObject } from '../MetalObject.ts';
import type { Enemy, Credit } from '../combat/Enemy.ts';
import { config } from '../GameConfig.ts';
import { levels, wavePlan, type Plan, type Settings } from './Campaign.ts';
import { WaveDirector } from './WaveDirector.ts';
import { Rewards } from './Stats.ts';

import { Evolution } from '../evolution/Evolution.ts';
import { apply } from '../evolution/Registry.ts';
import { lookup, ranks, type Choice } from '../evolution/Database.ts';
export type Phase =
  | 'UPGRADE_SELECTION'
  | 'STAGE_INTRO'
  | 'WAVE_PREPARE'
  | 'WAVE_ACTIVE'
  | 'MISSION_ACTIVE'
  | 'WAVE_CLEAR'
  | 'INTERMISSION'
  | 'STAGE_CLEAR'
  | 'BOSS_PREPARE'
  | 'VICTORY'
  | 'GAME_OVER';
const points = {
  scout: 100,
  striker: 200,
  gunner: 180,
  guard: 250,
  titan: 600,
  drone: 50,
};
import type { Boss, BossReport } from '../boss/Boss.ts';
export class SurvivalRun {
  chief?: Boss;
  reports: BossReport[] = [];
  readonly settings: Settings;
  plan: Plan;
  director: WaveDirector;
  session: TrainingSession;
  phase: Phase = 'STAGE_INTRO';
  paused = false;
  get state() {
    return this.paused ? 'PAUSED' : this.phase;
  }
  get active() {
    return this.phase === 'WAVE_ACTIVE' || this.phase === 'MISSION_ACTIVE';
  }
  get over() {
    return this.phase === 'VICTORY' || this.phase === 'GAME_OVER';
  }
  rewards = new Rewards();
  stats = this.rewards.stats;
  growth = new Evolution();
  get selecting() {
    return this.phase === 'UPGRADE_SELECTION';
  }
  choose(id: Choice, revision = this.growth.revision) {
    const g = this.growth,
      s = this.session,
      prior = g.mods;
    if (!this.selecting || !g.choose(id, revision)) return false;
    if (id === 'points') this.rewards.grant('reserve', 1000);
    else if (id === 'restore')
      s.player.hp = Math.min(g.mods.hp, s.player.hp + 30);
    else {
      const card = lookup[id],
        i = card.family;
      apply(s, g.mods);
      const link = g.mods.links.find((c) => !prior.links.includes(c));
      const rank =
        g.mods.focus[i] > prior.focus[i] ? ranks[g.mods.focus[i]] : '';
      this.notify(
        [card.name, rank, link?.id].filter(Boolean).join(' · '),
        ['common', 'rare', 'epic', 'evolve'][card.tier]
      );
      if (link) this.sounds.push('synergy');
      if (rank) this.sounds.push('master');
    }
    this.intermission();
    return true;
  }
  intermission() {
    this.phase = this.plan.boss ? 'STAGE_CLEAR' : 'INTERMISSION';
    this.timer = this.plan.boss ? 5 : this.plan.prep;
    if (this.plan.boss) this.sounds.push('stage');
  }
  get score() {
    return Math.round(this.stats.raw * levels[this.settings.level].score);
  }
  elapsed = 0;
  timer = 1;
  eventDone = false;
  eventAt = -10;
  final = false;
  alerted = false;
  core = new Vec3(0, 1, 3);
  coreHp = 300;
  marked = false;
  priority = false;
  jamUntil = 0;
  nextJam = 0;
  surge = 0;
  get jammed() {
    return this.jamUntil > this.stats.time;
  }
  notice = '';
  until = 0;
  sounds: string[] = [];
  cause = '';
  stock: { wave: number; id: number; mass: number; rain: boolean }[] = [];
  unique = new Set<number>();
  harvest = new Set<number>();
  stageStart = { kills: 0, score: 0, taken: 0, mass: 0, time: 0 };
  waveStart = { taken: 0, chain: 0, env: 0, score: 0 };
  reward = 0;
  bonus = false;
  supplied = 0;
  constructor(settings: Settings) {
    this.settings = Object.freeze({ ...settings });
    this.plan = wavePlan(
      settings.test ? (settings.start ?? 1) : 1,
      this.settings
    );
    if (settings.test) {
      this.growth.preset(
        [82, 83, 90].includes(settings.test) ? 53 : settings.test
      );
      if (settings.build === -1) {
        const preset = [
          'force',
          'capacity',
          'launch',
          'hp',
          'slots',
          'regen',
          'burst',
          'energy',
          'armor',
          'capacity',
          'depth',
          'speed',
          'charge',
          'titan',
          'durability',
          'hp',
          'launch',
          'aerial',
          'counter',
          'burst',
          'capacity',
          'slots',
          'energy',
          'radius',
        ] as const;
        for (const id of preset.slice(0, this.plan.n - 1))
          this.growth.grant(id);
      } else if (settings.build) this.growth.preset(44 + settings.build);
      for (const id of ['giant', 'dominion', 'apocalypse', 'fortress'])
        this.growth.unlocks.add(id);
    }
    this.session = this.createStage();
    if (!settings.test) this.timer = 2.7;
    this.director = new WaveDirector(this);
    this.rewards.start(this.plan.n);
  }
  createStage(old?: TrainingSession) {
    if (old) {
      old.arena.zone?.stop();
      old.titan.clear();
      old.shield.stop(true);
      old.burst.clear();
      old.environment?.dispose();
      old.arena.physics.dispose();
      old.combat!.damage.bots.clear();
      old.collisions.events.length = 0;
      old.run = undefined;
    }
    this.chief = undefined;
    const stage = this.plan.stage;
    const s = new TrainingSession(this.settings.test === 38 ? 4 : stage.count, {
      scenario: stage.layout,
      level: this.settings.level === 'nightmare' ? 'hard' : this.settings.level,
      progression: true,
      arenaIndex: stage.id - 1,
    });
    s.run = this;
    apply(s, this.growth.mods);
    s.titan.recommend = true;
    if (this.settings.test === 50) s.titan.index = 5;
    if (old) {
      s.player.hp = old.player.hp;
      s.field.energy = old.field.energy;
      s.field.heat = old.field.heat;
      s.titan.index = old.titan.index;
      s.field.attack = old.field.attack;
      s.burst.mode = old.burst.mode;
      for (const [name, until] of old.evolution.timers) {
        if (until > old.time)
          s.evolution.timers.set(name, s.time + until - old.time);
      }
    }
    this.stageStart = {
      kills: this.stats.kills,
      score: this.score,
      taken: this.stats.taken,
      mass: this.stats.mass,
      time: this.stats.time,
    };
    this.unique.clear();
    this.stock = [];
    return s;
  }
  notify(text: string, sound: string) {
    this.notice = text;
    this.until = this.stats.time + 2;
    if (this.sounds.length < 12) this.sounds.push(sound);
  }
  pause(value: boolean) {
    if (!this.over) this.paused = value;
  }
  prepare() {
    const c = this.session.combat!;
    c.enemies.length = 0;
    c.damage.bots.clear();
    c.damage.kills = 0;
    c.damage.combo = 0;
    c.damage.lastMode = -1;
    this.session.burst.chain.used.clear();
    this.rewards.start(this.plan.n);
    this.director = new WaveDirector(this);
    this.waveStart = {
      score: this.score,
      taken: this.stats.taken,
      chain: c.damage.chainHits,
      env: this.session.environment!.stats.kills,
    };
    this.phase = this.plan.boss ? 'BOSS_PREPARE' : 'WAVE_PREPARE';
    this.timer = this.plan.boss || this.settings.test ? 2 : 1.4;
    this.elapsed = 0;
    this.harvest.clear();
    this.coreHp = 300;
    const zone = this.session.arena.zone!;
    zone.bonus = 0;
    zone.hit = false;
    this.marked =
      this.priority =
      this.eventDone =
      this.final =
      this.alerted =
        false;
    this.eventAt = -10;
    this.notify(
      this.plan.boss ? 'BOSS INCOMING' : '',
      this.plan.boss ? 'elite' : 'start'
    );
  }
  private preview?: ReturnType<typeof wavePlan>;
  get next() {
    if (this.preview?.n !== this.plan.n + 1)
      this.preview = wavePlan(this.plan.n + 1, this.settings);
    return this.preview;
  }
  advance() {
    if (
      this.phase === 'STAGE_CLEAR' &&
      (this.plan.n === 25 || this.settings.challenge) &&
      this.settings.mode === 'campaign'
    ) {
      this.finish('VICTORY');
      return;
    }
    const stage = this.phase === 'STAGE_CLEAR';
    this.plan = this.next;
    if (stage) {
      this.session = this.createStage(this.session);
      this.phase = 'STAGE_INTRO';
      this.timer = this.settings.test ? 1 : 2.7;
      this.elapsed = 0;
      this.director = new WaveDirector(this);
    } else this.prepare();
  }
  skip() {
    if (!this.paused && this.phase === 'INTERMISSION') this.timer = 0;
  }
  get defend() {
    return (
      !this.plan.boss &&
      [1, 4].includes(this.plan.stage.id) &&
      this.plan.n % 5 === 4
    );
  }
  target(e: Enemy) {
    return this.active && this.coreHp > 0 && e.coreAttacker
      ? this.core
      : undefined;
  }
  damageCore(damage: number) {
    this.coreHp = Math.max(
      0,
      this.coreHp - Math.round(damage * this.plan.damage)
    );
  }
  attacked(e: Enemy) {
    this.director.lastAttack = this.session.time;
    if (
      e.traits.includes('DISRUPTOR') &&
      this.stats.time >= this.nextJam &&
      e.pos.distanceTo(this.session.player.body.position) < 14
    ) {
      this.jamUntil = this.stats.time + 2;
      this.nextJam = this.stats.time + 7;
      this.notify('DISRUPTOR · 인력 범위 −20%', 'elite');
    }
  }
  collected = new WeakSet<MetalObject>();
  collect(m: MetalObject) {
    if (!this.collected.has(m)) {
      this.stats.different++;
      this.collected.add(m);
    }
    const t = this.stats;
    t.collections++;
    if (this.active) this.harvest.add(m.id);
    if (!m.debris && m.sourceId === undefined) return;
    t.mass += m.mass;
    if (!this.unique.has(m.id)) {
      this.unique.add(m.id);
      t.unique++;
      t.uniqueMass += m.mass;
    }
  }
  defeated(e: Enemy, credit?: Credit, mass = 0) {
    const value = e.boss
      ? this.plan.stage.boss.points
      : points[e.kind] * (e.traits.length ? 2 : 1);
    const id = String(e.id);
    if (!this.active || !this.rewards.grant('kill-' + id, value)) return;
    this.stats.kills++;
    if (!e.boss)
      this.stats.units[
        ['scout', 'striker', 'gunner', 'guard', 'titan', 'drone'].indexOf(
          e.kind
        )
      ]++;
    if (credit && mass >= 25) this.stats.heavy++;
    if (credit && credit.mode >= 20 && credit.mode < 28)
      this.stats.weaponKills[credit.mode - 20]++;
    const world = this.session.arena.zone!,
      pos = this.session.player.body.position;
    if (credit && (world.active('증폭', pos) || world.active('저중력', pos)))
      world.bonus++;
    if (e.traits.includes('COMMANDER'))
      for (const ally of this.session.combat!.enemies) ally.commanded = false;
    if (credit && credit.mode >= 20) this.rewards.grant('titan-' + id, 75);
    if (e.boss) {
      this.stats.bosses++;
      this.stats.bossWins[this.plan.stage.id - 1]++;
      this.rewards.emit('onBossDefeated', this.plan.stage.boss.id);
    } else if (e.traits.length) {
      this.stats.elites++;
      this.rewards.emit('onEliteDefeated', id);
    }
    if (e.mark) {
      this.marked = true;
      this.priority = this.session.combat!.living + this.director.pending > 0;
      this.notify('표적 제거 · 잔여 부대 정리', 'missionClear');
    }
  }
  event() {
    const { event, total } = this.plan,
      s = this.session;
    if (
      !event ||
      this.eventDone ||
      (this.director.pending > Math.ceil(total * 0.65) &&
        event !== 'ELITE ALERT')
    )
      return;
    this.eventDone = true;
    this.eventAt = this.elapsed;
    if (event === 'ELITE ALERT') return;
    let suffix = '';
    if (event === 'METAL RAIN')
      suffix = ' · 금속 +' + this.director.supply(6, true);
    if (event === 'ENERGY SURGE') {
      this.surge = this.stats.time + 8;
      suffix = ' · 8초 에너지 회복';
    }
    if (event === 'STRUCTURE FAILURE') {
      const env = s.environment!,
        part = env.structures
          .find(
            (o) =>
              o.durability &&
              o.site.design.warning > 0 &&
              o.parts.some((p) => p.attached)
          )
          ?.parts.find((p) => p.attached);
      if (!part) return;
      env.strike({
        p: part,
        damage: 10000,
        dir: new Vec3(1, 0, 0),
        cause: event,
      });
    }
    if (event === 'EMERGENCY REINFORCEMENT')
      this.director.next = this.elapsed + 1.2;
    this.notify(event + suffix, 'reinforce');
  }
  finish(outcome: 'VICTORY' | 'GAME_OVER') {
    if (this.over) return;
    this.phase = outcome;
    this.sounds.push(outcome === 'VICTORY' ? 'win' : 'loss');
    const s = this.session;
    this.chief?.metals.release();
    s.titan.clear();
    s.shield.stop();
    s.field.cancel();
    s.field.release(s.time);
    s.burst.clear();
    this.director.warnings = [];
  }
  fail(reason: string) {
    this.cause = reason;
    this.finish('GAME_OVER');
  }
  clear() {
    if (!this.active) return;
    const s = this.session,
      c = s.combat!,
      p = this.plan,
      t = this.stats;
    if (
      c.living ||
      this.director.pending ||
      s.player.hp <= 0 ||
      (this.coreHp <= 0 && !this.defend) ||
      (p.mission === 1 && this.elapsed < p.limit) ||
      (p.mission === 3 && !this.marked) ||
      (p.boss &&
        p.stage.boss.clear === 'boss-and-support' &&
        !c.enemies.some((e) => e.boss && !e.alive))
    )
      return;
    if (s.arena.zone!.success()) {
      this.rewards.grant('arena', 400);
      this.notify('환경 목표 달성 +400', 'missionClear');
    }
    if (p.boss) s.arena.zone!.stop();
    this.phase = 'WAVE_CLEAR';
    this.timer = p.boss ? 1.6 : 1.1;
    t.cleared++;
    if (p.boss) t.stageScores[p.stage.id - 1] = this.score;
    for (const b of c.shots.pool) b.life = 0;
    s.burst.chain.pending = [];
    s.burst.waves = s.burst.waves.filter((w) => w.mode !== 5);
    this.director.warnings = [];
    this.jamUntil = this.surge = 0;
    this.bonus =
      p.mission !== 0 &&
      (p.mission === 4
        ? this.elapsed <= p.limit
        : p.mission === 5
          ? this.harvest.size >= 6
          : p.mission === 3
            ? this.priority
            : true);
    if (this.bonus) {
      t.missions++;
      this.rewards.grant('mission', 500);
      this.sounds.push('missionClear');
    }
    const base = this.waveStart;
    this.rewards.grant('clear', 250 + 25 * p.n);
    this.rewards.grant(
      'hp',
      s.player.hp * 2 + (base.taken === t.taken ? 300 : 0)
    );
    this.rewards.grant(
      'speed',
      Math.max(0, Math.floor(p.total * 4 + 12 - this.elapsed)) * 5
    );
    this.rewards.grant('chain', (c.damage.chainHits - base.chain) * 25);
    this.rewards.grant(
      'environment',
      (s.environment!.stats.kills - base.env) * 75
    );
    this.rewards.emit('onWaveClear', 'wave');
    if (p.boss) {
      this.rewards.grant('stage', 1500);
      this.rewards.emit('onStageClear', String(p.stage.id));
    }
    if (this.rewards.grant('maintenance', 0)) {
      s.player.hp = Math.min(
        s.field.mods.hp,
        s.player.hp + Math.round(s.field.mods.hp * 0.15)
      );
      s.field.energy = Math.min(s.field.mods.energy, s.field.energy + 25);
      s.field.heat = Math.max(0, s.field.heat - 35);
      this.supplied =
        !p.boss && this.director.usable() < 12
          ? this.director.supply(p.supply)
          : 0;
    }
    if (
      !this.settings.challenge &&
      (p.n !== 25 || this.settings.mode === 'endless')
    )
      this.rewards.emit('onUpgradeOpportunity', 'upgrade');
    this.reward = this.score - base.score;
    this.notify('WAVE CLEAR', 'clear');
  }
  step(input: Command) {
    if (this.paused || this.over || this.selecting) return;
    if (this.chief?.intro && this.chief.e.alive) {
      this.chief.tick(config.step);
      return;
    }
    if (this.settings.practice) {
      this.phase = 'WAVE_ACTIVE';
      this.session.player.hp = this.session.field.mods.hp;
      this.session.step(input);
      this.stats.time += config.step;
      return;
    }
    const s = this.session,
      dt = config.step,
      d = s.combat!.damage,
      t = this.stats;
    this.timer = Math.max(0, this.timer - dt);
    if (
      this.chief?.state === 'DYING' &&
      this.session.time - this.chief.deathAt > 1
    )
      this.chief.enter('DEAD', 0);
    if (this.phase === 'STAGE_CLEAR') {
      if (!this.timer) this.advance();
      return;
    }
    t.time += dt;
    const blocks = s.shield.blocks;
    const before = s.shield.perfects,
      burst = s.burst.casts,
      moving = s.player.state,
      online = s.titan.online,
      destroyed = s.environment!.stats.destroyed;
    s.step(input);
    t.blocks += s.shield.blocks - blocks;
    t.structures += s.environment!.stats.destroyed - destroyed;
    t.combo = Math.max(t.combo, d.peak);
    t.chain = Math.max(t.chain, s.burst.chain.best);
    if (s.shield.engaged) t.shieldTime += dt;
    if (s.shield.perfects > before) {
      t.perfect += s.shield.perfects - before;
      this.rewards.grant('perfect-' + t.perfect, 75);
    }
    if (s.field.firedAt === s.time) t.attacks[s.field.attack]++;
    if (
      moving !== s.player.state &&
      ['DODGE', 'REPEL_DASH', 'GRAPPLE', 'VAULT'].includes(s.player.state)
    )
      t.moves++;
    t.bursts += s.burst.casts - burst;
    if (s.titan.online) {
      if (!online) {
        t.assemblies++;
        t.assembled[s.titan.index]++;
      }
      t.weapons[s.titan.index] += dt;
    }
    // Release pull to regenerate even with metal in orbit.
    if (
      this.active &&
      !input.pull &&
      !s.shield.engaged &&
      !s.titan.active &&
      s.field.held.length &&
      !s.field.chargingHeavy &&
      s.time - s.field.firedAt > 0.45
    ) {
      s.field.energy = Math.min(
        s.field.mods.energy,
        s.field.energy +
          Math.min(30, s.field.mods.regen * s.field.recovery) * dt
      );
      s.field.heat = Math.max(
        0,
        s.field.heat - config.heatCool * s.field.cooling * dt
      );
    }
    if (this.surge > t.time)
      s.field.energy = Math.min(s.field.mods.energy, s.field.energy + 8 * dt);
    if (s.player.hp <= 0) this.fail('장갑 소진 · 전투 피해');
    else if (this.coreHp <= 0 && !this.defend)
      this.fail('아군 에너지 코어 파괴');
    else if (this.active) {
      this.elapsed += dt;
      if (
        this.plan.limit &&
        !this.alerted &&
        this.plan.limit - this.elapsed <= 5
      ) {
        this.alerted = true;
        this.notify('제한 시간 5초', 'timer');
      }
      this.event();
      this.director.tick();
      this.clear();
    } else if (!this.timer) {
      switch (this.phase) {
        case 'STAGE_INTRO':
          this.prepare();
          break;
        case 'WAVE_PREPARE':
        case 'BOSS_PREPARE':
          this.phase = this.plan.mission ? 'MISSION_ACTIVE' : 'WAVE_ACTIVE';
          this.notify('', this.plan.mission ? 'mission' : 'start');
          break;
        case 'WAVE_CLEAR':
          if (
            (this.settings.mode === 'endless' || this.plan.n < 25) &&
            !this.settings.challenge &&
            this.growth.open(this.plan.n)
          ) {
            this.phase = 'UPGRADE_SELECTION';
            this.sounds.push('choice');
          } else this.intermission();
          break;
        case 'INTERMISSION':
          this.advance();
          break;
      }
    }
    s.collisions.score = this.score;
  }
}
