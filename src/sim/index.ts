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
export * from './vec';
export * from './pilot';
export * from './foes';
export * from './fort';
export { KINDS, SQUADS } from '../data/foes';
export { FLAG, PARTS } from '../data/flagship';
export * from './moon';
export * from './glide';
export { HITS } from '../data/hits';
export * from './range';
export * from './shots';
export * from './arms';
export { ARMS } from '../data/arms';
export * from './melee';
export * from './voyage';
export * from './ruin';
