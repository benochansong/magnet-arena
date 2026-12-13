import { startCampaign } from './main.js';
import { startTraining } from './training/GameManager.ts';

import { chooseBattle } from './training/combat/CombatView.ts';
const mode = new URLSearchParams(location.search).get('mode');
import { setup, testLinks } from './training/progression/Setup.ts';
import { codex } from './training/evolution/EvolutionView.ts';
if(mode==='codex')codex();
else if(mode==='boss')setup('campaign',startTraining,true);
else if (mode === 'campaign' || mode === 'endless') {
  setup(mode,startTraining);
} else if (mode === 'combat') {
  chooseBattle(startTraining);
  testLinks();
} else if (mode === 'training') {
  startTraining();
} else {
  startCampaign();
}
