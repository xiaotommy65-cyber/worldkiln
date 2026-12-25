/* ───────────── 把畫面編成影片 ─────────────
   一格一格交給瀏覽器的編碼器（WebCodecs，手機上多半由晶片代勞），每一格的時間由我們指定，
   所以裝置再慢也只是等久一點，影片不會掉幀。聲音另外混好再一起裝進 .mp4（src/sim/mp4.ts）。 */
import { mp4, type Track } from '../sim/mp4';
import { clamp } from './core';
import { BALANCE, sfx } from './sound';

const RATE = 48000;
/** 影片裡的一聲：第幾秒開始、左右、何時停 */
export interface Cue {
  name: string;
  t: number;
  end: number;
  pan: number;
  gain: number;
  rate: number;
  offset: number;
  dur: number;
  loop: boolean;
}
const bad = new Set<string>(); // 說支援、真的編卻出錯的，這次開遊戲就不再試
const id = (c: VideoEncoderConfig) => c.codec + c.hardwareAcceleration;
/** 這台裝置編得動的格式。H.264 到哪都能播，排最前面；都不行回傳 null */
export async function pick(width: number, height: number, framerate: number): Promise<VideoEncoderConfig | null> {
  if (!('VideoEncoder' in window)) return null;
  const fast = framerate > 30,
    big = width * height > 1e6,
    bitrate = (big ? 14e6 : 7e6) * (fast ? 1.5 : 1),
    lv = fast ? '2a' : '28';
  for (const codec of ['avc1.6400' + lv, 'avc1.4d00' + lv, 'avc1.4200' + lv, 'vp09.00.41.08'])
    for (const hardwareAcceleration of ['prefer-hardware', 'no-preference'] as const) {
      const c: VideoEncoderConfig = {
        codec,
        width,
        height,
        bitrate,
        framerate,
        hardwareAcceleration,
        latencyMode: 'quality', // 另一種（realtime）趕不上時會自己丟掉幾格
        ...(codec.startsWith('avc') ? { avc: { format: 'avc' as const } } : {}),
      };
      if (bad.has(id(c))) continue;
      const r = await VideoEncoder.isConfigSupported(c).catch(() => null);
      if (r?.supported) return c;
    }
  return null;
}
const bytes = (b?: AllowSharedBufferSource | null) =>
  b ? (ArrayBuffer.isView(b) ? new Uint8Array(b.buffer, b.byteOffset, b.byteLength).slice() : new Uint8Array(b)) : null;
const take = (c: EncodedVideoChunk | EncodedAudioChunk) => {
  const d = new Uint8Array(c.byteLength);
  c.copyTo(d);
  return d;
};

export class Recorder {
  n = 0;
  error: unknown = null;
  private enc: VideoEncoder;
  private video: Track;
  constructor(
    readonly c: VideoEncoderConfig,
    readonly fps: number,
  ) {
    const V = (this.video = { codec: c.codec, scale: fps, size: [c.width, c.height], samples: [] } as Track);
    this.enc = new VideoEncoder({
      output: (k, m) => {
        const D = m?.decoderConfig;
        if (D) {
          V.codec = D.codec || V.codec;
          V.config = bytes(D.description);
          const s = D.colorSpace;
          if (s?.matrix)
            V.color = [
              { bt709: 1, smpte170m: 6, bt470bg: 5 }[s.primaries as string] || 1,
              { bt709: 1, smpte170m: 6, 'iec61966-2-1': 13 }[s.transfer as string] || 1,
              { bt709: 1, smpte170m: 6, bt470bg: 5 }[s.matrix as string] || 1,
              !!s.fullRange,
            ];
        }
        V.samples.push({ data: take(k), at: Math.round((k.timestamp * fps) / 1e6), dur: 1, key: k.type === 'key' });
      },
      error: e => this.fail(e),
    });
    this.enc.configure(c);
  }
  private fail(e: unknown) {
    this.error ||= e;
    bad.add(id(this.c));
  }
  /** 編碼器還沒消化完：先別再給 */
  get full() {
    return this.enc.encodeQueueSize > 3;
  }
  add(src: HTMLCanvasElement) {
    if (this.error) return;
    try {
      const f = new VideoFrame(src, { timestamp: Math.round((this.n * 1e6) / this.fps), duration: 1e6 / this.fps });
      this.enc.encode(f, { keyFrame: this.n % (this.fps * 2) === 0 });
      f.close();
      this.n++;
    } catch (e) {
      this.fail(e);
    }
  }
  /** 收尾。sound 空白代表這台編不了聲音，影片照樣給 */
  async finish(cues: Cue[]) {
    await this.enc.flush().catch(e => this.fail(e));
    this.stop();
    if (this.error) throw this.error;
    if (this.video.samples.length !== this.n) {
      this.fail(new Error(`少了 ${this.n - this.video.samples.length} 格`));
      throw this.error;
    }
    const a = await voice(await mix(cues, this.n / this.fps)).catch(() => null);
    const blob = new Blob(mp4(a ? [this.video, a] : [this.video]) as BlobPart[], { type: 'video/mp4' });
    return { blob, frames: this.n, codec: this.video.codec, sound: a?.codec || '' };
  }
  stop() {
    if (this.enc.state !== 'closed') this.enc.close();
  }
}

