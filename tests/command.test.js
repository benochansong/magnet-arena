import test from 'node:test';
import assert from 'node:assert/strict';
import { Profile, awards } from '../src/training/command/Profile.ts';
import { Records } from '../src/training/progression/Records.ts';
import { SurvivalRun } from '../src/training/progression/SurvivalRun.ts';
test('101 102 107 profile migrates individually and finishes once', () => {
  const p = new Profile({
    lessons: [2, 3, 3, '9', false],
    done: ['bad'],
    n: { kills: -5, time: 5, collect: '12' },
  });
  assert.deepEqual(p.lessons, [2, 3]);
  assert.equal(p.get('kills'), 0);
  assert.equal(p.get('time'), 5);
  const rec = new Records();
  assert.deepEqual(p.unlock(rec), ['MAGNET APPRENTICE']);
  assert.equal(awards.length, 24);
  const r = new SurvivalRun({ mode: 'campaign', level: 'nightmare' });
  r.phase = 'VICTORY';
  Object.assign(r.stats, {
    kills: 7,
    bosses: 1,
    cleared: 25,
    heavy: 50,
    blocks: 105,
  });
  r.stats.bossWins[0] = 1;
  r.stats.assembled.fill(1);
  const list = p.finish(r, rec, false);
  assert.ok(
    list.includes('FIRST CONTACT') &&
      list.includes('MASTER OF MAGNETISM') &&
      list.includes('TITAN ENGINEER')
  );
  assert.deepEqual(p.finish(r, rec, false), []);
  assert.deepEqual(p.unlock(rec), []);
  assert.equal(p.get('kills'), 7);
  assert.equal(
    new Profile(JSON.parse(JSON.stringify(p))).done.length,
    p.done.length
  );
  assert.equal(new Profile({ version: 55 }).commit(), false);
});
test('101 102 ignore QA, developer tests and practice in all achievement ledgers', () => {
  const p = new Profile(),
    rec = new Records();
  for (const settings of [{ test: 65 }, { test: 56, practice: true }, {}]) {
    const r = new SurvivalRun({
      mode: 'campaign',
      level: 'normal',
      ...settings,
    });
    r.phase = 'VICTORY';
    r.stats.kills = 100;
    p.finish(r, rec, !settings.test);
  }
  assert.equal(p.done.length, 0);
  assert.equal(p.get('kills'), 0);
});
