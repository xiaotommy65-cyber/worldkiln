/* 檢查資料有沒有寫錯。回傳問題清單，空的就是沒問題；組裝與測試時都會跑 */
import type { PlanetType } from './planet-type';
import type { EventDef } from './events';
import { BASES } from './galaxy';

export function checkData(planets: PlanetType[], events: EventDef[], acts?: string[]) {
  const bad: string[] = [],
    ids = new Set(planets.map(p => p.id));
  const twice = (L: { id: string }[], what: string) => {
    const seen = new Set<string>();
    for (const { id } of L) seen.has(id) ? bad.push(`${what} ${id} 重複`) : seen.add(id);
  };
  twice(planets, '星球');
  twice(events, '事件');
  for (const id of BASES) if (!ids.has(id)) bad.push(`少了基本星球 ${id}`);
  planets.forEach(p => {
    const say = (t: string) => bad.push(`星球 ${p.id}：${t}`);
    if (!(p.surface >= 0 && p.surface <= 11)) say('surface 要在 0 到 11');
    if (p.surface > 7 && !(p.near! <= 7)) say('surface 是 8 以上時要寫 near（0 到 7）');
    if (!p.note) say('缺少 note');
    if (p.veil && !events.some(e => e.id === p.veil!.by && e.once)) say(`veil 的 ${p.veil.by} 不是只發生一次的事件`);
    if (!(p.surf.tex >= 0 && p.surf.tex <= 3)) say('surf.tex 要在 0 到 3');
    if (!(p.R[0] > 0) || p.R[1] < 0) say('半徑要大於 0');
    if (!(p.pop[0] >= 0) || p.pop[1] < 0) say('人口不能是負的');
    if (!BASES.includes(p.id) && !p.from) say('缺少 from，永遠不會出現');
    for (const b in p.from) if (!BASES.includes(b)) say(`from 的 ${b} 不是五種基本星球之一`);
  });
  for (const e of events) {
    for (const p of e.planets || []) if (!ids.has(p)) bad.push(`事件 ${e.id}：沒有 ${p} 這種星球`);
    if ((e.sign || e.hint) && (!e.zone || e.zone.axis)) bad.push(`事件 ${e.id}：有要害（zone 不寫 axis）才能有記號`);
    if (e.leaves && !e.once) bad.push(`事件 ${e.id}：leaves 要配 once，存檔才記得住`);
    if (!e.steps.length) bad.push(`事件 ${e.id}：沒有任何步驟`);
    if (acts) for (const s of e.steps) if (!acts.includes(s.do)) bad.push(`事件 ${e.id}：沒有 ${s.do} 這個動作`);
  }
  return bad;
}
