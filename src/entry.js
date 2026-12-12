import { startCampaign } from './main.js';
import { startTraining } from './training/GameManager.ts';

if (new URLSearchParams(location.search).get('mode') === 'training') {
  startTraining();
} else {
  startCampaign();
}
