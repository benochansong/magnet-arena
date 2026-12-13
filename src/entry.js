import { startCampaign } from './main.js';
import { startTraining } from './training/GameManager.ts';

import { chooseBattle } from './training/combat/CombatView.ts';
// Menus dispose their preview and audio on pagehide. Recreate them on a history restore.
window.addEventListener('pageshow', (e) => {
  if (e.persisted && document.body.classList.contains('command'))
    location.reload();
});
const mode = new URLSearchParams(location.search).get('mode');
import { setup, testLinks } from './training/progression/Setup.ts';
import { menu, lesson, moreTests } from './training/command/Menu.ts';
import { observe } from './training/command/Language.ts';
import { applyUI } from './training/command/Settings.ts';
import './training/command/command.css';
if (mode === 'lesson') lesson(startTraining);
else if (mode === 'boss') setup('campaign', startTraining, true);
else if (mode === 'campaign' || mode === 'endless') {
  setup(mode, startTraining);
} else if (mode === 'combat') {
  chooseBattle(startTraining);
  testLinks();
  moreTests();
} else if (mode === 'training') {
  startTraining();
} else if (mode === 'classic') startCampaign();
else menu(mode, startTraining);
if (mode !== 'classic') {
  applyUI();
  observe();
}
