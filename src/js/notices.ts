/* ───────────── 電文 ─────────────
   什麼事要說哪一句，全部列在這裡；回傳空的就不說。 */
import type { GameEvents } from '../sim/bus';
import { bus } from './bus';
import { hud } from './hud';
import { input } from './input';

const TEXT: { [K in keyof GameEvents]?: string | ((e: GameEvents[K]) => string | undefined) } = {
  'foe.wave': e => (e.first ? '敵方攔截機來了，對準它們開火' : e.squad ? e.squad.tip : '敵方機甲接近'),
  'foe.clear': '敵方小隊全滅',
  'foe.whiff': '閃過了，趁現在反擊',
  'shield.down': '護盾耗盡，系統重啟中',
  'fort.seen': '聯邦駐軍星球：開火就會開戰',
  'fort.war': '聯邦駐軍開戰，行星護盾擋下四分之三的傷害',
  'fort.wave': e => (e.stage < 3 ? '第一波清空，第二波要來了' : '第二波清空，聯邦旗艦正在躍遷過來'),
  'fort.flag': e => (e.shielded ? '聯邦旗艦進場，先打護盾產生器' : '聯邦旗艦進場'),
  'fort.won': '攻破駐軍，行星護盾消失了',
  'flag.part': e => e.note,
  'flag.charge': '旗艦主砲蓄力，打它的砲口，或在發射前閃開',
  'flag.jam': '主砲被打斷了，趁現在集中火力',
  'planet.disaster': e => (e.first ? e.event.tip : undefined),
  'planet.sense': e => e.hint || e.note,
  'planet.flee': '居民開始撤離',
  'moon.seen': '打碎衛星，它會砸在星球上',
  'moon.break': '衛星碎裂，正在墜向星球',
  'moon.crash': '衛星撞擊',
  'belt.near': e => (input.touch ? '按「飛往」就會自動飛過去' : `對準${e.name}，按住 Shift 飛過去`),
  'belt.enter': () => (input.touch ? '進入小行星帶，雷射可以打碎石頭' : '進入小行星帶，左鍵可以打碎石頭'),
  'nebula.enter': e => `進入${e.name}（${e.kind}）`,
  'auto.go': e => `自動飛往${e.name}，推搖桿就取消`,
  'auto.end': e => (input.touch || e.belt ? `抵達${e.name}` : `抵達${e.name}，按 F 入軌`),
  'auto.off': '改為手動飛行',
  'save.fail': '進度沒有存進去，多半是這台裝置空間不足，會自動再試',
  'save.slow': '這次沒有讀到星球的損傷，重新整理就會再讀一次',
  'part.miss': '這個功能還沒下載好，請確認網路後再按一次',
};
for (const k in TEXT) {
  const t = TEXT[k as keyof GameEvents] as string | ((e: unknown) => string | undefined);
  bus.on(k as keyof GameEvents, e => {
    const s = typeof t === 'function' ? t(e) : t;
    if (s) hud.tip(s);
  });
}
