import { ArenaManager } from './ArenaManager.ts';
import { PlayerController, type Command } from './PlayerController.ts';
import { MagnetSystem } from './MagnetSystem.ts';
import { CollisionSystem } from './CollisionSystem.ts';
import { config } from './GameConfig.ts';
export class TrainingSession {
  arena: ArenaManager;
  player = new PlayerController();
  field = new MagnetSystem();
  collisions: CollisionSystem;
  time = 0;
  constructor(count = 48) {
    this.arena = new ArenaManager(count);
    this.arena.physics.world.addBody(this.player.body);
    this.collisions = new CollisionSystem(this.arena);
  }
  step(input: Command) {
    const dt = config.step;
    this.time += dt;
    this.collisions.time = this.time;
    this.player.move(input, dt, this.arena, this.field, this.collisions);
    this.field.update(input, this.player, this.arena, this.collisions, dt);
    this.arena.moveTargets(this.time, dt);
    this.arena.constrain();
    this.arena.physics.world.step(dt);
    this.player.afterStep(this.arena, this.collisions);
    this.arena.course.update(this.player.body.position, this.time);
  }
}
