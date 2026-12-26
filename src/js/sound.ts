/* ───────────── 音效 ─────────────
   SoundManager.play(name)：優先使用 ./sfx/<name>.ogg（或 .m4a），缺檔、壞檔就用程序化合成；
   兩種來源最後都是 AudioBuffer，播放時統一套用 ±8% 隨機 playbackRate。 */
import { Q, TUNE, rnd } from './core';
import { assets, bytes } from './assets';
import { music } from './music';

export const SR = 44100;
export const synth = {
  async render(d: number, build: any) {
    const c = new OfflineAudioContext(2, Math.ceil(d * SR), SR);
    build(c, c.destination);
    return c.startRendering();
  },
  noise(c: any, d = 2) {
    const b = c.createBuffer(2, d * SR, SR);
    for (let k = 0; k < 2; k++) {
      const x = b.getChannelData(k);
      for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1;
    }
    const s = c.createBufferSource();
    s.buffer = b;
    s.loop = true;
    return s;
  },
  env(c: any, g: any, t: number, d: any, a: number) {
    const v = c.createGain();
    v.gain.setValueAtTime(1e-4, 0);
    v.gain.setValueAtTime(1e-4, t);
    v.gain.exponentialRampToValueAtTime(g, t + a);
    v.gain.exponentialRampToValueAtTime(1e-4, t + d);
    return v;
  },
  tone(c: any, o: any, { type = 'sine', f0, f1 = f0, t = 0, d, g, a = 0.004 }: any) {
    const s = c.createOscillator(),
      v = this.env(c, g, t, d, a);
    s.type = type;
    s.frequency.setValueAtTime(f0, t);
    s.frequency.exponentialRampToValueAtTime(f1, t + d);
    s.connect(v).connect(o);
    s.start(t);
    s.stop(t + d);
  },
  hiss(c: any, o: any, { type = 'lowpass', f0, f1 = f0, q = 0.7, t = 0, d, g, a = 0.003 }: any) {
    const s = this.noise(c),
      f = c.createBiquadFilter(),
      v = this.env(c, g, t, d, a);
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + d);
    s.connect(f).connect(v).connect(o);
    s.start(t);
    s.stop(t + d);
  },
  drive(c: any, o: any, k: number) {
    const w = c.createWaveShaper(),
      x = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) x[i] = Math.tanh((i / 512 - 1) * k);
    w.curve = x;
    w.connect(o);
    return w;
  },
  crackle(c: any, o: any, { t, d, n, g }: any) {
    for (let i = 0; i < n; i++) {
      const u = Math.pow(Math.random(), 1.6);
      this.hiss(c, o, {
        type: 'bandpass',
        f0: rnd(500, 3800),
        q: 4,
        t: t + u * d,
        d: rnd(0.015, 0.07),
        g: g * (1 - u) * rnd(0.3, 1),
      });
    }
  },
  // 持續高熱嗡鳴：所有成分皆為 2 秒週期，取第二個週期 → 無縫循環
  async laser() {
    const b = await this.render(4, (c: any, o: any) => {
      const lp = c.createBiquadFilter(),
        am = c.createGain(),
        osc = (f: number, g: number, dst: any, type = 'sine') => {
          const s = c.createOscillator(),
            v = c.createGain();
          s.type = type;
          s.frequency.value = f;
          v.gain.value = g;
          s.connect(v).connect(dst);
          s.start();
          return s;
        };
      lp.frequency.value = 1050;
      lp.Q.value = 2;
      am.gain.value = 0.7;
      osc(24, 0.3, am.gain);
      lp.connect(am).connect(o);
      [55, 110.5, 165, 221.5].forEach((f, i) => osc(f, 0.24 / (i + 1), lp, 'sawtooth'));
      osc(55, 0.34, o);
      const w = osc(1320, 0.03, o),
        l = c.createOscillator(),
        lg = c.createGain();
      l.frequency.value = 3.5;
      lg.gain.value = 26;
      l.connect(lg).connect(w.frequency);
      l.start();
      const n = this.noise(c),
        bp = c.createBiquadFilter(),
        ng = c.createGain();
      bp.type = 'bandpass';
      bp.frequency.value = 3900;
      bp.Q.value = 0.7;
      ng.gain.value = 0.16;
      osc(31, 0.09, ng.gain);
      n.connect(bp).connect(ng).connect(o);
      n.start();
    });
    const r = new AudioBuffer({ numberOfChannels: 2, length: 2 * SR, sampleRate: SR });
    for (let k = 0; k < 2; k++) r.copyToChannel(b.getChannelData(k).subarray(2 * SR, 4 * SR), k);
    return r;
  },
  // 0–0.76 秒蓄能 → 躍遷轟鳴
  jump() {
    return this.render(3.6, (c: any, o: any) => {
      const x = this.drive(c, o, 2);
      this.tone(c, o, { type: 'sawtooth', f0: 48, f1: 420, d: 0.74, g: 0.15, a: 0.55 });
      this.tone(c, o, { f0: 90, f1: 900, d: 0.74, g: 0.2, a: 0.6 });
      this.hiss(c, o, { type: 'bandpass', f0: 300, f1: 4200, q: 1.5, d: 0.74, g: 0.3, a: 0.6 });
      this.tone(c, x, { f0: 120, f1: 26, t: 0.76, d: 1.6, g: 0.9 });
      this.hiss(c, x, { f0: 6000, f1: 160, t: 0.76, d: 2.6, g: 0.5, a: 0.02 });
      [220, 330, 495].forEach(f => this.tone(c, o, { f0: f, f1: f * 0.5, t: 0.81, d: 2.5, g: 0.07, a: 0.3 }));
    });
  },
  missile() {
    return this.render(1.7, (c: any, o: any) => {
      const x = this.drive(c, o, 2.2);
      this.tone(c, x, { f0: 135, f1: 34, d: 0.75, g: 0.9 });
      this.hiss(c, x, { f0: 2600, f1: 110, d: 0.9, g: 0.62 });
      this.hiss(c, o, { type: 'highpass', f0: 3000, d: 0.05, g: 0.4 });
      this.hiss(c, o, { f0: 320, f1: 60, t: 0.08, d: 1.5, g: 0.4, a: 0.08 });
    });
  },
  asteroid() {
    return this.render(3.8, (c: any, o: any) => {
      const x = this.drive(c, o, 3);
      this.tone(c, x, { f0: 88, f1: 21, d: 2.1, g: 1 });
      this.tone(c, x, { type: 'triangle', f0: 170, f1: 30, d: 0.55, g: 0.7 });
      this.hiss(c, x, { f0: 3800, f1: 70, d: 1.5, g: 0.8 });
      this.hiss(c, o, { f0: 420, f1: 42, t: 0.12, d: 3.6, g: 0.75, a: 0.12 });
      this.crackle(c, o, { t: 0.15, d: 2.6, n: 46, g: 0.35 });
    });
  },
  // 0–0.13 秒抽氣 → 極短真空 → 0.16 秒引爆
  antimatter() {
    return this.render(4, (c: any, o: any) => {
      const s = this.noise(c),
        f = c.createBiquadFilter(),
        v = c.createGain();
      f.type = 'bandpass';
      f.Q.value = 2.4;
      f.frequency.setValueAtTime(240, 0);
      f.frequency.exponentialRampToValueAtTime(5200, 0.13);
      v.gain.setValueAtTime(0.002, 0);
      v.gain.exponentialRampToValueAtTime(0.75, 0.128);
      v.gain.linearRampToValueAtTime(0, 0.135);
      s.connect(f).connect(v).connect(o);
      s.start();
      s.stop(0.14);
      const w = c.createOscillator(),
        wv = c.createGain();
      w.frequency.setValueAtTime(90, 0);
      w.frequency.exponentialRampToValueAtTime(1500, 0.13);
      wv.gain.setValueAtTime(0.002, 0);
      wv.gain.exponentialRampToValueAtTime(0.3, 0.128);
      wv.gain.linearRampToValueAtTime(0, 0.135);
      w.connect(wv).connect(o);
      w.start();
      w.stop(0.14);
      const x = this.drive(c, o, 2.8),
        t = 0.16;
      this.tone(c, x, { f0: 74, f1: 17, t, d: 2.8, g: 1 });
      this.hiss(c, x, { f0: 7000, f1: 90, t, d: 1.7, g: 0.75 });
      [311, 466, 739, 1108].forEach((f, i) =>
        this.tone(c, o, { f0: f * 1.9, f1: f * 0.22, t: t + i * 0.012, d: 1.5 + i * 0.25, g: 0.15 }),
      );
      this.hiss(c, o, { type: 'bandpass', f0: 2600, f1: 130, q: 5, t: t + 0.05, d: 3, g: 0.5, a: 0.1 });
    });
  },
  // 黑洞：低沉的和弦，上面有氣流一圈一圈掃過；所有成分都以 2 秒為週期
  blackhole() {
    return this.loop((c: any, o: any) => {
      const x = this.drive(c, o, 1.6);
      [
        [36.5, 0.6],
        [38, 0.45],
        [55, 0.4],
        [73.5, 0.24],
        [111, 0.12],
      ].forEach(([f, g]) => this.osc(c, x, 'sine', f, g));
      const w = this.band(c, x, 'bandpass', 260, 9, 1.3);
      this.osc(c, w.b.frequency, 'sine', 2, 150);
    });
  },
  // 快門：鋼板撞擊與殘響，接著液壓洩氣打開
  shutter() {
    return this.render(1.9, (c: any, o: any) => {
      const x = this.drive(c, o, 2.6);
      this.tone(c, x, { f0: 120, f1: 30, t: 0.08, d: 0.5, g: 1 });
      this.hiss(c, x, { f0: 5200, f1: 180, t: 0.08, d: 0.22, g: 0.8 });
      [
        [171, 0.5, 1.1],
        [263, 0.42, 0.9],
        [418, 0.3, 0.8],
        [677, 0.22, 0.6],
        [1093, 0.16, 0.42],
        [1764, 0.1, 0.28],
      ].forEach(([f, g, d]) => this.tone(c, o, { f0: f, f1: f * 0.985, t: 0.08, d, g, a: 0.002 }));
      this.crackle(c, o, { t: 0.12, d: 0.5, n: 16, g: 0.3 });
      this.hiss(c, o, { type: 'bandpass', f0: 900, f1: 3600, q: 1.2, t: 0.58, d: 0.75, g: 0.34, a: 0.06 });
      this.tone(c, o, { type: 'sawtooth', f0: 62, f1: 118, t: 0.58, d: 0.62, g: 0.09, a: 0.08 });
    });
  },
  // 變形：伺服馬達拉升、一連串鎖扣咬合、最後重重卡定
  morph() {
    return this.render(1.9, (c: any, o: any) => {
      const x = this.drive(c, o, 1.8);
      this.tone(c, o, { type: 'sawtooth', f0: 70, f1: 310, d: 0.76, g: 0.12, a: 0.1 });
      this.tone(c, o, { type: 'triangle', f0: 140, f1: 620, d: 0.76, g: 0.12, a: 0.16 });
      this.hiss(c, o, { type: 'bandpass', f0: 500, f1: 2600, q: 2, d: 0.72, g: 0.16, a: 0.16 });
      [0.1, 0.2, 0.3, 0.4, 0.5, 0.59, 0.68].forEach((t, i) => {
        this.hiss(c, x, { type: 'bandpass', f0: 1900 + i * 260, q: 3, t, d: 0.05, g: 0.55 });
        this.tone(c, x, { f0: 310 + i * 46, f1: 140, t, d: 0.09, g: 0.3 });
        this.tone(c, o, { f0: 1480 + i * 170, t, d: 0.12, g: 0.05 });
      });
      this.tone(c, x, { f0: 130, f1: 34, t: 0.8, d: 0.6, g: 1 });
      this.hiss(c, x, { f0: 4200, f1: 160, t: 0.8, d: 0.25, g: 0.7 });
      [
        [233, 0.3, 0.8],
        [349, 0.24, 0.65],
        [622, 0.14, 0.5],
      ].forEach(([f, g, d]) => this.tone(c, o, { f0: f, t: 0.8, d, g }));
    });
  },
  // 低空風聲：兩層濾過的噪音，取第二個週期 → 無縫循環
  async wind() {
    const b = await this.render(4, (c: any, o: any) => {
      for (const [f, q, g, lf, ld] of [
        [320, 0.8, 0.9, 0.5, 120],
        [1500, 1.6, 0.34, 1, 500],
      ]) {
        const n = this.noise(c),
          bp = c.createBiquadFilter(),
          v = c.createGain(),
          l = c.createOscillator(),
          lg = c.createGain();
        bp.type = 'bandpass';
        bp.frequency.value = f;
        bp.Q.value = q;
        v.gain.value = g;
        l.frequency.value = lf;
        lg.gain.value = ld;
        l.connect(lg).connect(bp.frequency);
        l.start();
        n.connect(bp).connect(v).connect(o);
        n.start();
      }
    });
    const r = new AudioBuffer({ numberOfChannels: 2, length: 2 * SR, sampleRate: SR });
    for (let k = 0; k < 2; k++) r.copyToChannel(b.getChannelData(k).subarray(2 * SR, 4 * SR), k);
    return r;
  },
  // 衝刺：短促的噴發加上往上竄的氣流
  dash() {
    return this.render(1.1, (c: any, o: any) => {
      const x = this.drive(c, o, 2);
      this.tone(c, x, { f0: 150, f1: 44, d: 0.45, g: 0.8 });
      this.hiss(c, x, { f0: 5200, f1: 420, d: 0.75, g: 0.7, a: 0.012 });
      this.hiss(c, o, { type: 'bandpass', f0: 600, f1: 3800, q: 1.4, d: 0.38, g: 0.4, a: 0.06 });
    });
  },
  // 機甲瞬間噴射：極短的爆氣，尾巴收得很快
  boost() {
    return this.render(0.6, (c: any, o: any) => {
      const x = this.drive(c, o, 2.4);
      this.hiss(c, x, { type: 'highpass', f0: 2400, d: 0.05, g: 0.6 });
      this.hiss(c, x, { f0: 6800, f1: 300, d: 0.3, g: 0.8, a: 0.004 });
      this.tone(c, x, { f0: 210, f1: 46, d: 0.2, g: 0.9 });
      this.hiss(c, o, { type: 'bandpass', f0: 900, f1: 3600, q: 2, t: 0.03, d: 0.28, g: 0.3, a: 0.05 });
      this.tone(c, o, { type: 'sawtooth', f0: 520, f1: 1300, t: 0.02, d: 0.12, g: 0.06, a: 0.03 });
    });
  },
  // 武裝重組：伺服馬達一聲，接著「喀、喀、鏘」三段卡榫，時間對上零件就位
  rack() {
    return this.render(0.75, (c: any, o: any) => {
      const x = this.drive(c, o, 2);
      this.tone(c, o, { type: 'sawtooth', f0: 240, f1: 760, d: 0.2, g: 0.07, a: 0.02 });
      this.hiss(c, o, { type: 'bandpass', f0: 1400, f1: 4200, q: 3, d: 0.18, g: 0.16, a: 0.03 });
      [
        [0.125, 2300, 420, 0.4],
        [0.185, 2700, 520, 0.45],
        [0.248, 1500, 190, 0.9],
      ].forEach(([t, f, b, g]) => {
        this.hiss(c, x, { type: 'bandpass', f0: f, q: 2.6, t, d: 0.045, g });
        this.tone(c, x, { f0: b, f1: b * 0.45, t, d: 0.08, g: g * 0.6 });
      });
      [1240, 2090, 3170].forEach((f, i) => this.tone(c, o, { f0: f, t: 0.25, d: 0.34 - i * 0.07, g: 0.06 }));
    });
  },
  // 光刃：劃破空氣的尖嘯加上金屬餘音
  blade() {
    return this.render(1.3, (c: any, o: any) => {
      const x = this.drive(c, o, 2);
      this.hiss(c, o, { type: 'bandpass', f0: 700, f1: 7200, q: 1.6, d: 0.17, g: 0.9, a: 0.07 });
      this.hiss(c, o, { type: 'bandpass', f0: 6800, f1: 900, q: 1.8, t: 0.13, d: 0.4, g: 0.7 });
      this.tone(c, x, { type: 'sawtooth', f0: 190, f1: 980, d: 0.16, g: 0.25, a: 0.05 });
      this.tone(c, x, { type: 'sawtooth', f0: 900, f1: 90, t: 0.14, d: 0.4, g: 0.35 });
      [1870, 2790, 4180].forEach((f, i) =>
        this.tone(c, o, { f0: f, f1: f * 0.97, t: 0.13, d: 0.9 - i * 0.2, g: 0.1 - i * 0.02 }),
      );
    });
  },
  // 敵彈：乾而短的「啪」一聲往下掉
  bolt() {
    return this.render(0.5, (c: any, o: any) => {
      const x = this.drive(c, o, 2.4);
      this.tone(c, x, { type: 'square', f0: 1350, f1: 170, d: 0.16, g: 0.35 });
      this.tone(c, x, { f0: 420, f1: 70, d: 0.22, g: 0.6 });
      this.hiss(c, o, { type: 'bandpass', f0: 3400, f1: 700, q: 1.2, d: 0.13, g: 0.5 });
    });
  },
  // 被瞄準：兩聲急促的簧片
  warn() {
    return this.render(0.6, (c: any, o: any) => {
      for (const t of [0, 0.16]) {
        this.tone(c, o, { type: 'square', f0: 740, f1: 735, t, d: 0.1, g: 0.28, a: 0.006 });
        this.tone(c, o, { type: 'triangle', f0: 1480, f1: 1475, t, d: 0.1, g: 0.3, a: 0.006 });
      }
    });
  },
  // 護盾中彈：悶響外面裹一層玻璃般的泛音
  // 警報：兩個音高交替，帶一點喇叭的破音
  siren() {
    return this.render(2.6, (c: any, o: any) => {
      const bp = c.createBiquadFilter(),
        v = c.createGain();
      bp.type = 'bandpass';
      bp.frequency.value = 900;
      bp.Q.value = 0.8;
      v.gain.value = 0.55;
      bp.connect(v).connect(o);
      const dr = this.drive(c, bp, 3);
      for (let i = 0; i < 3; i++) {
        this.tone(c, dr, { type: 'sawtooth', f0: 392, f1: 466, t: i * 0.8, d: 0.42, g: 0.3, a: 0.03 });
        this.tone(c, dr, { type: 'sawtooth', f0: 311, f1: 294, t: i * 0.8 + 0.38, d: 0.42, g: 0.3, a: 0.03 });
      }
    });
  },
  // 主砲蓄力：低頻往上爬，最後 0.6 秒開始抖
  charge() {
    return this.render(3.5, (c: any, o: any) => {
      this.tone(c, o, { f0: 38, f1: 150, d: 3.45, g: 0.5, a: 3 });
      this.tone(c, this.drive(c, o, 1.5), { type: 'sawtooth', f0: 57, f1: 228, d: 3.45, g: 0.09, a: 3.2 });
      this.hiss(c, o, { type: 'bandpass', f0: 300, f1: 5200, q: 3, d: 3.45, g: 0.22, a: 3.1 });
      for (let i = 0; i < 9; i++) this.tone(c, o, { type: 'square', f0: 620, t: 2.75 + i * 0.075, d: 0.05, g: 0.07 });
    });
  },
  // 大型機的分段爆炸：三次爆裂，一次比一次低，最後是碎片
  burst() {
    return this.render(2.4, (c: any, o: any) => {
      const dr = this.drive(c, o, 2.2);
      [
        [0, 1700, 0.55],
        [0.13, 1100, 0.6],
        [0.34, 700, 0.75],
      ].forEach(([t, f, g]) => {
        this.hiss(c, dr, { f0: f, f1: 70, t, d: 0.7 + t, g });
        this.tone(c, dr, { f0: 120 - t * 120, f1: 27, t, d: 0.6 + t, g: g * 0.9 });
      });
      this.crackle(c, o, { t: 0.3, d: 1.7, n: 34, g: 0.3 });
    });
  },
  shield() {
    return this.render(1.4, (c: any, o: any) => {
      const x = this.drive(c, o, 2);
      this.tone(c, x, { f0: 170, f1: 42, d: 0.45, g: 1 });
      this.hiss(c, x, { f0: 2400, f1: 240, d: 0.3, g: 0.5 });
      [613, 927, 1391, 2087].forEach((f, i) =>
        this.tone(c, o, { f0: f * 1.05, f1: f * 0.93, t: i * 0.006, d: 1.1 - i * 0.2, g: 0.17 - i * 0.03 }),
      );
    });
  },
  // 持續音的共用做法：所有成分都以 2 秒為週期，算 4 秒只取後半，接起來沒有縫
  async loop(build: any) {
    const b = await this.render(4, build),
      r = new AudioBuffer({ numberOfChannels: 2, length: 2 * SR, sampleRate: SR });
    for (let k = 0; k < 2; k++) r.copyToChannel(b.getChannelData(k).subarray(2 * SR, 4 * SR), k);
    return r;
  },
  osc(c: any, dst: any, type: string, f: number, g: number) {
    const s = c.createOscillator(),
      v = c.createGain();
    s.type = type;
    s.frequency.value = f;
    v.gain.value = g;
    s.connect(v).connect(dst);
    s.start();
    return s;
  },
  band(c: any, dst: any, type: string, f: number, q: number, g: number) {
    const n = this.noise(c),
      b = c.createBiquadFilter(),
      v = c.createGain();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    v.gain.value = g;
    n.connect(b).connect(v).connect(dst);
    n.start();
    return { v, b };
  },
  // 穿甲棒：一記乾裂的音爆，接著整根鎢棒貫入地殼的金屬長鳴
  rod() {
    return this.render(2.6, (c: any, o: any) => {
      const x = this.drive(c, o, 3);
      this.hiss(c, x, { type: 'highpass', f0: 5200, f1: 1800, d: 0.045, g: 1, a: 0.001 });
      this.tone(c, x, { f0: 520, f1: 30, d: 0.5, g: 1, a: 0.002 });
      this.tone(c, x, { type: 'triangle', f0: 96, f1: 24, t: 0.03, d: 1.3, g: 0.8 });
      [
        [1187, 0.9, 0.17],
        [1779, 0.7, 0.12],
        [2893, 0.5, 0.09],
        [4310, 0.32, 0.06],
        [611, 1.5, 0.15],
      ].forEach(([f, d, g]) => this.tone(c, o, { f0: f, f1: f * 0.94, t: 0.012, d, g, a: 0.002 }));
      this.hiss(c, x, { f0: 1500, f1: 70, t: 0.05, d: 1.6, g: 0.5, a: 0.03 });
      this.crackle(c, o, { t: 0.2, d: 1.4, n: 20, g: 0.2 });
    });
  },
  // 切割環：鋸齒咬岩的顆粒感，上面壓一層緊繃的金屬尖鳴
  cutter() {
    return this.loop((c: any, o: any) => {
      const x = this.drive(c, o, 2),
        am = c.createGain();
      am.gain.value = 0.55;
      this.osc(c, am.gain, 'sawtooth', 27, 0.42);
      am.connect(x);
      this.band(c, am, 'bandpass', 2300, 1.1, 0.8);
      this.band(c, am, 'bandpass', 620, 1.4, 0.6);
      this.osc(c, am, 'sawtooth', 81, 0.24);
      this.osc(c, o, 'sine', 40.5, 0.34);
      [1296, 1944.5, 2917].forEach((f, i) => {
        const s = this.osc(c, o, 'triangle', f, 0.055 / (i + 1));
        this.osc(c, s.frequency, 'sine', 6.5 + i, 18);
      });
    });
  },
  // 冰凍射線：高而薄的玻璃共鳴、寒氣的嘶聲，夾著細碎的結冰聲
  freeze() {
    return this.loop((c: any, o: any) => {
      [1568, 2093.5, 2637, 3951].forEach((f, i) => {
        const g = c.createGain();
        g.gain.value = 0.1 / (1 + i * 0.4);
        g.connect(o);
        this.osc(c, g, 'sine', f, 1);
        this.osc(c, g, 'sine', f + 2.5 + i, 0.8);
        this.osc(c, g.gain, 'sine', 1.5 + i, 0.05 / (1 + i * 0.4));
      });
      this.band(c, o, 'highpass', 5200, 0.7, 0.16);
      const w = this.band(c, o, 'bandpass', 900, 2.2, 0.34);
      this.osc(c, w.b.frequency, 'sine', 0.5, 320);
      this.osc(c, o, 'sine', 65.5, 0.16);
      for (let i = 0; i < 17; i++) {
        const t = 0.02 + i * 0.113 + rnd(0, 0.05),
          f0 = rnd(3200, 7600),
          g = rnd(0.05, 0.22);
        for (const u of [0, 2]) this.tone(c, o, { f0, f1: f0 * 0.8, t: t + u, d: rnd(0.03, 0.06), g, a: 0.001 });
      }
    });
  },
  // 旋管機砲：馬達低鳴加上一秒十六發的連擊，每一發都有乾脆的起頭
  gatling() {
    return this.loop((c: any, o: any) => {
      const x = this.drive(c, o, 2.6);
      this.osc(c, o, 'sawtooth', 116, 0.05);
      this.osc(c, o, 'sine', 58, 0.14);
      this.band(c, o, 'bandpass', 3100, 1.5, 0.05);
      const G = Array.from({ length: 32 }, (_, i) => (i % 6 ? rnd(0.75, 0.95) : 1.15));
      for (let u = 0; u < 64; u++) {
        const t = u / 16 + 0.001,
          g = G[u % 32],
          b = (u % 32) % 6 === 0;
        this.tone(c, x, { f0: b ? 230 : 310, f1: 48, t, d: 0.055, g: 0.75 * g, a: 0.001 });
        this.hiss(c, x, { f0: 5200, f1: 700, t, d: 0.04, g: 0.6 * g, a: 0.001 });
        if (b) this.hiss(c, o, { type: 'bandpass', f0: 1500, f1: 420, q: 1.2, t, d: 0.12, g: 0.4 });
      }
    });
  },
  // 震盪樁：液壓一沉、重錘砸下，地底傳回來的悶響
  quake() {
    return this.render(1.9, (c: any, o: any) => {
      const x = this.drive(c, o, 2.8);
      this.tone(c, x, { f0: 112, f1: 22, d: 1.2, g: 1, a: 0.002 });
      this.tone(c, x, { type: 'square', f0: 240, f1: 52, d: 0.13, g: 0.4, a: 0.001 });
      [417, 683, 1093].forEach((f, i) =>
        this.tone(c, o, { f0: f, f1: f * 0.9, d: 0.55 - i * 0.12, g: 0.17 - i * 0.04, a: 0.001 }),
      );
      this.hiss(c, x, { f0: 2600, f1: 120, d: 0.35, g: 0.6 });
      this.hiss(c, o, { f0: 210, f1: 38, t: 0.1, d: 1.7, g: 0.75, a: 0.12 });
      this.hiss(c, o, { type: 'bandpass', f0: 3600, f1: 5200, q: 1.6, t: 0.24, d: 0.16, g: 0.1, a: 0.05 });
    });
  },
  // 裂縫連鎖噴發：一串由近到遠的爆裂，底下是持續的地鳴
  erupt() {
    return this.render(3.4, (c: any, o: any) => {
      const x = this.drive(c, o, 2.6);
      this.tone(c, x, { f0: 62, f1: 19, d: 3, g: 0.8, a: 0.03 });
      this.hiss(c, x, { f0: 900, f1: 60, d: 3.1, g: 0.6, a: 0.05 });
      for (let i = 0; i < 13; i++) {
        const t = i * 0.12 + rnd(0, 0.05),
          g = 0.62 * (1 - i / 17);
        this.tone(c, x, { f0: rnd(130, 210), f1: 36, t, d: 0.4, g });
        this.hiss(c, x, { f0: rnd(2400, 4200), f1: 200, t, d: 0.3, g: g * 0.8 });
      }
      this.crackle(c, o, { t: 0.1, d: 2.8, n: 60, g: 0.3 });
    });
  },
  // 日冕：電漿從遠處落下的滑音，抵達後變成翻滾的咆哮，最後斷開
  flare() {
    return this.render(4.3, (c: any, o: any) => {
      const x = this.drive(c, o, 2);
      this.tone(c, o, { f0: 1650, f1: 210, d: 0.85, g: 0.16, a: 0.4 });
      this.hiss(c, o, { type: 'bandpass', f0: 5200, f1: 700, q: 1.6, d: 0.9, g: 0.4, a: 0.6 });
      const m = c.createGain(),
        am = c.createGain();
      m.gain.setValueAtTime(1e-3, 0);
      m.gain.setValueAtTime(1e-3, 0.72);
      m.gain.exponentialRampToValueAtTime(1, 0.86);
      m.gain.setValueAtTime(1, 3.5);
      m.gain.exponentialRampToValueAtTime(1e-3, 4.1);
      am.gain.value = 0.7;
      this.osc(c, am.gain, 'sine', 7.3, 0.22);
      this.osc(c, am.gain, 'sine', 11.9, 0.14);
      am.connect(m).connect(x);
      this.band(c, am, 'lowpass', 520, 1.2, 0.9);
      const w = this.band(c, am, 'bandpass', 1500, 1.3, 0.55);
      this.osc(c, w.b.frequency, 'sine', 1.9, 800);
      [43, 64.7, 86.4].forEach((f, i) => this.osc(c, am, 'sawtooth', f, 0.26 / (i + 1)));
      this.tone(c, x, { f0: 150, f1: 28, t: 0.78, d: 1, g: 1 });
      this.hiss(c, o, { type: 'bandpass', f0: 900, f1: 6400, q: 2, t: 3.6, d: 0.45, g: 0.45, a: 0.02 });
      this.crackle(c, o, { t: 0.9, d: 2.7, n: 50, g: 0.24 });
    });
  },
  // 獵機離架：小渦輪拉高轉速
  drone() {
    return this.render(0.8, (c: any, o: any) => {
      this.tone(c, o, { type: 'sawtooth', f0: 240, f1: 1180, d: 0.42, g: 0.2, a: 0.03 });
      this.tone(c, o, { type: 'triangle', f0: 480, f1: 2350, d: 0.42, g: 0.16, a: 0.03 });
      this.hiss(c, o, { type: 'bandpass', f0: 1200, f1: 5200, q: 1.4, d: 0.5, g: 0.5, a: 0.02 });
      this.tone(c, o, { f0: 180, f1: 70, d: 0.12, g: 0.6, a: 0.001 });
      this.tone(c, o, { type: 'sawtooth', f0: 1180, f1: 760, t: 0.36, d: 0.4, g: 0.08, a: 0.05 });
    });
  },
  // 崩解前的升壓：1.76 秒，斷掉之後才炸開（炸開是 collapse）
  rise() {
    return this.render(1.8, (c: any, o: any) => {
      const R = (type: string, f0: number, f1: number, g: number) => {
        const s = c.createOscillator(),
          v = c.createGain();
        s.type = type;
        s.frequency.setValueAtTime(f0, 0);
        s.frequency.exponentialRampToValueAtTime(f1, 1.72);
        v.gain.setValueAtTime(0.004, 0);
        v.gain.exponentialRampToValueAtTime(g, 1.7);
        v.gain.linearRampToValueAtTime(0, 1.74);
        s.connect(v).connect(o);
        s.start();
        s.stop(1.76);
      };
      R('sawtooth', 32, 196, 0.22);
      R('sine', 48, 392, 0.35);
      R('triangle', 64, 830, 0.12);
      this.crackle(c, o, { t: 0, d: 1.7, n: 36, g: 0.4 });
      const n = this.noise(c),
        f = c.createBiquadFilter(),
        v = c.createGain();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(130, 0);
      f.frequency.exponentialRampToValueAtTime(3600, 1.72);
      v.gain.setValueAtTime(0.01, 0);
      v.gain.exponentialRampToValueAtTime(0.6, 1.7);
      v.gain.linearRampToValueAtTime(0, 1.74);
      n.connect(f).connect(v).connect(o);
      n.start();
      n.stop(1.76);
    });
  },
  collapse() {
    return this.render(6.4, (c: any, o: any) => {
      const x = this.drive(c, o, 3),
        t = 0.08;
      this.tone(c, x, { f0: 66, f1: 14, t, d: 5.4, g: 1 });
      this.tone(c, x, { type: 'triangle', f0: 210, f1: 22, t, d: 1.2, g: 0.8 });
      this.hiss(c, x, { f0: 9000, f1: 60, t, d: 3.6, g: 0.95 });
      this.hiss(c, o, { f0: 300, f1: 36, t: t + 0.2, d: 5.9, g: 0.95, a: 0.3 });
      this.crackle(c, o, { t: t + 0.3, d: 4.5, n: 70, g: 0.26 });
      [523, 784, 1175].forEach((q, i) =>
        this.tone(c, o, { f0: q, f1: q * 0.48, t: t + 0.25 + i * 0.1, d: 4.2, g: 0.055, a: 0.5 }),
      );
    });
  },
};
// 這個瀏覽器先試哪種音檔：舊款 iPhone 讀不了 ogg
export const oggFirst = !!new Audio().canPlayType('audio/ogg; codecs="vorbis"'),
  // 按住才響的循環音，錄音檔一律剛好 2 秒
  LOOPS = [
    'laser',
    'wind',
    'cutter',
    'freeze',
    'gatling',
    'blackhole',
    'lance_charge',
    'lance_charge_overdrive',
    'grapple_strain',
    'fist_charge',
  ],
  // 錄音檔做得一樣響，但遊戲裡的音量是照合成音調的（大爆炸響、警報輕）。這裡拉開一半的差距。
  // 大爆炸頂多 1.1 倍左右，層次靠把小聲音往下放，否則疊起來會破音。沒列的一律 0.7
  BALANCE = {
    blackhole: 1.12,
    collapse: 1.15,
    collapse_antimatter: 1.15,
    collapse_blackhole: 1.05,
    collapse_shatter: 1.2,
    rise: 1,
    lance_throw: 1,
    lance_catch: 0.8,
    erupt: 1.15,
    asteroid: 0.94,
    flare: 0.93,
    cutter: 0.91,
    jump: 0.86,
    charge: 0.85,
    antimatter: 0.78,
    dash: 0.84,
    laser: 0.95,
    burst: 0.82,
    quake: 0.9,
    shield: 0.59,
    bolt: 1.05,
    shutter: 0.56,
    blade: 0.42,
    drone: 0.55,
    morph: 0.55,
    warn: 1.35,
    siren: 0.44,
    fist_squeeze: 0.95,
    fist_crush: 0.9,
    fist_tear: 0.95,
    fist_hit: 0.95,
    fist_blowout: 1,
    metal_hit_light: 0.8,
    metal_hit_heavy: 0.95,
  },
  // 這幾顆錄音的力氣幾乎都在超低音，手機喇叭放不出來。解開時分成兩段：[160 Hz 以下、240 Hz 以上] 各乘幾倍。
  // 搭檔重做的檔案進來後，把那一列刪掉
  LEAN: Record<string, [number, number]> = {
    laser: [0.89, 2.22],
    freeze: [0.82, 1.43],
    charge: [1, 1.8],
    flag_cannon: [1, 2.25],
    quake: [0.7, 1.23],
    tidal_wave: [1, 4.6],
    fist_grab: [0.85, 1.6],
    fist_hit: [1, 1.3],
    fist_blowout: [0.9, 1.3],
    metal_groan: [0.4, 4],
    metal_groan_2: [0.6, 1.7],
    metal_groan_3: [0.35, 5],
    metal_hit_heavy: [0.65, 2.2],
    metal_hit_heavy_2: [0.75, 1.5],
  },
  // 常出現的聲音各有三版錄音輪著放，連續打才不會像複製貼上：[錄音, 和主檔一樣大聲要乘幾倍]
  TAKES: Record<string, [string, number][]> = {
    burst: [
      ['burst_2', 0.95],
      ['burst_3', 0.92],
    ],
    bolt: [
      ['bolt_2', 0.97],
      ['bolt_3', 0.97],
    ],
    rack: [
      ['rack_2', 0.74],
      ['rack_3', 0.75],
    ],
    shield: [
      ['shield_2', 1.03],
      ['shield_3', 0.96],
    ],
    dash: [
      ['dash_2', 1.03],
      ['dash_3', 1],
    ],
    boost: [
      ['boost_2', 0.98],
      ['boost_3', 0.95],
    ],
    metal_hit_light: [
      ['metal_hit_light_2', 0.5],
      ['metal_hit_light_3', 0.7],
    ],
    metal_hit_heavy: [
      ['metal_hit_heavy_2', 1.15],
      ['metal_hit_heavy_3', 0.75],
    ],
    metal_groan: [
      ['metal_groan_2', 1.05],
      ['metal_groan_3', 1.5],
    ],
  },
  // 提醒玩家的聲音：響的時候配樂也退一步，才不會被蓋掉
  ALERT = ['warn', 'charge', 'siren'];
