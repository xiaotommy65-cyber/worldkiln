/* 所有事件。要加新的：在最後面加一筆，不必改任何引擎程式。
   能用的動作在 59-react.ts 的 ACTS：八種招牌反應（fault、fountain…），以及可以自由組合的
   crater 坑洞、wave 衝擊波、light 閃光、shake 震動、spark 火花、smoke 煙、rocks 落石、sound 音效。 */
import type { EventDef } from '../sim/events';

export const EVENTS: EventDef[] = [
  {
    id: 'terra.fault',
    when: 'damage',
    planets: ['terra'],
    tip: '地殼撐不住了，斷層一路裂開',
    steps: [{ do: 'fault' }],
  },
  {
    id: 'lava.fountain',
    when: 'damage',
    planets: ['lava'],
    tip: '岩漿庫被打穿，噴泉湧出來了',
    steps: [{ do: 'fountain' }],
  },
  { id: 'ice.shell', when: 'damage', planets: ['ice'], tip: '冰殼整片裂開了', steps: [{ do: 'shell' }] },
  { id: 'rock.rain', when: 'damage', planets: ['rock'], tip: '岩塊被拋上天，要砸回來了', steps: [{ do: 'rain' }] },
  { id: 'gas.storm', when: 'damage', planets: ['gas'], tip: '氣層被點燃，引發巨型雷暴', steps: [{ do: 'storm' }] },
  {
    id: 'ocean.surge',
    when: 'damage',
    planets: ['ocean'],
    tip: '巨浪來了，沿岸城市正被淹沒',
    steps: [{ do: 'surge' }],
  },
  {
    id: 'crystal.chime',
    when: 'damage',
    planets: ['crystal'],
    tip: '晶脈產生共鳴，連鎖碎裂',
    steps: [{ do: 'chime' }],
  },
  {
    id: 'metro.blackout',
    when: 'damage',
    planets: ['metro'],
    tip: '電網過載，城市一座接一座爆炸',
    steps: [{ do: 'blackout' }],
  },
];
