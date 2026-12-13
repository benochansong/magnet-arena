import { ArenaManager } from './ArenaManager.ts';
import { PlayerController, type Command } from './PlayerController.ts';
import { MagnetSystem } from './MagnetSystem.ts';
import { CollisionSystem } from './CollisionSystem.ts';
import { config } from './GameConfig.ts';
import { CombatManager, type BattleOptions } from './combat/CombatManager.ts';
import { ShieldManager } from './shield/ShieldManager.ts';
import type { ShieldUpgrades } from './shield/ShieldConfig.ts';
import { BurstManager } from './burst/BurstManager.ts';
import type { BurstRules } from './burst/BurstConfig.ts';
import { DestructionManager } from './destruction/DestructionManager.ts';
import { layout } from './destruction/DestructionConfig.ts';
import { TitanAssembly } from './titan/TitanAssembly.ts';
import type { TitanRules } from './titan/AssemblyConfig.ts';
import type { SurvivalRun } from './progression/SurvivalRun.ts';
import { EvolutionEffects } from './evolution/Effects.ts';
import { sitesFor } from './world/Worlds.ts';
import { World } from './world/World.ts';
export class TrainingSession {
  evolution = new EvolutionEffects();
  run?: SurvivalRun;
  titan: TitanAssembly;
  environment?: DestructionManager;
  burst: BurstManager;
  shield: ShieldManager;
  arena: ArenaManager;
  player = new PlayerController();
  field = new MagnetSystem();
  collisions: CollisionSystem;
  time = 0;
  combat?: CombatManager;
  constructor(
    count?: number,
    options?: BattleOptions,
    upgrades?: ShieldUpgrades,
    burstRules?: Partial<BurstRules>,
    titanRules?: Partial<TitanRules>
  ) {
    const index = options?.scenario ?? -1;
    const dense = index >= 13;
    const number =
      count ??
      (dense
        ? options?.stress
          ? 160
          : index >= 25
            ? 64
            : [40, 60, 50, 60, 60, 80, 50, 40, 48, 60, 50, 64][index - 13]
        : 48);
    const world = options?.arenaIndex;
    const sites = world === undefined ? layout(index) : sitesFor(world);
    this.arena = new ArenaManager(number, !!options, dense, sites, world);
    this.burst = new BurstManager(this, burstRules);
    this.arena.physics.world.addBody(this.player.body);
    this.collisions = new CollisionSystem(this.arena);
    this.field.shield = this.shield = new ShieldManager(this, upgrades);
    if (sites.length)
      this.burst.environment = this.environment = new DestructionManager(
        this,
        sites
      );
    this.titan = new TitanAssembly(this, index, titanRules);
    if (options) this.combat = new CombatManager(this, options);
    if (world !== undefined) this.arena.zone = new World(this, world);
  }
  step(input: Command) {
    if (this.combat?.result) return;
    const dt = config.step;
    this.time += dt;
    this.collisions.time = this.time;
    this.arena.zone?.update(dt);
    this.run?.chief?.field();
    this.player.move(input, dt, this.arena, this.field, this.collisions);
    const fieldInput = this.titan.step(input, dt);
    this.field.update(fieldInput, this.player, this.arena, this.collisions, dt);
    this.burst.step(input, dt);
    this.combat?.before(dt);
    this.arena.moveTargets(this.time, dt);
    this.arena.zone?.forces(dt);
    this.arena.constrain();
    this.arena.physics.world.step(dt);
    if (this.shield.engaged)
      for (const m of this.field.held) {
        const speed = m.speed;
        if (speed > config.topSpeed)
          m.body.velocity.scale(config.topSpeed / speed, m.body.velocity);
      }
    this.titan.after();
    this.environment?.step(input);
    this.player.afterStep(this.arena, this.collisions);
    this.titan.weapon.landed();
    this.evolution.step(this);
    if (this.combat) {
      this.shield.collision.after();
      this.combat.after();
      if (this.combat.result) {
        this.titan.clear();
        this.shield.stop(this.player.hp <= 0);
        this.burst.clear();
      } else if (this.player.state === 'STAGGER') this.burst.cancel();
    } else this.arena.course.update(this.player.body.position, this.time);
  }
}
