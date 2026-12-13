import { startCampaign } from './main.js';
import { startTraining } from './training/GameManager.ts';

import { chooseBattle } from './training/combat/CombatView.ts';
const mode = new URLSearchParams(location.search).get('mode');
if (mode === 'combat') {
  chooseBattle(startTraining);
} else if (mode === 'training') {
  startTraining();
} else {
  startCampaign();
}