// 錄音檔變速太多會像塑膠玩具：0.7–1.42 倍照原樣，再遠就慢慢收住，最多到 0.58 與 1.73 倍
const tame = (r: number) => {
  const x = Math.log(r),
    a = Math.abs(x);
  return a <= 0.35 ? r : Math.exp(Math.sign(x) * (0.35 + 0.2 * Math.tanh((a - 0.35) / 0.2)));
};
// 一次只解一顆，開場才不會搶走處理器
let decoding: Promise<any> = Promise.resolve();
assets.kind<AudioBuffer>('sound', {
  async open(url, { fix }) {
    const raw = await bytes(url),
      job = decoding.then(() => new OfflineAudioContext(1, 1, SR).decodeAudioData(raw));
    decoding = job.catch(() => {});
    const b = await job;
    return fix ? fix(b) : b;
  },
});
/* 立體音效：聲音放在鏡頭座標的某個方向（耳機聽得出左右、前後、上下），鏡頭轉動時跟著移。
   低音不走立體、只稍微偏左右，錄音才不會變薄；HRTF 比較耗處理器，同時最多 8 個，其餘只分左右。 */
interface P3 {
  x: number;
  y: number;
  z: number;
}
interface Ear {
  position: P3;
  quaternion: { x: number; y: number; z: number; w: number };
}
/** 正在播的一聲。沒播成的（還沒解鎖、讓位）只有前三項 */
interface Voice {
  rate: number;
  idle?: boolean;
  stop(f?: number): void;
  move?(w: P3): void;
  vol?(v: number): void;
  set?(k: number): void;
}
const HRTF_MAX = 8,
  CROSS = 180, // 低於這個頻率只分左右（Hz）
  LIFT = 1.12; // 定位後會小聲一點，補回來
