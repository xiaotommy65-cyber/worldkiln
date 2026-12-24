/* ───────────── 備份 ─────────────
   匯出成一個 JSON 檔、從檔案匯入。格式與檢查在 src/sim/save.ts，整份替換在 store.swap()。 */
import { $ } from './core';
import { store } from './store';
import { fmt } from './hud';
import { BACKUP, type Backup, SAVE_V, openBackup } from '../sim/index';

const NOTE = '把進度存成一個檔案，可以搬到別台裝置再匯入。音量與畫質等設定不包含在內。';
const text64 = (z: Uint8Array) => {
    let s = '';
    for (let i = 0; i < z.length; i += 32768) s += String.fromCharCode(...z.subarray(i, i + 32768));
    return btoa(s);
  },
  bytes64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export const backup = {
  /** 檢查過、等使用者按第二次的備份 */
  ready: null as Backup | null,
  busy: false,
  timer: 0,
  init() {
    const f = $('#fImp');
    $('#bExp').onclick = () => this.save();
    $('#bImp').onclick = () => (this.ready ? this.swap() : f.click());
    f.onchange = async () => {
      const file = f.files?.[0];
      f.value = ''; // 同一個檔案可以再選一次
      if (file) await this.pick(file);
    };
    this.reset();
  },
  say(t: string) {
    $('#bmsg').textContent = t;
  },
  reset(t = NOTE) {
    if (this.busy) return;
    clearTimeout(this.timer);
    this.ready = null;
    $('#bImp').textContent = '匯入備份';
    this.say(t);
  },
  /** 分段組成，不把幾十 MB 接成一條字串 */
  async make() {
    store.save();
    await store.settle();
    const out = [
      `{"kind":"${BACKUP}","v":${SAVE_V},"made":${Date.now()},"meta":${JSON.stringify(store.meta)},"planets":{`,
    ];
    let n = 0;
    for (const k of [...store.pl.keys()]) {
      const r = store.rec(k);
      if (r)
        out.push(`${n++ ? ',' : ''}${JSON.stringify(k)}:${JSON.stringify({ ...r, snap: r.snap && text64(r.snap) })}`);
    }
    out.push('}}');
    return new Blob(out, { type: 'application/json' });
  },
  async save() {
    if (this.busy) return;
    this.reset();
    if (store.newer) return this.say('存檔來自較新的版本，請先重新整理更新遊戲。');
    const d = new Date(),
      two = (v: number) => String(v).padStart(2, '0'),
      a = document.createElement('a'),
      url = URL.createObjectURL(await this.make());
    a.href = url;
    a.download = `worldkiln-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    this.say(`備份已交給瀏覽器下載，檔名是 ${a.download}。`);
  },
  async pick(file: Blob) {
    if (this.busy) return;
    this.reset('正在檢查備份…');
    const r = await file.text().then(
      t => openBackup(t, bytes64),
      () => ({ ok: false as const, why: '讀不到這個檔案' }),
    );
    if (!r.ok) return this.reset(r.why + '。目前的進度沒有變動。');
    const { meta, planets } = r.data;
    this.ready = r.data;
    $('#bImp').textContent = '換成這份，再按一次';
    this.say(
      `備份完好：毀滅 ${fmt(meta.s.dead)} 顆星球、${Object.keys(meta.s.feats).length} 個成就、${planets.length} 顆星球的損傷。匯入後會換掉目前的進度，建議先匯出現在的。`,
    );
    this.timer = window.setTimeout(() => this.reset(), 20000);
  },
  async swap() {
    const d = this.ready;
    if (!d || this.busy) return;
    clearTimeout(this.timer);
    this.busy = true;
    this.say('正在匯入…');
    const ok = await store.swap(d);
    if (ok) return location.reload();
    this.busy = false;
    this.reset('匯入失敗，可能是瀏覽器空間不足或不允許儲存。目前的進度沒有變動。');
  },
};
