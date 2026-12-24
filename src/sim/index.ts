/* 純邏輯的出口。遊戲裡用 Sim.xxx 取用；在沒有瀏覽器的環境（tests/sim.mjs）也能直接執行。 */
import { TYPES } from './galaxy';
import { PLANETS } from '../data/planets';
import { EVENTS } from '../data/events';

TYPES.push(...PLANETS);
export { PLANETS, EVENTS };
export * from './math';
export * from './galaxy';
export * from './crater';
export * from './pack';
export * from './damage';
export * from './events';
