/* ───────────── 串流配樂 ─────────────
   src/data/tracks.ts 登記的曲子從這裡播：邊播邊下載，不解成整首放進記憶體。
   換場面時兩首交叉淡入淡出；抓不到、播不動或沒登記時 on 是 false，music.ts 就繼續即時作曲。 */
import { assets } from './assets';
import { FILES } from './files';
import { univ } from './universe';
import { TRACKS, type Mood, type Track } from '../data/tracks';

interface Tape {
  el: HTMLAudioElement;
  out: GainNode;
}
const FADE = 2.4, // 淡入淡出的秒數
  TYPES: [string, string][] = [
    ['ogg', 'audio/ogg; codecs="vorbis"'],
    ['m4a', 'audio/mp4; codecs="mp4a.40.2"'],
    ['mp3', 'audio/mpeg'],
  ];
let ctx: AudioContext | null = null,
  bus: AudioNode | null = null;
const urls = (t: Track) => {
  const a = new Audio();
  return TYPES.filter(([, m]) => a.canPlayType(m))
    .map(([x]) => FILES[`music/${t.file}.${x}`])
    .filter(Boolean);
};
assets.kind<Tape>('stream', {
  tell: true,
  open: url =>
    new Promise((done, fail) => {
      const el = new Audio();
      el.loop = true;
      el.preload = 'auto';
      const stop = () => {
          el.removeAttribute('src');
          el.load();
          fail(new Error('播不了 ' + url));
        },
        late = setTimeout(stop, 12000);
      el.onerror = () => {
        clearTimeout(late);
        fail(new Error('播不了 ' + url));
      };
      el.oncanplay = () => {
        clearTimeout(late);
        el.oncanplay = el.onerror = null;
        const out = ctx!.createGain();
        out.gain.value = 0;
        ctx!.createMediaElementSource(el).connect(out).connect(bus!);
        done({ el, out });
      };
      el.src = url;
    }),
  free({ el, out }) {
    el.pause();
    el.removeAttribute('src');
    el.load();
    out.disconnect();
  },
});

export const bgm = {
  list: [] as Track[],
  now: null as Track | null, // 想播的
  tape: null as Tape | null, // 正在播的
  on: false,
  since: 0, // 從什麼時候開始播（音訊時間）
  ends: new Map<string, ReturnType<typeof setTimeout>>(), // 正在淡出、等著釋放的
  add(t: Track) {
    this.list.push(t);
    assets.add('music:' + t.id, 'stream', urls(t));
  },
  /** 接到配樂的線路上（第一次出聲時由 music.unlock 呼叫） */
  join(c: AudioContext, out: AudioNode) {
    ctx = c;
    bus = out;
    TRACKS.forEach(t => this.add(t));
  },
  /** 現在的場面。每幀呼叫 */
  want(mood: string) {
    if (!this.list.length) return;
    const s = univ.star,
      fit = (t: Track) => t.moods.includes(mood as Mood) && (!t.stars || t.stars.includes(s.id)),
      L = this.list.filter(fit),
      here = L.filter(t => t.stars), // 這裡專用的優先
      from = here.length ? here : L,
      t = from[(s.seed >>> 0) % (from.length || 1)] || null;
    if (t !== this.now) this.cue(t);
  },
  async cue(t: Track | null) {
    const old = this.now;
    this.now = t;
    this.on = false;
    this.tape = null;
    if (old) this.fade(old);
    if (!t) return;
    const id = 'music:' + t.id;
    clearTimeout(this.ends.get(id));
    this.ends.delete(id);
    const tape = await assets.load<Tape>(id, 'bgm');
    if (this.now !== t || !tape) return;
    this.tape = tape;
    this.play(t, tape);
  },
  // 瀏覽器可能不准（還沒按過畫面、iPhone 的限制）：當作沒有這首，等下次按下畫面再試
  play(t: Track, tape: Tape) {
    if (document.hidden) return;
    tape.el.play().then(
      () => {
        if (this.now !== t) return;
        this.on = true;
        this.since = ctx!.currentTime;
        this.ramp(tape, t.gain ?? 1);
      },
      () => {},
    );
  },
  ramp(tape: Tape, v: number) {
    const g = tape.out.gain;
    g.cancelScheduledValues(ctx!.currentTime);
    g.setTargetAtTime(v, ctx!.currentTime, FADE / 4);
  },
  fade(t: Track) {
    const id = 'music:' + t.id,
      tape = assets.peek<Tape>(id);
    if (tape) this.ramp(tape, 0);
    clearTimeout(this.ends.get(id));
    this.ends.set(
      id,
      setTimeout(() => {
        this.ends.delete(id);
        assets.drop(id, 'bgm');
      }, FADE * 1000),
    );
  },
  wake() {
    if (this.now && this.tape && !this.on) this.play(this.now, this.tape);
  },
  /** 切到背景時停住，回來接著播 */
  hide(on: boolean) {
    if (!this.now || !this.tape) return;
    if (on) this.tape.el.pause();
    else this.play(this.now, this.tape);
  },
};