/** 渲染座標的一點 → 鏡頭座標的方向。畫面上的左右拉開一些，否則鏡頭前的東西全擠在正中間 */
export function heading(ear: Ear, at: P3): [number, number, number] {
  const { x: a, y: b, z: c, w } = ear.quaternion,
    x = at.x - ear.position.x,
    y = at.y - ear.position.y,
    z = at.z - ear.position.z,
    // 用相反的旋轉轉回鏡頭座標
    p = 2 * (c * y - b * z),
    q = 2 * (a * z - c * x),
    r = 2 * (b * x - a * y),
    X = (x + w * p + c * q - b * r) * 1.7,
    Y = y + w * q + a * r - c * p,
    Z = z + w * r + b * p - a * q,
    l = Math.hypot(X, Y, Z);
  return l > 1e-6 ? [X / l, Y / l, Z / l] : [0, 0, -1];
}
export class SoundManager {
  declare dir: string;
  declare buffers: any;
  declare source: any;
  declare log: any[];
  declare live: any[];
  declare turn: Record<string, number>;
  declare turned: Record<string, { of: AudioBuffer; b: AudioBuffer }>;
  declare muted: boolean;
  declare paused: boolean;
  declare ctx: any;
  declare ready: Promise<void>;
  declare master: any;
  declare clean: any;
  declare lines: any;
  declare ear: Ear | null;
  declare hush: number; // duck() 到什麼時候才放開
  space = true; // 設定裡的「立體音效」
  static NAMES = [
    'laser',
    'missile',
    'asteroid',
    'antimatter',
    'blackhole',
    'rise',
    'collapse',
    'jump',
    'shutter',
    'morph',
    'blade',
    'wind',
    'dash',
    'boost',
    'rack',
    'bolt',
    'warn',
    'shield',
    'rod',
    'cutter',
    'freeze',
    'gatling',
    'quake',
    'erupt',
    'flare',
    'drone',
    'siren',
    'charge',
    'burst',
  ];
  // 只有錄音、沒有合成版的專屬音效；沒載到就由呼叫的地方拿別的音效頂替（見 own）
  static EXTRA = [
    'lance_charge',
    'lance_lock_1',
    'lance_lock_2',
    'lance_lock_3',
    'lance_throw',
    'lance_blast',
    'lance_charge_overdrive',
    'lance_squeeze',
    'lance_pierce',
    'lance_drill',
    'lance_catch',
    'collapse_antimatter',
    'collapse_blackhole',
    'collapse_shatter',
    'flag_cannon',
    'flag_sink',
    'moon_break',
    'moon_impact',
    'storm_thunder',
    'ice_crack',
    'tidal_wave',
    'crystal_chime',
    'city_blackout',
    'fleet_warp',
    'shield_deploy',
    'ui_click',
    'ui_confirm',
    'ui_cancel',
    'ui_wheel',
    'ui_panel_open',
    'ui_panel_close',
    'ui_map_scan',
    'ui_map_select',
    'ui_feat',
    'ui_hover',
    'ui_error',
    'ui_toggle',
    'fist_grab',
    'fist_squeeze',
    'fist_crush',
    'fist_charge',
    'fist_hit',
    'fist_blowout',
    'fist_tear',
    'metal_hit_light',
    'metal_hit_heavy',
    'metal_groan',
  ];
  constructor(dir = './sfx/') {
    this.dir = dir;
    this.buffers = {};
    this.source = {};
    this.log = [];
    this.live = [];
    this.turned = {};
    this.turn = {};
    this.muted = this.paused = false;
    this.hush = 0;
    this.ctx = this.ear = null;
    this.ready = this._prepare();
  }
  async _prepare() {
    if (!window.OfflineAudioContext) return;
    const files = this._files().then(got => {
      for (const n in got) {
        this.buffers[n] = got[n];
        this.source[n] = 'file';
      }
    });
    // 先等錄音，缺的才合成；網路太慢就先合成頂著，錄音到了再換上。一次只算兩顆，開場才不會搶走處理器
    // 分成 40 小段等：開場編譯著色器會卡住主執行緒，卡住的時間不能算成網路慢
    let got = false;
    files.then(() => (got = true));
    for (let i = 0; i < 40 && !got; i++) await new Promise(r => setTimeout(r, 100));
    const todo = [...SoundManager.NAMES],
      lane = async () => {
        for (let n; (n = todo.shift());) if (!this.buffers[n]) await this._synth(n);
      };
    await Promise.all([lane(), lane()]);
    await files;
  }
  /** 額外的合成音（name → 算出來的函式）：用到才算。已經有錄音的跳過 */
  async make(set: Record<string, () => Promise<AudioBuffer>>) {
    if (!window.OfflineAudioContext) return;
    for (const n in set) if (!this.source[n]) await this._synth(n, set[n]);
  }
  async _synth(n: string, build: () => Promise<any> = () => (synth as any)[n]()) {
    const b = await build();
    if (this.source[n] === 'file') return;
    let m = 1e-4;
    for (let k = 0; k < b.numberOfChannels; k++) for (const x of b.getChannelData(k)) m = Math.max(m, Math.abs(x));
    for (let k = 0; k < b.numberOfChannels; k++) {
      const d = b.getChannelData(k);
      for (let i = 0; i < d.length; i++) d[i] *= 0.86 / m;
    }
    this.buffers[n] = b;
    this.source[n] = 'synth';
  }
  // file:// 下瀏覽器禁止讀取鄰檔，會直接降級；
  // 若要在 file:// 使用自備 ogg，網址加 ?sfx=1 改走 <audio>（缺檔時瀏覽器會自行列出找不到檔案）。
  async _files() {
    const out: Record<string, any> = {},
      url = (n: string, x = 'ogg') => new URL(`${this.dir}${n}.${x}`, document.baseURI).href;
    if (location.protocol === 'file:') {
      if (Q.get('sfx') === '1')
        await Promise.all(
          SoundManager.NAMES.map(
            n =>
              new Promise<void>(r => {
                const a = new Audio();
                a.oncanplaythrough = () => {
                  out[n] = a;
                  r();
                };
                a.onerror = () => r();
                setTimeout(r, 4000);
                a.src = url(n);
              }),
          ),
        );
      return out;
    }
    await Promise.all(
      [...SoundManager.NAMES, ...SoundManager.EXTRA, ...Object.values(TAKES).flatMap(t => t.map(x => x[0]))].map(
        async n => {
          // 先抓一種格式；缺檔或解不開的，再換另一種
          assets.add(
            'sfx/' + n,
            'sound',
            (oggFirst ? ['ogg', 'm4a'] : ['m4a', 'ogg']).map(x => url(n, x)),
            LEAN[n] || LOOPS.includes(n)
              ? { fix: (b: AudioBuffer) => this._lean(n, LOOPS.includes(n) ? this._loop(b) : b) }
              : {},
          );
          const b = await assets.load('sfx/' + n);
          if (b) out[n] = b;
        },
      ),
    );
    return out;
  }
  // 循環音只留 2 秒：去掉 m4a 在頭尾多塞的空白，再把結尾 6 毫秒慢慢推到和開頭一樣高，
  // 否則每繞一圈會「喀」一聲
  _loop(b: any) {
    const N = 2 * SR,
      D = Array.from({ length: b.numberOfChannels }, (_, k) => b.getChannelData(k));
    if (b.length < N) return b;
    // 有些瀏覽器不會自動跳過編碼器開頭的 1024 個取樣，解出來就是完整的 88 格
    let i = b.length >= 90112 ? 1024 : 0;
    const end = Math.min(b.length - N, 4096);
    while (i < end && D.every(d => Math.abs(d[i]) < 1e-3)) i++;
    const r = new AudioBuffer({ numberOfChannels: D.length, length: N, sampleRate: SR });
    D.forEach((d, k) => {
      const x = d.slice(i, i + N),
        gap = 2 * x[0] - x[1] - x[N - 1]; // 接到「開頭的前一格」該有的高度，比直接等於開頭平順
      for (let j = 0; j < 256; j++) x[N - 256 + j] += (gap * (j + 1)) / 256;
      r.copyToChannel(x, k);
    });
    return r;
  }
  // 照 LEAN 重新分配高低音。循環音先接成兩圈再取後一圈，接縫才會平順
  async _lean(n: string, b: AudioBuffer) {
    const k = LEAN[n];
    if (!k) return b;
    const N = b.length,
      loop = LOOPS.includes(n),
      c = new OfflineAudioContext(2, loop ? N * 2 : N, b.sampleRate),
      s = c.createBufferSource();
    s.buffer = b;
    s.loop = loop;
    (['lowpass', 'highpass'] as const).forEach((type, i) => {
      const f = c.createBiquadFilter(),
        g = c.createGain();
      f.type = type;
      f.frequency.value = [160, 240][i];
      f.Q.value = -3.01; // 這裡的 Q 是分貝：-3 就是最平的那一種
      g.gain.value = k[i];
      s.connect(f).connect(g).connect(c.destination);
    });
    s.start();
    const out = await c.startRendering(),
      r = new AudioBuffer({ numberOfChannels: 2, length: N, sampleRate: b.sampleRate });
    let top = 0;
    const D = [0, 1].map(k => out.getChannelData(k).subarray(-N));
    for (const d of D) for (const v of d) top = Math.max(top, Math.abs(v));
    D.forEach((d, k) => r.copyToChannel(top > 0.95 ? d.map(v => (v * 0.95) / top) : d, k));
    return r;
  }
  // 這次輪到哪一版：[錄音, 音量倍率]。只取片段、循環、倒放與要對準畫面的，一律用主檔
  _take(name: string): [string, number] {
    const T = (TAKES[name] || []).filter(x => this.source[x[0]] === 'file');
    if (!T.length || this.source[name] !== 'file') return [name, 1];
    const i = (this.turn[name] = ((this.turn[name] ?? -1) + 1) % (T.length + 1));
    return i ? T[i - 1] : [name, 1];
  }
  // 倒過來放的版本，第一次用到才做
  _back(n: string) {
    const b = this.buffers[n];
    if (!(b instanceof AudioBuffer)) return b;
    if (this.turned[n]?.of !== b) {
      const r = new AudioBuffer({ numberOfChannels: b.numberOfChannels, length: b.length, sampleRate: b.sampleRate });
      for (let k = 0; k < b.numberOfChannels; k++) r.copyToChannel(b.getChannelData(k).slice().reverse(), k);
      this.turned[n] = { of: b, b: r };
    }
    return this.turned[n].b;
  }
  unlock() {
    music.unlock();
    if (!this.ctx) {
      const A = window.AudioContext || (window as any).webkitAudioContext;
      if (!A) return;
      const c = (this.ctx = new A()),
        g = (v: number) => {
          const n = c.createGain();
          n.gain.value = v;
          return n;
        };
      this.master = g(this.muted ? 0 : 0.8);
      const cp = c.createDynamicsCompressor(),
        cap = c.createDynamicsCompressor(),
        soft = c.createWaveShaper();
      cp.threshold.value = -14;
      cp.ratio.value = 5;
      cp.release.value = 0.2;
      this.master.connect(cp).connect(c.destination);
      const ir = c.createBuffer(2, c.sampleRate * 2.4, c.sampleRate);
      for (let k = 0; k < 2; k++) {
        const d = ir.getChannelData(k);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3.2);
      }
      const cv = c.createConvolver(),
        wet = g(0.22);
      cv.buffer = ir;
      wet.connect(cv).connect(this.master);
      // 錄音檔另走一條：本身就有空間感，不加殘響；只擋住疊太多聲時的破音，平常不碰它的起伏
      this.clean = g(this.muted ? 0 : 0.8);
      cap.threshold.value = -4;
      cap.knee.value = 0;
      cap.ratio.value = 20;
      cap.attack.value = 0.001;
      cap.release.value = 0.12;
      // 限幅器來不及反應的那一瞬間，用圓滑的曲線收在 0.95 以內
      soft.curve = Float32Array.from({ length: 4097 }, (_, i) => {
        const x = i / 2048 - 1,
          a = Math.abs(x) * 2;
        return Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.25 * Math.tanh((a - 0.7) / 0.25));
      });
      this.clean.connect(cap).connect(g(0.5)).connect(soft).connect(c.destination);
      // 每條各分一般與優先；優先的不會被 duck 壓下去
      const line = (...to: any) => {
        const n = g(1);
        to.forEach((x: any) => n.connect(x));
        return n;
      };
      this.lines = {
        synth: { bus: line(this.master, wet), prio: line(this.master, wet) },
        file: { bus: line(this.clean), prio: line(this.clean) },
      };
    }
    if (this.ctx.state !== 'running' && !this.paused) this.ctx.resume();
  }
  _can(name: any) {
    return this.buffers[name] && this.ctx && this.live.length < 26;
  }
  // 讓位：同一種聲音最多三個、全部最多十六個，滿了就把最舊的快速淡出，剛開火的聲音才不會被吃掉。
  // 同一種在 45 毫秒內重複就不再疊（疊了只會變糊），除非新的明顯更大聲。回傳 false 是這次不用播
  _room(name: any, gain: number, prio: boolean, t: number) {
    const L = this.live,
      same = L.filter(v => v.tag === name && !v.loop),
      last = same.at(-1),
      cut = (v: any) => {
        L.splice(L.indexOf(v), 1);
        v.stop(0.025);
      };
    if (!prio && last && t - last.t < 0.045 && gain < last.gain * 1.5) return false;
    if (same.length > 2) cut(same[0]);
    if (L.length >= 16) {
      const old = L.find(v => !v.loop && !v.prio);
      if (old) cut(old);
    }
    return true;
  }
  // 持續音每幀呼叫：h 是上一幀拿到的。聲音還沒解鎖或還沒載好時拿到的是空的，等能播了再補上
  hold(h: any, name: string, o: any) {
    return h && !(h.idle && this._can(name)) ? h : this.play(name, o);
  }
  // 把聲音接到輸出。有位置的走立體，其他只分左右；回傳跟著鏡頭轉的函式與拆線的函式
  _place(g: any, out: any, at: P3 | null, pan: number) {
    const c = this.ctx,
      wide = at && this.space && this.live.filter(v => v.hrtf).length < HRTF_MAX;
    if (!wide) {
      const p = c.createStereoPanner(),
        aim = () => at && this.ear && (p.pan.value = Math.max(-1, Math.min(1, heading(this.ear, at)[0])) * 0.7);
      p.pan.value = pan;
      aim();
      g.connect(p).connect(out);
      return { hrtf: false, aim, off: () => p.disconnect() };
    }
    const lo = c.createBiquadFilter(),
      hi = c.createBiquadFilter(),
      p = c.createPanner(),
      side = c.createStereoPanner(),
      up = c.createGain(),
      aim = () => {
        if (!this.ear) return;
        const [x, y, z] = heading(this.ear, at);
        side.pan.value = x * 0.45;
        if (p.positionX) {
          p.positionX.value = x;
          p.positionY.value = y;
          p.positionZ.value = z;
        } else p.setPosition(x, y, z);
      };
    lo.type = 'lowpass';
    hi.type = 'highpass';
    lo.frequency.value = hi.frequency.value = CROSS;
    lo.Q.value = hi.Q.value = -3.01; // 這裡的 Q 是分貝：-3 就是最平的那一種
    p.panningModel = 'HRTF';
    p.distanceModel = 'linear';
    p.rolloffFactor = 0; // 遠近由呼叫的人用 gain 決定
    up.gain.value = -LIFT; // 兩段濾波在交界處相位相反，反過來接才不會抵消
    aim();
    g.connect(lo).connect(side).connect(out);
    g.connect(hi).connect(p).connect(up).connect(out);
    return {
      hrtf: true,
      aim,
      off() {
        side.disconnect();
        up.disconnect();
      },
    };
  }
  /** 每幀一次：鏡頭轉了，還在響的聲音跟著換方向 */
  listen(ear: Ear, space: boolean) {
    this.ear = ear;
    this.space = space;
    for (const v of this.live) v.aim();
  }
  /** at：聲音在哪裡（渲染座標）；會動的聲音之後改回傳值的 at。沒有位置的才用 pan */
  play(
    name: string,
    {
      gain = 1,
      rate = 1,
      pan = 0,
      at = null as P3 | null,
      loop = false,
      offset = 0,
      prio = false,
      exact = false,
      dur = 0,
      back = false,
      tag = name,
    } = {},
  ): Voice {
    gain *= TUNE.vol as any;
    const file = this.source[name] === 'file',
      level = file ? ((BALANCE as any)[name] ?? 0.7) : 1,
      fit = (v: number) => (file && !exact ? tame(v) : v); // exact：爆點要對準畫面，照給的倍速放，不加隨機
    gain *= level;
    const jitter = exact ? 1 : 1 + (Math.random() * 2 - 1) * 0.08,
      r = fit(rate * jitter),
      [take, even] = loop || back || offset || exact || dur ? [name, 1] : this._take(name),
      b = back ? this._back(name) : this.buffers[take];
    gain *= even;
    this.log.push({ name, source: this.source[name] || 'pending', jitter });
    if (this.log.length > 300) this.log.shift();
    if (!this._can(name)) return { idle: true, rate: r, stop() {} };
    if (b instanceof HTMLAudioElement) {
      const a = b.cloneNode();
      (a as any).preservesPitch = false;
      (a as any).playbackRate = r;
      (a as any).loop = loop;
      (a as any).volume = this.muted ? 0 : Math.min(1, gain * 0.8);
      (a as any).currentTime = offset;
      (a as any).play().catch(() => {});
      return {
        rate: r,
        stop() {
          (a as any).pause();
        },
      };
    }
    const c = this.ctx;
    if (!loop && !this._room(tag, gain, prio, c.currentTime)) return { rate: r, stop() {} };
    const s = c.createBufferSource(),
      g = c.createGain(),
      spot = at && { x: at.x, y: at.y, z: at.z },
      t = c.currentTime;
    s.buffer = b;
    s.playbackRate.value = r;
    s.loop = loop;
    if (loop) {
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gain, t + 0.06);
    } else g.gain.value = gain;
    s.connect(g);
    const p = this._place(g, this.lines[file ? 'file' : 'synth'][prio ? 'prio' : 'bus'], spot, pan);
    if (dur) {
      // 收尾留 40 毫秒淡出，切斷才不會「喀」一聲
      g.gain.setValueAtTime(gain, t + Math.max(0, dur / r - 0.04));
      g.gain.linearRampToValueAtTime(0, t + dur / r);
      s.start(0, offset, dur);
    } else s.start(0, offset);
    // 重頭戲的爆炸讓配樂先退一步
    if (file && prio && !loop && gain > 0.7) music.dip();
    else if (ALERT.includes(name)) music.dip(0.55);
    const v = {
      name,
      tag,
      gain,
      loop,
      prio,
      t,
      rate: r,
      hrtf: p.hrtf,
      aim: p.aim,
      /** 會動的聲音：搬到新位置 */
      move(w: P3) {
        if (spot) ((spot.x = w.x), (spot.y = w.y), (spot.z = w.z));
      },
      vol(v: number) {
        g.gain.setTargetAtTime(v * level * even * (TUNE.vol as any), c.currentTime, 0.12);
      },
      set(k: number) {
        s.playbackRate.value = fit(rate * jitter * k);
      },
      stop(f = 0.1) {
        const n = c.currentTime;
        g.gain.cancelScheduledValues(n);
        g.gain.setTargetAtTime(0, n, f / 3);
        try {
          s.stop(n + f * 2);
        } catch {}
      },
    };
    this.live.push(v);
    s.onended = () => {
      const i = this.live.indexOf(v);
      if (i >= 0) this.live.splice(i, 1);
      p.off();
    };
    return v;
  }
  // 有專屬錄音就播它，沒有就照原本的頂替方式
  own(name: string, opts: any, stand: any) {
    return this.source[name] === 'file' ? this.play(name, opts) : stand?.();
  }
  duck(sec: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.hush = t + sec;
    for (const k in this.lines) {
      const g = this.lines[k].bus.gain;
      g.cancelScheduledValues(t);
      g.setTargetAtTime(0.015, t, 0.02);
      g.setTargetAtTime(1, t + sec, 0.07);
    }
  }
  /** 大招出手：其他聲音讓 4 分貝，0.25 秒後慢慢回來。配樂自己會退（music.dip）；正在 duck 就不插手 */
  give() {
    const t = this.ctx?.currentTime;
    if (t === undefined || t < this.hush) return;
    for (const k in this.lines) {
      const g = this.lines[k].bus.gain;
      g.cancelScheduledValues(t);
      g.setTargetAtTime(0.63, t, 0.015);
      g.setTargetAtTime(1, t + 0.25, 0.15);
    }
  }
  pause(on: boolean) {
    this.paused = on;
    if (this.ctx) on ? this.ctx.suspend() : this.ctx.resume();
  }
  // 切到別的 App 時整個靜下來：主迴圈那時是停的，持續音沒人會去關
  hide(on: boolean) {
    music.hide(on);
    if (this.ctx) on ? this.ctx.suspend() : this.paused || this.ctx.resume();
  }
  mute(on: boolean) {
    this.muted = on;
    if (this.ctx)
      for (const g of [this.master, this.clean]) g.gain.setTargetAtTime(on ? 0 : 0.8, this.ctx.currentTime, 0.03);
  }
}
export const sfx = new SoundManager();
