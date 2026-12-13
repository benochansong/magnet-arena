// Headless balance probe. Only issues ordinary input commands.
import { SurvivalRun } from '../src/training/progression/SurvivalRun.ts';
const r = new SurvivalRun({
  level: process.argv[2] || 'normal',
  mode: 'campaign',
});
import { seeded } from '../src/training/evolution/Evolution.ts';
r.growth.rng = seeded(2026);
let lastWave = 0;
for (let i = 0; i < 120 * 2100 && !r.over; i++) {
  if (r.selecting)
    r.choose(
      r.growth.offers.find((id) =>
        ['regen', 'energy', 'hp', 'launch', 'aerial', 'infinite'].includes(id)
      ) ?? r.growth.offers[0]
    );
  const s = r.session,
    f = s.field,
    p = s.player.body.position;
  if (lastWave !== r.plan.n) {
    console.log(
      'wave',
      r.plan.n,
      Math.round(r.stats.time),
      'sec',
      s.player.hp,
      'HP',
      r.stats.kills,
      'kills'
    );
    lastWave = r.plan.n;
  }
  const nearest = s.combat.enemies
    .filter((e) => e.alive)
    .sort((a, b) => a.pos.distanceTo(p) - b.pos.distanceTo(p))[0];
  const d = nearest?.pos.distanceTo(p) ?? 99;
  const aim = nearest?.pos.clone() ?? { x: 0, y: 1, z: 0 };
  if (nearest) {
    aim.addScaledVector(Math.min(0.25, d / 34), nearest.body.velocity, aim);
    aim.y = nearest.pos.y;
  }
  const t = r.stats.time,
    a = t * 0.85,
    moving = r.active;
  const mx = moving ? Math.cos(a) * 9 - p.x : 0,
    mz = moving ? Math.sin(a) * 9 - p.z : 0;
  const len = Math.max(1, Math.hypot(mx, mz));
  const pull = f.held.length < 6 && f.energy > 22 && i % 120 < 60;
  const titan = s.titan;
  const repel = titan.online
    ? d < 7
    : d < 15 && f.held.length && f.energy >= 8 && !f.cooldown && i % 10 === 0;
  const q = !titan.active && !s.burst.cooldown && f.energy >= 60 && d < 13;
  r.step({
    mx: mx / len,
    mz: mz / len,
    sprint: true,
    pull: pull && !q,
    aim,
    repel: repel && !q,
    attack: 0,
    burstStart: q,
    burstEnd: s.burst.level >= 0.99 || !q,
  });
  s.collisions.events.length = 0;
}
console.log(r.state, r.cause, r.plan.n, r.stats);
