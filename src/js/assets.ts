/* ───────────── 素材管理 ─────────────
   錄音、模型、串流配樂都從這裡拿：同一份只載一次、好幾個來源依序試、全部失敗就回傳 undefined（由使用的人改用內建的，不丟錯誤）。
   每份素材記著誰在用（owner）：'app' 一直留著，'star:代號' 離開那個恆星系就放手。沒人用了就立刻釋放，包括顯示卡上的記憶體。
   加一種素材：assets.kind(名稱, { open, free })。 */
interface Kind<T = any> {
  /** 從一個來源做出成品；做不出來就丟錯誤，會換下一個來源 */
  open(url: string, o: any): Promise<T>;
  /** 釋放 open 做出來的東西 */
  free?(v: T): void;
  /** 失敗時在主控台留一行，給做素材的人看 */
  tell?: boolean;
}
interface Entry {
  kind: string;
  src: string[];
  o: any;
  value?: any;
  job?: Promise<any>;
  owners: Set<string>;
  bad: number; // 上次失敗的時間
  off: (() => void)[]; // 釋放之前先通知
}
const AGAIN = 20000; // 失敗後隔多久才願意再試（毫秒）

/* 下載放在背景執行緒：缺檔的 404 不會在主控台留下錯誤，也不佔主執行緒。沒有工作時就收掉 */
const pipe = {
  w: null as Worker | null,
  n: 0,
  wait: new Map<number, (b: ArrayBuffer | null) => void>(),
  get(url: string) {
    return new Promise<ArrayBuffer | null>(done => {
      if (!this.w) {
        const u = URL.createObjectURL(
          new Blob(
            [
              'onmessage=async({data:[i,u]})=>{let b=null;try{const r=await fetch(u);if(r.ok)b=await r.arrayBuffer()}catch{}postMessage([i,b],b?[b]:[])}',
            ],
            { type: 'text/javascript' },
          ),
        );
        this.w = new Worker(u);
        URL.revokeObjectURL(u);
        this.w.onmessage = ({ data: [i, b] }) => this.end(i, b);
        this.w.onerror = e => {
          e.preventDefault();
          for (const i of [...this.wait.keys()]) this.end(i, null);
        };
      }
      this.wait.set(++this.n, done);
      this.w.postMessage([this.n, url]);
    });
  },
  end(i: number, b: ArrayBuffer | null) {
    const f = this.wait.get(i);
    this.wait.delete(i);
    if (!this.wait.size) {
      this.w?.terminate();
      this.w = null;
    }
    f?.(b);
  },
};
/** 抓一個檔案的內容，抓不到就丟錯誤 */
export const bytes = async (url: string) => {
  const b = await pipe.get(new URL(url, document.baseURI).href);
  if (!b) throw new Error('抓不到 ' + url);
  return b;
};

export const assets = {
  kinds: {} as Record<string, Kind>,
  all: new Map<string, Entry>(),
  kind<T>(name: string, k: Kind<T>) {
    this.kinds[name] = k;
  },
  /** 登記一份素材，還不會下載。src 依序試 */
  add(id: string, kind: string, src: string[], o: any = {}) {
    if (!this.all.has(id)) this.all.set(id, { kind, src, o, owners: new Set(), bad: 0, off: [] });
  },
  /** 載入並記下誰在用。已經有就直接給；失敗、或載到一半已經沒人要了，都回傳 undefined */
  async load<T = any>(id: string, owner = 'app'): Promise<T | undefined> {
    const e = this.all.get(id);
    if (!e) return;
    e.owners.add(owner);
    if (e.value !== undefined) return e.value;
    if (!e.job) {
      if (e.bad && performance.now() - e.bad < AGAIN) return;
      const job = (e.job = this.open(e).then(v => {
        e.job = undefined;
        e.bad = v === undefined ? performance.now() : 0;
        e.value = v;
        if (!e.owners.size) this.free(id);
      }));
      await job;
    } else await e.job;
    return e.owners.has(owner) ? e.value : undefined;
  },
  async open(e: Entry) {
    const k = this.kinds[e.kind];
    for (const u of e.src)
      try {
        return await k.open(u, e.o);
      } catch (x) {
        if (k.tell) console.warn(`素材 ${u}：${(x as Error).message}`); // 換下一個來源
      }
  },
  /** 已經載好的內容，還沒好就是 undefined */
  peek<T = any>(id: string): T | undefined {
    return this.all.get(id)?.value;
  },
  /** 這份素材被釋放之前先叫我：把它從畫面上拿下來 */
  onFree(id: string, f: () => void) {
    this.all.get(id)?.off.push(f);
  },
  /** 這個使用者不要了；沒有別人在用就釋放 */
  drop(id: string, owner: string) {
    const e = this.all.get(id);
    if (e?.owners.delete(owner) && !e.owners.size) this.free(id);
  },
  /** 換到這個恆星系：其他恆星系的使用者全部放手 */
  stay(star: string) {
    const now = 'star:' + star;
    for (const [id, e] of this.all)
      for (const o of [...e.owners]) if (o.startsWith('star:') && o !== now) this.drop(id, o);
  },
  free(id: string) {
    const e = this.all.get(id)!,
      v = e.value;
    if (v === undefined) return;
    for (const f of e.off.splice(0)) f();
    e.value = undefined;
    this.kinds[e.kind].free?.(v);
  },
};
