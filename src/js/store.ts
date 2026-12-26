/* ───────────── 存檔與統計 ─────────────
   統計、成就、目前位置（meta）放 localStorage，資料庫（IndexedDB）裡另有一份備用：其中一份壞掉、寫不進去時用較新的那份。
   每顆星球的傷痕（壓縮後）放資料庫。還沒確定寫進去的記在 todo，連線斷了會重連、空間不足會再試，成功才劃掉。
   格式與驗證在 src/sim/save.ts。
   星球本體由種子重建，所以只存「被改變的部分」。瀏覽器不允許儲存時照常遊玩，只是不會保留。 */
import { emit } from './bus';
import { PLANETS, V3 } from './core';
import { game } from './state';
import { scars } from './planet';
import { HOME, info, rig, univ } from './universe';
import { entities } from './range';
import { WEAPONS } from './weapons';
import { input } from './input';
import { gpu } from './gpu';
import {
  type Backup,
  type Meta,
  ODD_IDS,
  type PlanetSave,
  SAVE_V,
  type Stats,
  classId,
  isObj,
  newStats,
  packScar,
  pickMeta,
  readMeta,
  readPlanet,
  unpackScar,
  versionOf,
  EVENTS,
} from '../sim/index';
export { packScar, unpackScar }; // 純邏輯在 src/sim，不碰畫面

/* 舊版（v1）的存檔在 localStorage 的 worldkiln.save 與資料庫 worldkiln：不讀、不改、不刪 */
const KEY = 'worldkiln.data',
  DB = 'worldkiln-data';
const SLOW = new Error('資料庫太久沒有回應');
const idOf = (p: any) => PLANETS[p.type].id;
const wait = <T>(r: IDBRequest<T>, ms = 8000) =>
  Promise.race([
    new Promise<T>((y, n) => {
      r.onsuccess = () => y(r.result);
      r.onerror = (r as any).onblocked = () => n(r.error);
    }),
    new Promise<never>((_, n) => setTimeout(() => n(SLOW), ms)),
  ]);
