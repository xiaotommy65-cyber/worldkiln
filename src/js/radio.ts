/* ───────────── 截聽無線電 ─────────────
   角落的一行字：對方頻道裡剛好被我們聽到的話。只聽事件，不影響遊戲，三秒就散。
   什麼時候說、能不能插話在 src/sim/radio.ts，台詞在 src/data/radio.ts；這裡把事件接成時機，再把字放上去。 */
import { CALLS } from '../data/radio';
import * as Sim from '../sim/index';
import { bus } from './bus';
import { $ } from './core';
import { fort } from './fort';
import { game } from './state';
import { store } from './store';
import { chime } from './ui';

export const radio = {
  net: new Sim.Radio(CALLS),
  left: 0, // 這一句還要留幾秒
  hear(id: string) {
    if (!store.s.radio) return;
    const l = this.net.hear(id);
    if (!l) return;
    const e = $('#radio');
    e.querySelector('b').textContent = l.who;
    e.querySelector('span').textContent = l.text;
    e.classList.remove('on');
    void e.offsetWidth; // 讓進場動畫重新開始
    e.classList.add('on');
    this.left = Sim.Radio.SHOW;
    chime.cue('ui_map_scan', 0.16, 1.7, 0);
  },
  tick(rd: number) {
    this.net.step(rd);
    if (this.left > 0 && (this.left -= rd) <= 0) $('#radio').classList.remove('on');
  },
};

/* 完整度往下跨過這幾條線時，地面上會有人說話 */
const LINES: [number, string][] = [
  [99.999, 'first'],
  [50, 'half'],
  [25, 'low'],
];
const lived = () => game.total > 0; // 沒有人住的星球不會有人說話
bus.table({
  'warp.end': ({ at }) =>
    at.st.alive > 0 && !fort.held(at as any) && radio.hear(at.bulk === 'huge' ? 'vast' : 'arrive'),
  'planet.hurt'({ left, lost, killed }) {
    if (!(game.alive > 0 || killed)) return;
    for (const [k, id] of LINES) if (left + lost > k && left <= k) radio.hear(id);
  },
  'planet.flee': () => radio.hear('flee'),
  'planet.disaster': ({ event }) => game.alive > 0 && radio.hear(event.id in CALLS ? event.id : 'quake'),
  'planet.critical': () => lived() && radio.hear('end'),
  'planet.dead': () => lived() && radio.hear('gone'),
  'planet.reborn': () => lived() && radio.hear('back'),
  'foe.wave': () => radio.hear('wave'),
  'foe.down': e => e.chain > 1 && radio.hear('down'),
  'foe.clear': () => radio.hear('clear'),
  'shield.down': () => radio.hear('weak'),
  'fort.seen': () => radio.hear('guard'),
  'fort.war': () => radio.hear('war'),
  'fort.wave': e => radio.hear(e.stage < 3 ? 'second' : 'call'),
  'fort.flag': () => radio.hear('flag'),
  'fort.won': () => radio.hear('won'),
  'flag.part': () => radio.hear('part'),
  'flag.charge': () => radio.hear('charge'),
  'flag.jam': () => radio.hear('jam'),
  'flag.split': () => radio.hear('split'),
  'moon.break': () => game.alive > 0 && radio.hear('moon'),
});
