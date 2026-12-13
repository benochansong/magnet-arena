import test from 'node:test';
import assert from 'node:assert/strict';
import { ImpactClock, weight } from '../src/training/visual/Impact.ts';
import { SurvivalRun } from '../src/training/progression/SurvivalRun.ts';
import { scenarios, starts } from '../src/training/progression/Campaign.ts';
test('weighted impacts share one stop and 8 seconds between slow motion', () => {
  const a = new ImpactClock();
  assert.deepEqual(
    [1, 4, 25, 100].map((mass) => weight({ type: 'impact', mass, speed: 16 })),
    [0, 1, 2, 3]
  );
  a.hit({ type: 'break', boss: true });
  assert.equal(a.delta(0.05), 0);
  a.hit({ type: 'break', boss: true });
  assert.ok(a.delta(0.06) > 0);
  a.delta(0.5);
  a.hit({ type: 'overdrive' });
  assert.equal(a.slow, 0);
  a.delta(8);
  a.hit({ type: 'overdrive' });
  assert.ok(a.slow > 0);
  assert.equal(a.delta(0.1, false), 0.1);
  a.reset();
  assert.equal(a.freeze + a.slow, 0);
});
test('visual drills have defined maps and no official runs', () => {
  for (let test = 77; test <= 91; test++) {
    const r = new SurvivalRun({
      test,
      mode: 'campaign',
      level: 'normal',
      start: starts[test - 34],
    });
    assert.ok(scenarios[test - 34] && starts[test - 34]);
    assert.equal(r.settings.test, test);
    assert.ok(r.session.environment.audit());
  }
});
