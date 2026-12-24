/* ───────────── 配樂 ─────────────
   沒有音檔：先把每種樂器各算出一個短音，再照規則即時作曲。
   速度固定、一格是十六分音符，每兩小節換一個和弦；戰況只決定哪幾個聲部要出聲，所以隨時能無縫升降。
   每個恆星系有自己的調、和弦與主題，旗艦戰的號角吹的是同一段主題。
   Score 只管「第幾格要發哪些音」，給它離線的音訊環境就能算成檔案（測試用）。 */
import { GFX, QUALITY, TUNE, clamp, mix32, prng, typeOf } from './core';
import { game } from './state';
import { rig, univ } from './universe';
import { flight } from './flight';
import { foes } from './foes';
import { fort } from './fort';
import { moon } from './moon';
import { SR, sfx, synth } from './sound';
import { ui } from './ui';
import { bgm } from './stream';

const BPM = 100,
  STEP = 60 / BPM / 4;
const SCALES = { 小調: [0, 2, 3, 5, 7, 8, 10], 多利: [0, 2, 3, 5, 7, 9, 10], 利底: [0, 2, 4, 6, 7, 9, 11] };
// 調式與八個和弦（音階第幾個音）。前四個是主段，後四個是副段
const TUNES = [
  ['小調', [0, 5, 2, 6], [0, 3, 5, 4]],
  ['小調', [0, 3, 5, 6], [5, 6, 0, 0]],
  ['小調', [0, 6, 5, 6], [3, 0, 5, 4]],
  ['多利', [0, 3, 0, 6], [2, 3, 6, 0]],
  ['利底', [0, 1, 5, 4], [0, 4, 1, 5]],
];
const BEATS = [
  [0, 6, 8, 14, 20],
  [0, 3, 6, 12, 18, 24],
  [0, 8, 12, 14, 20, 28],
  [0, 4, 12, 16, 22],
];
// 每種場面各聲部的音量：鋪底、主題、低音、鼓、弦、號角、琶音
const MOODS = {
  silent: [0, 0, 0, 0, 0, 0, 0],
  calm: [1, 1, 0, 0, 0, 0, 0],
  deep: [0.8, 0.7, 0, 0, 0, 0, 0],
  travel: [0.9, 0, 0.35, 0, 0, 0, 1],
  press: [0.85, 0.7, 0.7, 0.35, 0, 0, 0],
  battle: [0.6, 0.35, 1, 1, 0.8, 0, 0],
  boss: [0.6, 0, 1, 1, 0.9, 1, 0],
  dead: [0.7, 0.35, 0, 0, 0, 0, 0],
};
const PART = ['pad', 'lead', 'bass', 'drum', 'str', 'horn', 'arp'],
  LEVEL = { pad: 0.15, lead: 0.15, bass: 0.18, drum: 0.36, str: 0.26, horn: 0.24, arp: 0.1 };
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
/* 樂器：[長度, 音高, 做法]。鋪底的頻率是 0.25 的倍數，所以四秒一圈剛好接得起來 */
const VOICES = {
  pad: [
    8,
    48,
    (c: any, o: any) => {
      const m = c.createChannelMerger(2);
      m.connect(o);
      [
        [130.5, 131.25, 262],
        [130.25, 131, 261.25],
      ].forEach((L, k) => {
        const f = c.createBiquadFilter();
        f.frequency.value = 760;
        f.Q.value = 0.4;
        f.connect(m, 0, k);
        L.forEach((q, i) => {
          const s = c.createOscillator(),
            g = c.createGain();
          s.type = i < 2 ? 'sawtooth' : 'triangle';
          s.frequency.value = q;
          g.gain.value = i < 2 ? 0.3 : 0.22;
          s.connect(g).connect(f);
          s.start();
        });
      });
    },
  ],
  lead: [
    3.4,
    72,
    (c: any, o: any) => {
      const f = hz(72);
      for (const [k, g, d] of [
        [1, 0.6, 3.2],
        [2.002, 0.22, 2],
        [3.01, 0.1, 1.1],
        [5.43, 0.05, 0.4],
        [0.5, 0.12, 2.6],
      ])
        synth.tone(c, o, { f0: f * k, d, g, a: 0.012 });
    },
  ],
  bass: [
    0.9,
    36,
    (c: any, o: any) => {
      const f = c.createBiquadFilter();
      f.frequency.setValueAtTime(900, 0);
      f.frequency.exponentialRampToValueAtTime(140, 0.5);
      f.Q.value = 2;
      f.connect(o);
      synth.tone(c, f, { type: 'sawtooth', f0: hz(36), d: 0.8, g: 0.5, a: 0.006 });
      synth.tone(c, f, { type: 'sawtooth', f0: hz(36) * 1.005, d: 0.8, g: 0.35, a: 0.006 });
      synth.tone(c, o, { f0: hz(36), d: 0.7, g: 0.5, a: 0.006 });
    },
  ],
  str: [
    0.5,
    60,
    (c: any, o: any) => {
      const f = c.createBiquadFilter();
      f.frequency.setValueAtTime(3000, 0);
      f.frequency.exponentialRampToValueAtTime(700, 0.3);
      f.connect(o);
      for (const k of [0.994, 1, 1.007])
        synth.tone(c, f, { type: 'sawtooth', f0: hz(60) * k, d: 0.42, g: 0.3, a: 0.018 });
    },
  ],
  horn: [
    3,
    48,
    (c: any, o: any) => {
      const f = c.createBiquadFilter();
      f.frequency.setValueAtTime(260, 0);
      f.frequency.linearRampToValueAtTime(1500, 0.32);
      f.frequency.exponentialRampToValueAtTime(420, 2.8);
      f.Q.value = 0.8;
      const w = synth.drive(c, o, 1.6);
      f.connect(w);
      for (const k of [0.996, 1, 1.005])
        synth.tone(c, f, { type: 'sawtooth', f0: hz(48) * k, d: 2.9, g: 0.3, a: 0.09 });
      synth.tone(c, f, { type: 'sawtooth', f0: hz(36), d: 2.9, g: 0.25, a: 0.09 });
    },
  ],
  boom: [
    1.4,
    0,
    (c: any, o: any) => {
      synth.tone(c, o, { f0: 124, f1: 52, d: 1.3, g: 0.9, a: 0.003 });
      synth.hiss(c, o, { f0: 900, f1: 160, d: 0.16, g: 0.5 });
    },
  ],
  tom: [
    0.6,
    0,
    (c: any, o: any) => {
      synth.tone(c, o, { f0: 210, f1: 104, d: 0.5, g: 0.8, a: 0.003 });
      synth.hiss(c, o, { f0: 1800, f1: 400, d: 0.09, g: 0.4 });
    },
  ],
  tick: [0.12, 0, (c: any, o: any) => synth.hiss(c, o, { type: 'highpass', f0: 6500, f1: 8000, d: 0.09, g: 0.5 })],
  clang: [
    0.9,
    0,
    (c: any, o: any) => {
      for (const [f, g, d] of [
        [523, 0.3, 0.7],
        [817, 0.28, 0.5],
        [1291, 0.2, 0.3],
        [2140, 0.14, 0.16],
      ])
        synth.tone(c, o, { type: 'triangle', f0: f, d, g, a: 0.002 });
      synth.hiss(c, o, { type: 'bandpass', f0: 2600, q: 1.5, d: 0.1, g: 0.5 });
    },
  ],
};
class Score {
  declare log: any;
  declare c: any;
  declare inst: any;
  declare n: number;
  declare t0: any;
  declare mood: string;
  declare want: any;
  declare count: number;
  declare tint: number;
  declare last: any;
  declare out: any;
  declare send: any;
  declare lp: any;
  declare bus: any;
  declare echo: any;
  declare seed: any;
  declare root: number;
  declare scale: any;
  declare prog: any;
  declare motif: number[][];
  declare rnd: any;
  declare next: any;
  constructor(c: any, out: any, wet: any, inst: any) {
    this.c = c;
    this.inst = inst;
    this.n = 0;
    this.t0 = c.currentTime + 0.1;
    this.mood = 'silent';
    this.want = null;
    this.count = 0;
    this.tint = 0;
    this.last = {};
    const g = (v: number, ...to: any) => {
      const n = c.createGain();
      n.gain.value = v;
      for (const o of to) if (o) n.connect(o);
      return n;
    };
    this.out = g(1, out);
    this.send = wet && g(0.9, wet);
    // 主題與琶音走附點八分的回音，聽起來才有太空的距離
    const d = c.createDelay(1),
      fb = g(0.42, d),
      lp = c.createBiquadFilter();
    d.delayTime.value = STEP * 3;
    lp.frequency.value = 2200;
    d.connect(lp);
    lp.connect(fb);
    this.lp = c.createBiquadFilter();
    this.lp.frequency.value = 1400;
    this.lp.Q.value = 0.3;
    this.bus = {};
    for (const k of PART) this.bus[k] = g(0, this.out, k === 'bass' || k === 'drum' ? null : this.send);
    lp.connect(this.bus.lead);
    this.echo = g(0.5, d);
    this.lp.connect(this.bus.pad);
    this.key(0);
  }
  // 決定這個恆星系的曲子
  key(seed: number) {
    this.seed = seed;
    const r = prng(mix32(seed, 7, 41, 3, 97));
    r();
    const u = seed ? TUNES[(r() * TUNES.length) | 0] : TUNES[0];
    this.root = 48 + (seed ? [-3, -1, 0, 2, 4, 5][(r() * 6) | 0] : 2);
    this.scale = (SCALES as any)[u[0] as any];
    this.prog = [...u[1], ...u[1], ...u[2], ...u[1]];
    // 主題：一段節奏加一條在音階上慢慢走的線，強拍一定落在和弦裡
    const B = BEATS[(r() * BEATS.length) | 0];
    let d = [2, 4, 4, 7][(r() * 4) | 0];
    this.motif = B.map((s, i) => {
      if (i) d += [-2, -1, -1, 1, 1, 2, 3][(r() * 7) | 0];
      d = clamp(d, 0, 9);
      if (s % 8 === 0) d = [0, 2, 4, 7, 9].reduce((a, b) => (Math.abs(b - d) < Math.abs(a - d) ? b : a));
      return [s, d];
    });
    this.rnd = prng(mix32(seed, 13, 5, 71, 11));
  }
  // 音階第 d 個音是哪個半音，可以超出八度
  deg(d: number) {
    const S = this.scale,
      o = Math.floor(d / 7);
    return this.root + o * 12 + S[d - o * 7];
  }
  // 把音移到 lo 起算的一個八度裡
  fold(m: number, lo: number) {
    return lo + ((((m - lo) % 12) + 12) % 12);
  }
  play(id: string, bus: string, t: number, m: number, g: number, len = 0, rel = 0.05) {
    const v = this.inst[id],
      c = this.c;
    if (!v) return;
    t = Math.max(t, c.currentTime);
    const s = c.createBufferSource(),
      a = c.createGain(),
      dur = v.b.duration;
    s.buffer = v.b;
    if (m) s.playbackRate.value = 2 ** ((m - v.m) / 12);
    if (id === 'pad') {
      s.loop = true;
      s.loopStart = 4;
      s.loopEnd = 8;
      a.gain.setValueAtTime(0, t);
      a.gain.linearRampToValueAtTime(g, t + 1.6);
      a.gain.setValueAtTime(g, t + len);
      a.gain.linearRampToValueAtTime(0, t + len + rel);
      s.start(t, 4 + this.rnd() * 3.9);
      s.stop(t + len + rel);
    } else {
      a.gain.value = g;
      s.start(t);
      if (len && len < dur) {
        a.gain.setValueAtTime(g, t + len);
        a.gain.linearRampToValueAtTime(0, t + len + rel);
        s.stop(t + len + rel);
      }
    }
    s.connect(a).connect(id === 'pad' ? this.lp : this.bus[bus]);
    if (bus === 'lead' || bus === 'arp') a.connect(this.echo);
    s.onended = () => a.disconnect();
    this.count++;
    if (m && this.log) this.log.push([id, m, t]);
  }
  set(mood: string, t: any) {
    const M = (MOODS as any)[mood],
      up = (MOODS as any)[this.mood].reduce((a: any, b: any) => a + b, 0) < M.reduce((a: any, b: any) => a + b, 0);
    this.mood = mood;
    PART.forEach((k, i) =>
      this.bus[k].gain.setTargetAtTime(M[i] * (LEVEL as any)[k], t, mood === 'silent' ? 0.25 : up ? 0.18 : 0.9),
    );
  }
  // 排第 n 格。每拍才換場面、每小節才換曲子，所以永遠落在拍子上
  step(t: any) {
    const n = this.n++,
      s = n % 16,
      p = n % 32,
      k = (n >> 5) % 16;
    if (this.want && this.want !== this.mood && (n % 4 === 0 || this.want === 'silent')) this.set(this.want, t);
    if (this.next != null && s === 0) {
      this.key(this.next);
      this.next = null;
      this.n = 1;
      return this.bar(t, 0, 0, 0);
    }
    this.bar(t, s, p, k);
  }
  bar(t: number, s: number, p: number, k: number) {
    const M = (MOODS as any)[this.mood],
      [pad, lead, bass, drum, str, horn, arp] = M,
      d = this.prog[k],
      dead = this.mood === 'dead',
      r = this.rnd,
      hum = t + r() * 0.009,
      B = STEP * 32;
    if (pad && p === 0) {
      // 殘骸只留空心的五度；平時是三和弦加九度（九度太刺耳的和弦改疊八度）
      for (const [i, q] of (dead ? [0, 4] : [0, 2, 4, this.deg(d + 8) - this.deg(d) === 14 ? 8 : 7]).entries())
        this.play(
          'pad',
          'pad',
          t,
          this.fold(this.deg(d + q), i ? 55 : 43),
          i === 3 ? 0.4 : i ? 0.62 : 0.9,
          B - 0.2,
          1.9,
        );
    }
    if (lead && (dead ? k % 4 === 0 : k % 4 !== 1)) {
      const m = this.motif.find(m => m[0] === p);
      if (m && (r() < (dead ? 0.6 : 0.88) || p === 0)) {
        const v = k % 4 === 3 && p > 15 ? m[1] - 1 : m[1];
        this.play(
          'lead',
          'lead',
          hum,
          this.deg(d + v) + (dead ? 0 : 12) + this.tint,
          (p % 8 ? 0.55 : 0.8) * (0.8 + r() * 0.3),
        );
      }
    }
    if (bass) {
      const w =
          this.mood === 'press' || this.mood === 'travel'
            ? [0, , , , 0, , , , 0, , , , 0, , 4]
            : [0, , 0, 0, , 0, 7, , 0, , 0, 0, , 4, , 6],
        q = w[s];
      if (q != null)
        this.play(
          'bass',
          'bass',
          hum,
          this.fold(this.deg(d + q), q === 7 ? 45 : 33),
          s % 8 ? 0.62 : 0.9,
          STEP * 1.5,
          0.08,
        );
    }
    if (drum) {
      const fill = k % 2 && p >= 24;
      if (this.mood === 'press') {
        if (s === 0 || s === 10) this.play('boom', 'drum', hum, 0, s ? 0.5 : 0.9);
      } else {
        if (this.mood === 'boss' ? s === 0 || s === 3 || s === 8 || s === 11 : s === 0 || s === 6 || s === 10)
          this.play('boom', 'drum', hum, 0, s ? 0.7 : 1);
        if (fill || s === 4 || s === 12 || s === 13 || (s === 7 && r() < 0.5))
          this.play('tom', 'drum', hum, 0, fill ? 0.4 + (p - 24) * 0.05 : s === 13 ? 0.3 : 0.5);
        if (s % 2 === 0) this.play('tick', 'drum', hum, 0, s % 4 ? 0.16 : 0.08);
        if (s === (this.mood === 'boss' ? 8 : 12) && k % 2 === 0) this.play('clang', 'drum', hum, 0, 0.22);
      }
    }
    if (str && ![5, 11, 15].includes(s)) {
      const c = [0, 2, 4, 2, 0, 4, 2, 4][s % 8];
      this.play('str', 'str', hum, this.fold(this.deg(d + c), 60), s % 4 ? 0.5 : 0.85);
    }
    if (horn && k % 2 === 0) {
      // 主題放慢成號角，低八度重疊
      const m = this.motif.filter(m => m[0] % 4 === 0).slice(0, 4),
        i = [0, 8, 16, 24].indexOf(p);
      if (i >= 0 && m[i])
        for (const o of [0, -12])
          this.play('horn', 'horn', hum, this.fold(this.deg(d + m[i][1]), 52) + o, o ? 0.5 : 0.8, STEP * 7.5, 0.3);
    }
    if (arp && s % 2 === 0) {
      const q = [0, 2, 4, 7, 9, 7, 4, 2, 0, 4, 7, 9, 11, 9, 7, 4][p >> 1];
      this.play('lead', 'arp', hum, this.deg(d + q) + 12, s % 8 ? 0.5 : 0.8, STEP * 3, 0.4);
    }
  }
  // 打贏了：把目前的和弦往上收住
  cheer(t: number) {
    [0, 2, 4, 7, 9, 11, 14].forEach((q, i) =>
      this.play('lead', 'lead', t + i * STEP, this.deg(q) + 12, 0.75 - i * 0.05),
    );
    for (const q of [0, 4, 7]) this.play('horn', 'lead', t, this.fold(this.deg(q), 48), 0.3, 1.6, 1);
  }
  // 把 t 以前的格子都排好；落後太多（卡頓、切到背景）就跳過，拍子不會亂掉
  run(t: number) {
    const late = Math.floor((this.c.currentTime - this.t0) / STEP);
    if (late > 1) {
      this.n += late;
      this.t0 += late * STEP;
    }
    while (this.t0 < t) {
      this.step(this.t0);
      this.t0 += STEP;
    }
  }
}
// 每型星球的音色：鋪底有多亮、主題高幾度
/* 自己用一個音訊環境：開選單時音效會整個暫停，配樂則改成隔著門板的悶聲繼續播，調音量才聽得到 */
export const music = {
  shut: undefined as any,
  wet: undefined as any,
  live: undefined as any, // 即時作曲那一條；有錄好的曲子在播時收起來
  bed: undefined as any,
  door: undefined as any,
  master: undefined as any,
  Score,
  MOODS,
  inst: null as any,
  score: null as any,
  c: null as any,
  now: 'silent',
  rec: false,
  heat: 0,
  hush: 0,
  hold: 0,
  vol: 0,
  i0: 100,
  // 算出樂器的音：九個短音，第一次出聲前算好
  async make() {
    const L: Record<string, any> = {};
    for (const k in VOICES) {
      const [d, m, f] = (VOICES as any)[k],
        c = new OfflineAudioContext(k === 'pad' ? 2 : 1, Math.ceil(d * SR), SR);
      f(c, c.destination);
      const b = await c.startRendering();
      let x = 1e-4;
      for (let i = 0; i < b.numberOfChannels; i++) for (const v of b.getChannelData(i)) x = Math.max(x, Math.abs(v));
      for (let i = 0; i < b.numberOfChannels; i++) {
        const a = b.getChannelData(i);
        for (let j = 0; j < a.length; j++) a[j] *= 0.9 / x;
      }
      L[k] = { b, m };
    }
    return (this.inst = L);
  },
  // 瀏覽器規定要在玩家按下的當下才能開聲音，所以由 sfx.unlock 呼叫
  unlock() {
    if (!window.OfflineAudioContext || !window.AudioContext) return;
    if (!this.c) {
      const c = (this.c = new AudioContext({ latencyHint: 'playback' })),
        g = (v: number) => {
          const n = c.createGain();
          n.gain.value = v;
          return n;
        };
      this.master = g(0);
      this.door = c.createBiquadFilter();
      this.door.frequency.value = 18000;
      const cp = c.createDynamicsCompressor();
      cp.threshold.value = -12;
      cp.ratio.value = 4;
      this.bed = g(1);
      this.live = g(1);
      this.live.connect(this.master);
      bgm.join(c, this.master);
      this.master.connect(this.door).connect(cp).connect(this.bed).connect(c.destination);
      if (GFX !== QUALITY.low) {
        const ir = c.createBuffer(2, c.sampleRate * 3, c.sampleRate);
        for (let k = 0; k < 2; k++) {
          const d = ir.getChannelData(k);
          let y = 0;
          for (let i = 0; i < d.length; i++) {
            y += (Math.random() * 2 - 1 - y) * 0.35;
            d[i] = y * Math.pow(1 - i / d.length, 2.6);
          }
        }
        this.wet = c.createConvolver();
        this.wet.buffer = ir;
        this.wet.connect(this.live);
      }
      this.make();
    }
    if (this.c.state !== 'running' && !document.hidden) this.c.resume();
    bgm.wake();
  },
  // 大爆炸時退到一半以下，兩秒內慢慢回來
  dip(k = 0.4) {
    if (!this.c) return;
    const g = this.bed.gain,
      t = this.c.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(k, t, 0.04);
    g.setTargetAtTime(1, t + 0.6, 0.5);
  },
  hide(on: any) {
    if (this.c) on ? this.c.suspend() : this.c.resume();
    bgm.hide(on);
  },
  // 現在該是什麼場面
  mood() {
    const M = game.mode;
    if (M === 'critical' || this.hush > 0) return 'silent';
    if (M === 'dead' || M === 'void') return 'dead';
    if (rig.mode === 'warp' || flight.burn > 0.6) return 'travel';
    if (fort.on && fort.st.stage) return fort.s ? 'boss' : 'battle';
    if (fort.on) return 'press';
    if (foes.crew().length) return 'battle';
    if (this.heat > (this.now === 'press' ? 0.7 : 2.5) || moon.L.some(m => m.st === 'fall')) return 'press';
    return univ.focus ? 'calm' : 'deep';
  },
  update(rd: number) {
    const i = game.integrity;
    this.heat = (this.heat + clamp(this.i0 - i, 0, 6)) * Math.exp(-rd / 7);
    this.i0 = i;
    this.hush = game.mode === 'critical' ? 5 : Math.max(0, this.hush - rd);
    // 場面變緩和時多等一下，免得一波剛清完就停、下一波又響
    const m = this.mood(),
      hot = (k: string) => k === 'battle' || k === 'boss';
    if (m === this.now || !hot(this.now) || hot(m) || m === 'silent' || m === 'travel') this.hold = 2.2;
    else if ((this.hold -= rd) > 0) return this.go();
    const won = hot(this.now) && (m === 'calm' || m === 'press' || m === 'deep') && game.mode === 'play';
    this.now = m;
    this.go(won);
  },
  go(won?: any) {
    const c = this.c;
    if (!c || !this.inst) return;
    const t = c.currentTime,
      // 配樂是合成的，疊在真實錄音底下要小聲一點才不搶
      v = sfx.muted ? 0 : (TUNE.music as any) * (sfx.source.laser === 'file' ? 0.5 : 0.9),
      shut = ui.on && !ui.title;
    if (v !== this.vol) this.master.gain.setTargetAtTime((this.vol = v), t, 0.08);
    if (shut !== this.shut) this.door.frequency.setTargetAtTime((this.shut = shut) ? 480 : 18000, t, 0.12);
    bgm.want(v ? this.now : 'silent');
    const rec = bgm.on;
    if (rec !== this.rec) this.live.gain.setTargetAtTime((this.rec = rec) ? 0 : 1, t, 0.6);
    if (!v) return;
    const S = (this.score ||= new Score(c, this.live, this.wet, this.inst)),
      s = univ.star.home ? 0 : univ.star.seed | 0,
      T = typeOf(univ.focus || { type: 0 }).music;
    if (S.seed !== s) S.count ? (S.next = s) : S.key(s);
    if (S.tone !== T) {
      S.tone = T;
      S.tint = T[1];
      S.lp.frequency.setTargetAtTime(T[0], t, 1.5);
    }
    S.want = this.now;
    // 錄好的曲子完全接手之後就不必再作曲；要用時從現在的拍子接著走
    if (rec && t - bgm.since > 4) return;
    if (won) S.cheer(t + 0.05);
    S.run(t + 0.4);
  },
};
