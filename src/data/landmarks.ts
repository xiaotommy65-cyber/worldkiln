import type { Landmark } from '../sim/landmark';

/* 地標星系：疊在一般生成結果上面，只改這裡寫到的地方，其他恆星與行星一顆都不會變。
   star 是既有恆星的編號（尺度層:格子:格子:格子:第幾顆）；planets 的鍵是由內往外第幾顆（從 0 起）。
   type 是星球 id。玩家打過的星球維持當時的型態。欄位說明在 src/sim/landmark.ts。 */
export const LANDMARKS: Landmark[] = [
  {
    // 最近的一處，四種怪星都在；恆星與行星的名字照原本生成的，沒有改
    id: 'four',
    star: '0:-1223:2:1492:8',
    name: '紺-2817',
    note: '一個恆星系裡擠了四種怪星：剩鐵核的、天空會燒的、裡面是空的、永遠半明半暗的。',
    planets: {
      0: { type: 'iron' },
      2: { type: 'eye' },
      3: { type: 'haze' },
      5: { type: 'hollow' },
    },
  },
  {
    id: 'ferry',
    star: '0:-1222:3:1491:9',
    name: '長明渡',
    note: '脈衝星旁的中繼港。三顆都市星靠同一道光束報時。',
    planets: {
      1: { name: '東渡', type: 'metro', civ: 'tide' },
      2: { name: '中渡', type: 'metro', civ: 'crown' },
      3: { name: '西渡', type: 'metro', civ: 'garden' },
    },
  },
  {
    id: 'ashyard',
    star: '0:-1222:1:1491:4',
    name: '白燼原',
    note: '恆星熄滅很久了。留下來的行星一顆比一顆冷，只剩最裡面那座城還亮著。',
    planets: {
      0: { name: '餘火', type: 'metro', civ: 'anvil' },
      1: { name: '冷灶', type: 'rock' },
      2: { name: '沉灰', type: 'rock' },
      3: { name: '霜窯', type: 'ice' },
      4: { name: '封坯', type: 'ice' },
    },
  },
  {
    id: 'chime',
    star: '0:-1224:2:1492:7',
    name: '晶鐘座',
    note: '磁星把整個星系的岩層敲成結晶，每一顆都會共鳴。',
    planets: {
      0: { name: '高音', type: 'crystal', tint: [1.25, 0.8, 1.2] },
      1: { name: '中音', type: 'crystal', tint: [0.8, 1.2, 1.25] },
    },
  },
];
