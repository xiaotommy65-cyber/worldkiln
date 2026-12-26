/* 檢查資料有沒有寫錯。回傳問題清單，空的就是沒問題；組裝與測試時都會跑 */
import type { PlanetType } from './planet-type';
import type { EventDef } from './events';
import { BASES } from './galaxy';
import { CIVS, DISTRICTS, PARTS } from '../data/cities';
import { HUBS } from './city';
import { LANDMARKS } from '../data/landmarks';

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
  // 城市：配方提到的零件都要存在，不然會少蓋一塊而沒人發現
  twice(CIVS, '文明');
  const civs = new Set(CIVS.map(c => c.id)),
    has = (o: object, k: string, who: string) => k in o || bad.push(`${who}：沒有 ${k}`);
  for (const p of planets)
    for (const id of p.town || []) if (!civs.has(id)) bad.push(`星球 ${p.id}：沒有 ${id} 這種文明`);
  for (const m of LANDMARKS)
    for (const o of Object.values(m.planets || {}))
      if (o.civ && !civs.has(o.civ)) bad.push(`地標 ${m.id}：沒有 ${o.civ} 這種文明`);
  for (const [id, d] of Object.entries(DISTRICTS))
    for (const k of [...Object.keys(d.mix), ...d.crown.map(c => c[0])]) has(PARTS, k, `市區 ${id}`);
  for (const c of CIVS) {
    c.core.forEach(k => has(DISTRICTS, k, `文明 ${c.id}`));
    Object.keys(c.wild).forEach(k => has(PARTS, k, `文明 ${c.id}`));
    if (c.ground && c.hubs[0] > HUBS) bad.push(`文明 ${c.id}：大市區最多 ${HUBS} 個`);
  }
  for (const e of events) {
    for (const p of e.planets || []) if (!ids.has(p)) bad.push(`事件 ${e.id}：沒有 ${p} 這種星球`);
    if ((e.sign || e.hint) && (!e.zone || e.zone.axis)) bad.push(`事件 ${e.id}：有要害（zone 不寫 axis）才能有記號`);
    if (e.leaves && !e.once) bad.push(`事件 ${e.id}：leaves 要配 once，存檔才記得住`);
    if (!e.steps.length) bad.push(`事件 ${e.id}：沒有任何步驟`);
    if (acts) for (const s of e.steps) if (!acts.includes(s.do)) bad.push(`事件 ${e.id}：沒有 ${s.do} 這個動作`);
  }
  return bad;
}