/** 照時間表把音效混成一軌，音量的比例和遊戲裡相同 */
function mix(cues: Cue[], sec: number) {
  const c = new OfflineAudioContext(2, Math.ceil(sec * RATE), RATE),
    cap = c.createDynamicsCompressor(),
    out = c.createGain(),
    tail = c.createGain();
  cap.threshold.value = -5;
  cap.knee.value = 0;
  cap.ratio.value = 20;
  cap.attack.value = 0.001;
  cap.release.value = 0.12;
  out.gain.value = 0.7;
  // 片尾慢慢收掉，不要硬切
  tail.gain.setValueAtTime(1, Math.max(0, sec - 1));
  tail.gain.linearRampToValueAtTime(0, sec);
  out.connect(cap).connect(tail).connect(c.destination);
  for (const q of cues) {
    const b = sfx.buffers[q.name];
    if (!(b instanceof AudioBuffer) || q.t >= sec) continue;
    const s = c.createBufferSource(),
      g = c.createGain(),
      p = c.createStereoPanner(),
      v = q.gain * (sfx.source[q.name] === 'file' ? ((BALANCE as Record<string, number>)[q.name] ?? 0.7) : 1);
    s.buffer = b;
    s.loop = q.loop;
    s.playbackRate.value = clamp(q.rate, 0.58, 1.73);
    g.gain.setValueAtTime(v, q.t);
    p.pan.value = q.pan;
    s.connect(g).connect(p).connect(out);
    q.dur ? s.start(q.t, q.offset, q.dur) : s.start(q.t, q.offset);
    if (q.end < sec) {
      g.gain.setTargetAtTime(0, q.end, 0.04);
      s.stop(q.end + 0.3);
    }
  }
  return c.startRendering();
}
/** 壓成 AAC；編不了就用 Opus */
async function voice(b: AudioBuffer): Promise<Track | null> {
  if (!('AudioEncoder' in window)) return null;
  const base = { sampleRate: RATE, numberOfChannels: 2, bitrate: 160000 };
  for (const codec of ['mp4a.40.2', 'opus']) {
    const c = { ...base, codec };
    if (!(await AudioEncoder.isConfigSupported(c).catch(() => null))?.supported) continue;
    const t: Track = { codec, scale: RATE, samples: [] };
    let error: unknown = null;
    const e = new AudioEncoder({
      output(k, m) {
        t.config ||= bytes(m?.decoderConfig?.description);
        const dur = codec === 'opus' ? Math.round(((k.duration || 20000) * RATE) / 1e6) : 1024,
          p = t.samples.at(-1);
        t.samples.push({ data: take(k), at: p ? p.at + p.dur : 0, dur, key: true });
      },
      error: x => (error = x),
    });
    try {
      e.configure(c);
      const N = 4800,
        L = b.getChannelData(0),
        R = b.getChannelData(1);
      for (let i = 0; i < b.length; i += N) {
        const n = Math.min(N, b.length - i),
          data = new Float32Array(n * 2);
        data.set(L.subarray(i, i + n));
        data.set(R.subarray(i, i + n), n);
        const a = new AudioData({
          format: 'f32-planar',
          sampleRate: RATE,
          numberOfFrames: n,
          numberOfChannels: 2,
          timestamp: Math.round((i * 1e6) / RATE),
          data,
        });
        e.encode(a);
        a.close();
      }
      await e.flush();
    } catch (x) {
      error ||= x;
    }
    if (e.state !== 'closed') e.close();
    if (!error && t.samples.length) return t;
  }
  return null;
}