// 前面補上 const packScar=，因為成品壓縮後函式會改名。壓縮放到背景執行緒做，畫面不會頓。瀏覽器不支援、或出錯時，pack 會回傳 false，由呼叫的人當場壓縮
const packer = {
  w: null as any,
  n: 0,
  q: new Map(),
  pack(im: any, done: any) {
    if (this.w === null)
      try {
        const u = URL.createObjectURL(
          new Blob(
            [
              'const packScar=' +
                packScar +
                ';onmessage=e=>{const z=packScar(e.data);postMessage({id:e.data.id,z},[z.buffer])}',
            ],
            { type: 'text/javascript' },
          ),
        );
        this.w = new Worker(u);
        this.w.onmessage = (e: any) => {
          const f = this.q.get(e.data.id);
          this.q.delete(e.data.id);
          f?.(e.data.z);
        };
        this.w.onerror = () => {
          this.w = false;
          const Q = [...this.q.values()];
          this.q.clear();
          for (const f of Q) f(null);
        };
      } catch {
        this.w = false;
      }
    if (!this.w) return false;
    const id = ++this.n;
    this.q.set(id, done);
    this.w.postMessage({ id, data: im.data, width: im.width, height: im.height });
    return true;
  },
};
export const store = new (class {
  s = newStats();
  /** 受過傷的星球：代號（恆星／第幾顆）→ 紀錄。剛讀進來的還沒檢查過，要用時一律走 rec() */
  pl = new Map<string, any>();
  sure = new WeakSet<object>(); // 檢查過的紀錄
  meta: Meta | null = null;
  db: IDBDatabase | null = null;
  /** 資料庫的內容都讀到了。沒讀到就整場都不寫星球，免得用空白的蓋掉舊的 */
  got = false;
  /** 資料庫太久沒回應，這次沒有讀到星球的損傷 */
  slow = false;
  ok = false;
  off = false;
  todo = new Map<string, PlanetSave | null>(); // 還沒確定寫進資料庫的星球，null 是要刪掉
  bad = { planets: false, meta: false }; // 最近一次有沒有寫成功
  again = 0;
  /** 這台裝置上的存檔是更新的版本寫的：不讀也不覆寫 */
  newer = false;
  due = false; // 匯入的內容還沒能搬進 localStorage
  idle = 0;
  mark = '';
  chk = 0;
  last = '';
  /** 最近的進度沒有寫進去（多半是空間不足）；之後會自己再試 */
  get lost() {
    return this.bad.planets || this.bad.meta;
  }
  private joining: Promise<IDBDatabase> | null = null;
  // 手機把分頁放到背景時，瀏覽器可能單方面切斷資料庫，所以斷了要能重連
  link() {
    return (this.joining ||= (async () => {
      try {
        const q = indexedDB.open(DB, 1);
        q.onupgradeneeded = () => {
          q.result.createObjectStore('planets');
          q.result.createObjectStore('meta');
        };
        const db = await wait(q);
        db.onclose = () => {
          if (this.db !== db) return;
          this.db = null;
          this.link().then(
            () => this.flush(),
            () => {},
          );
        };
        return (this.db = db);
      } finally {
        this.joining = null;
      }
    })());
  }
  // 確定能用的連線
  async live() {
    try {
      this.db!.transaction('meta');
    } catch {
      await this.link();
    }
    return this.db!;
  }
  async open() {
    let raw: unknown = null;
    try {
      const t = localStorage.getItem(KEY);
      if (t) raw = this.read(t);
      localStorage.setItem('worldkiln.probe', '1'); // 空間滿時這行會失敗，所以先讀完
      localStorage.removeItem('worldkiln.probe');
      this.ok = true;
    } catch {}
    try {
      const T = (await this.link()).transaction(['planets', 'meta']),
        o = T.objectStore('planets'),
        m = T.objectStore('meta'),
        [k, v, got, copy] = await Promise.all([
          wait(o.getAllKeys()),
          wait(o.getAll()),
          wait(m.get('import')),
          wait(m.get('last')),
        ]);
      k.forEach((x, i) => isObj(v[i]) && this.pl.set(String(x), v[i]));
      this.got = true;
      if (got) {
        raw = got; // 剛匯入的備份：星球已經換好，統計與位置以這份為準
        this.due = true;
      } else raw = pickMeta(raw, copy);
    } catch (e) {
      this.db = null;
      this.slow = e === SLOW;
    }
    if (versionOf(raw) > SAVE_V) this.newer = this.off = true;
    else if (raw) {
      const { value } = readMeta(raw);
      this.meta = value;
      if (value) this.s = value.s;
      if (this.due) this.write();
    }
  }
  /** 訪客：從全新的宇宙開始，也不寫存檔。測試裝置時用，不會動到玩家的進度 */
  guest() {
    this.off = true;
    this.pl.clear();
    this.meta = null;
    this.s = newStats();
    this.s.guide = 99;
    this.s.foes = 0;
  }
  // 讀不懂或有壞掉的欄位時，原文另外留一份，再用修好的內容繼續
  read(t: string) {
    let o: unknown = null;
    try {
      o = JSON.parse(t);
    } catch {}
    if (versionOf(o) <= SAVE_V && readMeta(o).bad.length)
      try {
        localStorage.setItem(KEY + '.bad', t);
      } catch {}
    return o;
  }
  write() {
    const m = this.meta,
      due = this.due;
    if (!m) return;
    m.w = Date.now();
    let ok = true;
    try {
      localStorage.setItem(KEY, JSON.stringify(m));
    } catch {
      ok = false;
    }
    this.tx(o => {
      o.put(m, 'last');
      if (due) o.delete('import');
    }, 'meta').then(k => {
      if (k && due) this.due = false;
      this.note('meta', ok || k);
    });
  }
  // 記下寫成功了沒。從好變壞時說一次
  note(what: 'planets' | 'meta', ok: boolean) {
    if (this.off || !this.got) return; // 一開始就不能存的，設定頁另有說明
    const was = this.lost;
    this.bad[what] = !ok;
    if (this.lost && !was) {
      this.again = 20;
      emit('save.fail', {});
    }
  }
  /** 一顆星球的紀錄。第一次用到時檢查，壞掉的當作沒有 */
  rec(key: string): PlanetSave | undefined {
    const r = this.pl.get(key);
    if (!r || this.sure.has(r)) return r;
    const { value } = readPlanet(r);
    if (value) this.keep(key, value);
    else this.pl.delete(key);
    return value || undefined;
  }
  keep(key: string, r: PlanetSave) {
    this.pl.set(key, r);
    this.sure.add(r);
  }
  // 生成行星系時套用存檔
  apply(p: any, key: string) {
    p.key = key;
    const r = this.rec(key);
    if (!r) return;
    const v = (a: any) => new V3(...a);
    Object.assign(p.st, {
      integrity: r.integrity,
      alive: r.alive,
      dead: r.dead,
      run: r.run,
      snap: r.snap ? { z: r.snap } : null,
      bores: r.bores.map((b: any) => ({ n: v(b.n), r: b.r, d: b.d, h: 0 })),
      frost: r.frost.map((f: any) => ({ n: v(f.n), r: f.r, max: f.max })),
      moon: r.moon,
      ev: r.ev || [],
    });
  }
  put(p: any) {
    if (this.off || !p.key) return;
    const s = p.st;
    if (s.integrity >= 100 && !s.dead && !s.moon) {
      if (this.pl.delete(p.key)) this.jot(p.key, null);
      return;
    }
    const a = (n: any): [number, number, number] => [n.x, n.y, n.z],
      r: PlanetSave = {
        v: SAVE_V,
        k: idOf(p),
        integrity: s.integrity,
        alive: s.alive,
        dead: !!s.dead,
        run: s.run || null,
        snap: s.dead || !s.snap ? null : s.snap.z || packScar(s.snap),
        bores: (s.bores || []).map((b: any) => ({ n: a(b.n), r: b.r, d: b.d })),
        frost: (s.frost || []).map((f: any) => ({ n: a(f.n), r: f.r, max: f.max })),
        moon: s.moon || 0, // 打掉了哪幾顆衛星
        ...(s.ev?.length && { ev: s.ev }),
        R: p.R,
        t: Date.now(),
      };
    if (r.snap) s.snap = { z: r.snap }; // 記憶體裡也只留壓縮過的，否則每顆受創星球占 2 MB
    this.keep(p.key, r);
    this.jot(p.key, r);
    const S = [...this.pl].filter(e => e[1].snap);
    if (S.length > 80) {
      const [k, x] = S.sort((a, b) => (a[1].t || 0) - (b[1].t || 0))[0];
      x.snap = null;
      this.jot(k, x);
    }
  } // 傷痕圖最多留 80 顆，更舊的只留完整度與人口
  // 平常存檔用這個：先在背景壓縮，回來時若這顆星球又有新的傷痕圖，就丟掉舊的（新的那次會自己存）
  later(p: any) {
    const im = p.st.snap;
    if (
      !im ||
      im.z ||
      p.st.dead ||
      this.off ||
      !p.key ||
      !packer.pack(im, (z: any) => {
        if (p.st.snap !== im) return;
        if (z) p.st.snap = { z };
        this.put(p);
      })
    )
      this.put(p);
  }
  // 立刻 commit：否則要等主執行緒有空才定案，畫面卡住或馬上關閉分頁時這筆會作廢
  // 回傳有沒有真的寫進去。連線斷了就重連再寫一次
  tx(f: (o: IDBObjectStore) => void, name = 'planets'): Promise<boolean> {
    const go = () =>
      new Promise<boolean>(y => {
        const t = this.db!.transaction(name, 'readwrite');
        t.oncomplete = () => y(true);
        t.onabort = () => y(false);
        f(t.objectStore(name));
        t.commit?.();
      });
    if (!this.got) return Promise.resolve(false);
    return go()
      .catch(async () => {
        await this.link();
        return !this.off && go();
      })
      .catch(() => false);
  }
  /** 這顆星球要寫（或刪，null） */
  jot(key: string, r: PlanetSave | null) {
    if (!this.got) return;
    this.todo.set(key, r);
    this.flush();
  }
  /** 把還沒寫進去的都寫一次 */
  async flush() {
    if (!this.todo.size || this.off) return;
    const L = [...this.todo],
      ok = await this.tx(o => L.forEach(([k, r]) => (r ? o.put(r, k) : o.delete(k))));
    if (ok) for (const [k, r] of L) if (this.todo.get(k) === r) this.todo.delete(k);
    this.note('planets', ok);
  }
  // soft：不急著完成（停手自動存）；切到背景、關閉分頁時一定要當場存完
  save(soft?: any) {
    if (this.off || gpu.boot) return;
    univ.settle();
    scars.drain();
    const p = univ.focus;
    if (p && ['play', 'dead', 'critical'].includes(game.mode)) {
      const d = game.mode !== 'play';
      Object.assign(p.st, { integrity: d ? 0 : game.integrity, alive: d ? 0 : game.alive, dead: d });
      if (d) p.st.snap = null;
      else if (scars.stamps) p.st.snap = scars.snapshot();
      soft ? this.later(p) : this.put(p);
    }
    const s = univ.star,
      at = p || (univ.near?.p.star === s ? univ.near.p : univ.planets[0]);
    this.meta = {
      v: SAVE_V,
      s: this.s,
      t: univ.t,
      gun: WEAPONS[game.weapon].id,
      at: {
        star: s === HOME ? null : { id: s.id, l: s.l, x: s.x, y: s.y, z: s.z, w: s.w, seed: s.seed },
        i: Math.max(0, univ.planets.indexOf(at)),
      },
    };
    this.write();
  }
  /** 等背景的壓縮做完，pl 才是最新的 */
  async settle() {
    for (let i = 0; i < 100 && packer.q.size; i++) await new Promise(r => setTimeout(r, 30));
  }
  /** 整份換成備份的內容。星球與統計在同一次資料庫交易裡寫入，要嘛全成功、要嘛完全沒動；
      統計先寄放在資料庫，重新載入時由 open() 搬進 localStorage，所以中途關掉分頁也不會只換一半。
      成功後 off 維持開著，呼叫的人要立刻重新載入 */
  async swap(d: Backup) {
    if (!this.got || !this.ok) return false;
    const was = this.off;
    this.off = true;
    let t: IDBTransaction | undefined;
    try {
      localStorage.setItem(KEY + '.probe', JSON.stringify(d.meta)); // 放得下才動手
      localStorage.removeItem(KEY + '.probe');
      const T = (t = (await this.live()).transaction(['planets', 'meta'], 'readwrite')),
        o = T.objectStore('planets');
      const done = new Promise<void>((y, n) => {
        T.oncomplete = () => y();
        T.onabort = () => n(T.error);
      });
      done.catch(() => {});
      o.clear();
      for (const [k, r] of d.planets) o.put(r, k);
      T.objectStore('meta').put(d.meta, 'import');
      T.commit?.();
      await done;
      this.todo.clear();
      return true;
    } catch {
      try {
        t?.abort();
      } catch {} // 已經自己退回了
      try {
        localStorage.removeItem(KEY + '.probe');
      } catch {}
      this.off = was;
      return false;
    }
  }
  async wipe() {
    this.off = true;
    this.todo.clear();
    try {
      localStorage.removeItem(KEY);
      localStorage.removeItem(KEY + '.bad');
    } catch {}
    const db = await this.live().catch(() => null);
    return new Promise<void>(r => {
      if (!db) return r();
      const t = db.transaction(['planets', 'meta'], 'readwrite');
      t.objectStore('planets').clear();
      t.objectStore('meta').clear();
      t.oncomplete = t.onerror = t.onabort = () => r();
    });
  }
  // 停手 2.5 秒後才存，避免轟炸途中卡頓
  tick(rd: number) {
    if (game.time) this.s.time += rd;
    const m = [scars.stamps, game.mode, univ.focus?.key, this.s.shots, this.s.warps].join();
    if (input.down || entities.length || rig.mode === 'warp' || m !== this.last) {
      this.last = m;
      this.idle = 0;
    } else if ((this.idle += rd) > 2.5 && m !== this.mark) {
      this.mark = m;
      this.save(true);
    }
    if (this.lost && (this.again -= rd) < 0) {
      this.again = 20;
      this.flush();
      this.write();
    }
    if ((this.chk -= rd) < 0) {
      this.chk = 0.4;
      for (const f of FEATS)
        if (!this.s.feats[f.id] && f.val(this.s) >= f.goal) {
          this.s.feats[f.id] = Date.now();
          this.mark = '';
          emit('feat.done', f);
        }
    }
  }
  /* 眼前這顆星球這一輪的紀錄：第一次受傷起算的時間、各武器出手幾次 */
  run() {
    const s = game.planet.st;
    return s.run || (s.run = { t: 0, w: {} as Record<string, any> });
  }
  step(dt: number) {
    if (game.mode === 'play' && game.integrity < 100) this.run().t += dt;
  }
  arrive(p: any) {
    const s = this.s,
      c = classId(info(p.star));
    s.seen[idOf(p)] = (s.seen[idOf(p)] || 0) + 1;
    s.stars[c] = (s.stars[c] || 0) + 1;
  }
})();
/* 成就配方：加一列就會出現在圖鑑並自動判定。seal 是標記上的一個字，val 收到統計 s，達到 goal 即完成 */
const kinds = (o: any) => Object.keys(o).length;
const WEAK = EVENTS.filter(e => e.hint).map(e => e.id);
export const FEATS = [
  { id: 'spark', seal: '火', name: '點火', desc: '第一次開火', goal: 1, val: (s: Stats) => s.shots },
  { id: 'core', seal: '穿', name: '穿心', desc: '打穿一顆星球的地核', goal: 1, val: (s: Stats) => s.pierce },
  { id: 'core10', seal: '孔', name: '千瘡百孔', desc: '打穿地核 10 次', goal: 10, val: (s: Stats) => s.pierce },
  { id: 'break1', seal: '毀', name: '首次擊毀', desc: '毀滅第一顆星球', goal: 1, val: (s: Stats) => s.dead },
  { id: 'break10', seal: '十', name: '王牌', desc: '毀滅 10 顆星球', goal: 10, val: (s: Stats) => s.dead },
  { id: 'break50', seal: '帶', name: '小行星帶', desc: '毀滅 50 顆星球', goal: 50, val: (s: Stats) => s.dead },
  {
    id: 'five',
    seal: '五',
    name: '五種都試過',
    desc: '五種不同的星球各毀滅一顆',
    goal: 5,
    val: (s: Stats) => kinds(s.broke),
  },
  { id: 'city', seal: '城', name: '不夜城', desc: '毀滅一顆都市星', goal: 1, val: (s: Stats) => s.broke.metro || 0 },
  {
    id: 'arms',
    seal: '兵',
    name: '十八般武藝',
    desc: '每一種武器都用過',
    goal: 0,
    val: (s: Stats) => WEAPONS.filter(w => s.w[w.id]).length,
  },
  { id: 'ice', seal: '冰', name: '冷熱交擊', desc: '命中結冰的地表 10 次', goal: 10, val: (s: Stats) => s.iced },
  {
    id: 'fast',
    seal: '快',
    name: '閃擊',
    desc: '從第一擊起，60 秒內毀滅一顆星球',
    goal: 1,
    val: (s: Stats) => (s.best && s.best <= 60 ? 1 : 0),
  },
  { id: 'solo', seal: '一', name: '一器之功', desc: '只用一種武器毀滅一顆星球', goal: 1, val: (s: Stats) => s.solo },
  { id: 'again', seal: '回', name: '重來一次', desc: '重建一顆星球', goal: 1, val: (s: Stats) => s.reb },
  { id: 'lights', seal: '滅', name: '百億熄燈', desc: '累計消滅 100 億人口', goal: 1e10, val: (s: Stats) => s.kills },
  {
    id: 'star',
    seal: '離',
    name: '離家',
    desc: '抵達另一個恆星系',
    goal: 2,
    val: (s: Stats) => (kinds(s.stars) > 1 || s.far > 1 ? 2 : 1),
  },
  { id: 'far', seal: '渡', name: '橫渡銀河', desc: '單次躍遷超過 4 萬光年', goal: 4e4, val: (s: Stats) => s.far },
  {
    id: 'hole',
    seal: '淵',
    name: '深淵邊緣',
    desc: '抵達黑洞旁的行星',
    goal: 1,
    val: (s: Stats) => s.stars.hole || 0,
  },
  {
    id: 'pulsar',
    seal: '燈',
    name: '宇宙燈塔',
    desc: '抵達脈衝星旁的行星',
    goal: 1,
    val: (s: Stats) => s.stars.pulsar || 0,
  },
  { id: 'blade', seal: '斬', name: '光刃出鞘', desc: '開機甲砍中星球 30 刀', goal: 30, val: (s: Stats) => s.blade },
  { id: 'ace', seal: '鷹', name: '空中獵手', desc: '擊落 30 架敵機', goal: 30, val: (s: Stats) => s.down },
  {
    id: 'chain',
    seal: '連',
    name: '連環擊落',
    desc: '接連擊落 5 架敵機，每架相隔不到 10 秒',
    goal: 5,
    val: (s: Stats) => s.chain,
  },
  { id: 'fort', seal: '破', name: '攻破防線', desc: '攻破一顆聯邦駐軍星球', goal: 1, val: (s: Stats) => s.forts },
  { id: 'fort5', seal: '陷', name: '五星淪陷', desc: '攻破 5 顆聯邦駐軍星球', goal: 5, val: (s: Stats) => s.forts },
  {
    id: 'clean',
    seal: '穩',
    name: '全身而退',
    desc: '攻破駐軍星球，途中護盾一次都沒耗盡',
    goal: 1,
    val: (s: Stats) => s.clean,
  },
  { id: 'moon', seal: '月', name: '月落', desc: '把一顆衛星打下來，砸在星球上', goal: 1, val: (s: Stats) => s.moons },
  { id: 'giant', seal: '巨', name: '以小搏大', desc: '毀滅一顆巨型或超級星球', goal: 1, val: (s: Stats) => s.giant },
  {
    id: 'fuse',
    seal: '引',
    name: '點到要害',
    desc: '引爆一處要害：火山、反應爐、風暴眼……',
    goal: 1,
    val: (s: Stats) => WEAK.filter(id => s.ev[id]).length,
  },
  {
    id: 'sky',
    seal: '焚',
    name: '燒掉天空',
    desc: '點燃一顆甲烷星的大氣',
    goal: 1,
    val: (s: Stats) => s.ev['haze.ignite'] || 0,
  },
  { id: 'belt', seal: '岩', name: '亂石穿行', desc: '飛進小行星帶', goal: 1, val: (s: Stats) => s.belt },
  {
    id: 'odd',
    seal: '奇',
    name: '奇星收藏家',
    desc: '六種奇特的恆星各造訪一次',
    goal: 6,
    val: (s: Stats) => ODD_IDS.filter(k => s.stars[k]).length,
  },
];
