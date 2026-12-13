import { ArenaManager } from './ArenaManager.ts';
import { PlayerController, type Command } from './PlayerController.ts';
import { MagnetSystem } from './MagnetSystem.ts';
import { CollisionSystem } from './CollisionSystem.ts';
import { config } from './GameConfig.ts';
import { CombatManager, type BattleOptions } from './combat/CombatManager.ts';
export class TrainingSession {
  arena: ArenaManager;
  player = new PlayerController();
  field = new MagnetSystem();
  collisions: CollisionSystem;
  time = 0;
  combat?: CombatManager;
  constructor(count = 48, options?: BattleOptions) {
    this.arena = new ArenaManager(count, !!options);
    this.arena.physics.world.addBody(this.player.body);
    this.collisions = new CollisionSystem(this.arena);
    if (options) this.combat = new CombatManager(this, options);
  }
  step(input: Command) {
    if (this.combat?.result) return;
    const dt = config.step;
    this.time += dt;
    this.collisions.time = this.time;
    this.player.move(input, dt, this.arena, this.field, this.collisions);
    this.field.update(input, this.player, this.arena, this.collisions, dt);
    this.combat?.before(dt);
    this.arena.moveTargets(this.time, dt);
    this.arena.constrain();
    this.arena.physics.world.step(dt);
    this.player.afterStep(this.arena, this.collisions);
    if (this.combat) this.combat.after();
    else this.arena.course.update(this.player.body.position, this.time);
  }
}
