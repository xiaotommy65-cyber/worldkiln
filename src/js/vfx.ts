/* ───────────── 特效工廠 ─────────────
   把 src/data/vfx.ts 的配方變成畫面。全部的零件都是 plasma.ts 的帶子，所以不管疊幾層、幾個特效，都只佔一次繪圖。
   play(代號, 位置) 播一次；一直拿在手上的每幀呼叫 draw(代號, 強度, 位置)。只有畫面，不影響規則。 */
import FLOW from '../vfx/flow.webp';
import BLAST from '../vfx/blast.webp';
import { VFX, type Curve, type Layer, type Recipe, type VfxId } from '../data/vfx';
import type { P3 } from '../sim/math';
import { assets, bytes } from './assets';
import { CALM, GFX, PI, TAU, TUNE, V3, lerp, rnd, rvec, sstep } from './core';
import { K, parts, toWorld } from './fx';
import { P, plasma, plasmaC } from './plasma';
import { entities, range } from './range';
import { eye, fxTex } from './render';
import * as THREE from './three';

assets.kind<THREE.Texture>('image', {
  async open(url, o) {
    // 單檔版的圖片寫在網頁裡，自己解開：有些內嵌的頁面不准用 fetch 讀它
    const raw = url.startsWith('data:')
        ? Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), c => c.charCodeAt(0))
        : await bytes(url),
      b = await createImageBitmap(new Blob([raw]), {
        imageOrientation: 'flipY',
        premultiplyAlpha: 'none',
        colorSpaceConversion: 'none',
      }),
      t = new THREE.Texture(b);
    t.flipY = false;
    t.wrapS = t.wrapT = o.tile ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = o.tile ? GFX.aniso : 1;
    t.needsUpdate = true;
    return t;
  },
  free: t => t.dispose(),
});

/** 曲線在 x 的值 */
export const at = (c: Curve | undefined, x: number, none = 0) => {
  if (c === undefined) return none;
  if (typeof c === 'number') return c;
  if (x <= c[0]) return c[1];
  for (let i = 2; i < c.length; i += 2) if (x < c[i]) return lerp(c[i - 1], c[i + 1], sstep(c[i - 2], c[i], x));
  return c[c.length - 1];
};
/** 放在哪裡：p 位置、d 朝向、s 尺寸 */
export interface Spot {
  p: V3;
  d: V3;
  s: number;
  /** 幾段蓄力；配方裡 lv 比它大的那幾層不畫 */
  lv?: number;
  /** 整體亮度 */
  a?: number;
  /** 在星球表面：塵環沿著球面彎 */
  ground?: boolean;
  /** 每個特效自己的亂數，同一個特效每幀要一樣 */
  seed?: number;
  /** hold 用：這一幀多久 */
  dt?: number;
}

const _r = new V3(),
  _u = new V3(),
  _c = new V3(),
  _d = new V3(),
  side = [new V3(), new V3()];
const glow = (hot: number, k: number) =>
  hot < 0 ? ([2.6 * k, 1.1 * k, 0.3 * k] as [number, number, number]) : plasmaC(hot, k);

function sparks(o: Layer, S: Spot, x: number, n: number) {
  const [v0, v1] = o.v || [0.5, 1],
    [l0, l1] = o.life || [0.3, 0.6],
    r = at(o.r, x) * S.s,
    hold = v0 === -1 && v1 === -1;
  n *= (TUNE.parts as any) * (GFX.detail ? 1 : 0.6);
  for (; n > 0; n--) {
    if (n < 1 && Math.random() > n) return;
    const life = rnd(l0, l1);
    if (hold) {
      // 往內吸：繞著中心螺旋掉進去，剛好到中心時消失
      // 有 l 的從槍身旁邊往前匯，不是從四面八方被吸進來
      const e = rvec(r * rnd(0.45, 1)).addScaledVector(S.d, -at(o.l, x) * S.s * rnd(0.3, 1)),
        w = _c.crossVectors(S.d, e).multiplyScalar(0.5 / life);
      parts.emit(
        K.TRAIL,
        S.p.x + e.x,
        S.p.y + e.y,
        S.p.z + e.z,
        w.x - e.x / life,
        w.y - e.y / life,
        w.z - e.z / life,
        life,
        rnd(0.0016, 0.0036) * S.s,
        ...glow(at(o.hot, x) + rnd(-0.3, 0.3), 1.3 * at(o.a, x) * (S.a ?? 1)),
      );
      continue;
    }
    const v = _d
        .copy(S.d)
        .multiplyScalar(Math.sign(v0 + v1))
        .lerp(rvec(1), rnd(0, o.cone ?? 1))
        .normalize()
        .multiplyScalar(lerp(Math.abs(v0), Math.abs(v1), Math.random() ** 2) * S.s),
      j = rvec(r);
    parts.emit(
      K.SPARK,
      S.p.x + j.x + S.d.x * r,
      S.p.y + j.y + S.d.y * r,
      S.p.z + j.z + S.d.z * r,
      v.x,
      v.y,
      v.z,
      life,
      rnd(0.0022, 0.0052) * S.s,
      ...glow(at(o.hot, x) + rnd(-0.4, 0.3), 1.6 * at(o.a, x)),
    );
  }
}

const DRAW: Record<
  Exclude<Layer['k'], 'sparks'>,
  (o: Layer, S: Spot, x: number, a: number, t: number, h: number) => void
> = {
  blast(o, S, x, a, _, h) {
    if (!vfx.ready) return;
    const r = at(o.r, x) * S.s,
      hot = at(o.hot, x),
      // 從側面看與從頭頂看是兩套畫面，照鏡頭的角度換
      top = o.ball ? 1 : sstep(0.55, 0.85, Math.abs(_c.subVectors(eye.cam.position, S.p).normalize().dot(S.d))),
      f = Math.pow(x, 0.62);
    if (top < 0.99) {
      plasma.x.w = f;
      plasma.strip(P.BLAST, a * (1 - top), hot, r, (s, p) => p.copy(S.p).addScaledVector(S.d, s * r * 2), h);
    }
    if (top > 0.01) {
      // 正上方那套：一張面向鏡頭的圖，離地一點
      _c.copy(S.p).addScaledVector(S.d, r * 0.12);
      const up = _u.setFromMatrixColumn(eye.cam.matrixWorld, 1);
      // 太空中的火球每一個轉不同角度，才不會一看就是同一張
      if (o.ball) up.applyAxisAngle(_d.setFromMatrixColumn(eye.cam.matrixWorld, 2), h);
      plasma.x.set(1, 0, 0, f);
      plasma.strip(P.BLAST, a * top, hot, r, (s, p) => p.copy(_c).addScaledVector(up, (s * 2 - 1) * r), h);
    }
  },
  beam(o, S, x, a, _, h) {
    const r = at(o.r, x) * S.s * 1.9,
      l = at(o.l, x, 1) * S.s,
      k = o.back ? -1 : 1;
    // 背面那一道從星球的另一頭出來
    _c.copy(S.p).multiplyScalar(o.back && S.ground ? -1 : 1);
    plasma.strip(
      P.BEAM,
      a,
      at(o.hot, x, 2),
      s => r * (1 + 0.7 * Math.pow(1 - s, 16) - 0.3 * s),
      (s, p) => p.copy(_c).addScaledVector(S.d, k * (s * l - 0.015 * S.s)),
      h,
    );
  },
  dust(o, S, x, a, _, h) {
    const r = at(o.r, x) * S.s,
      w = r * 0.42;
    if (!S.ground) return plasma.ring(P.DUST, S.p, S.d, r - w, a, at(o.hot, x), w, h, x);
    const [u, v] = plasma.side(S.d).map((q, i) => side[i].copy(q)),
      R = S.p.length() * 1.012,
      g = r - w;
    plasma.x.set(S.d.x, S.d.y, S.d.z, x);
    plasma.strip(
      P.DUST,
      a,
      at(o.hot, x),
      w,
      (s, p) =>
        p
          .copy(S.d)
          .multiplyScalar(Math.cos(g) * R)
          .addScaledVector(u, Math.cos(s * TAU) * Math.sin(g) * R)
          .addScaledVector(v, Math.sin(s * TAU) * Math.sin(g) * R),
      h,
    );
  },
  shock(o, S, x, a, _, h) {
    const r = at(o.r, x) * S.s,
      w = r * 0.3;
    plasma.ring(P.RING, S.p, S.d, r - w, a, at(o.hot, x, 1), w, h);
  },
  disc(o, S, x, a, t, h) {
    const r = at(o.r, x) * S.s;
    // 稍微斜一點，從背後看才不會只剩一條線
    _d.copy(S.d).addScaledVector(_u.setFromMatrixColumn(eye.cam.matrixWorld, 1), 0.35).normalize();
    plasma.ring(P.DISC, S.p, _d, r * 0.56, a, at(o.hot, x), r * 0.44, h, t * lerp(0.7, 1.6, x / 3));
  },
  mantle(o, S, x, a, t, h) {
    const n = o.n || 2,
      r = at(o.r, x) * S.s,
      l = at(o.l, x, 0.4) * S.s,
      tip = at(o.tip, x),
      [u, v] = plasma.side(S.d).map((q, i) => side[i].copy(q)),
      // 從頭尾看去整條疊在一點，要收暗
      thin = lerp(0.3, 1, Math.sqrt(Math.max(0, 1 - _c.subVectors(eye.cam.position, S.p).normalize().dot(S.d) ** 2)));
    for (let j = 0; j < n; j++)
      plasma.strip(
        P.ARC,
        (a * thin) / (1 + 0.35 * j),
        at(o.hot, x),
        s =>
          r *
          (0.55 + 0.45 * j) *
          lerp(0.35 + Math.sin(Math.min(1, s * 0.9 + 0.1) * PI), 0.12 + 1.9 * Math.sqrt(s) * Math.pow(1 - s, 0.8), tip),
        (s, p) => {
          const q = (j / n) * TAU + s * 1.5 + t * 0.9,
            R = r * 0.35 * j * Math.sin(s * PI) * (1 + tip * (1 - s));
          return p
            .copy(S.p)
            .addScaledVector(S.d, -l * (1 - s) + 0.03 * S.s * s)
            .addScaledVector(u, Math.cos(q) * R)
            .addScaledVector(v, Math.sin(q) * R);
        },
        h + j * 3.1,
      );
  },
  wisp(o, S, x, a, t, h) {
    const n = o.n || 2,
      r = at(o.r, x) * S.s,
      l = at(o.l, x, 0.5) * S.s,
      [u, v] = plasma.side(S.d).map((q, i) => side[i].copy(q));
    for (let j = 0; j < n; j++)
      plasma.strip(
        P.FLOW,
        a,
        at(o.hot, x),
        s => r * Math.sin(Math.min(1, 0.12 + s * 0.95) * PI),
        (s, p) => {
          const q = s * 0.62 * TAU - t * 1.3 + (j / n) * TAU,
            R = l * (0.19 + 0.05 * j) * Math.pow(1 - s, 0.8);
          return p
            .copy(S.p)
            .addScaledVector(S.d, -l * (1 - s))
            .addScaledVector(u, Math.cos(q) * R)
            .addScaledVector(v, Math.sin(q) * R);
        },
        h + j * 5.3,
      );
  },
  flare(o, S, x, a) {
    _c.copy(S.p);
    plasma.flare(_c, _r.setFromMatrixColumn(eye.cam.matrixWorld, 0), at(o.r, x) * S.s, a);
  },
  orb(o, S, x, a, _, h) {
    const r = at(o.r, x) * S.s * 2.4,
      up = _u.setFromMatrixColumn(eye.cam.matrixWorld, 1);
    plasma.strip(P.ORB, a, at(o.hot, x, 1), r, (s, p) => p.copy(S.p).addScaledVector(up, (s * 2 - 1) * r), h);
  },
};

const RUN: Record<string, Recipe> = VFX;
export const vfx = {
  /** 貼圖載好了沒（還沒好時照樣能畫，只是沒有紋理） */
  ready: false,
  /** 工廠頁面正在改的配方，優先於 VFX */
  edit: {} as Record<string, Recipe>,
  recipe(id: VfxId): Recipe {
    return this.edit[id] || RUN[id];
  },
  async load() {
    assets.add('vfx-flow', 'image', [FLOW], { tile: true });
    assets.add('vfx-blast', 'image', [BLAST]);
    const [f, b] = await Promise.all([assets.load('vfx-flow'), assets.load('vfx-blast')]);
    if (f) fxTex.flow.value = f;
    if (b) fxTex.blast.value = b;
    this.ready = !!(f && b);
  },
  /** 畫這一幀。x：hold 的是強度，一次性的是第幾秒；t：畫面時間；fresh：上一幀的 x，用來判斷火星噴過沒 */
  draw(id: VfxId, x: number, S: Spot, t = plasma.uT.value, fresh = -1) {
    const R = this.recipe(id),
      hold = R.mode === 'hold',
      seed = S.seed ?? 3,
      k = S.a ?? 1;
    R.layers.forEach((o, i) => {
      if (o.lv && (S.lv ?? 3) < o.lv) return;
      const [t0, T] = o.t || [0, R.T];
      if (o.k === 'sparks') {
        if (hold) sparks(o, S, x, (o.n || 0) * (S.dt || 0) * sstep(0, 0.4, x));
        else if (fresh < t0 && x >= t0) sparks(o, S, 0, o.n || 0);
        return;
      }
      const y = hold ? x : (x - t0) / T;
      if (y < 0 || (!hold && y >= 1)) return;
      const a = at(o.a, y) * k * (CALM && o.k === 'flare' ? 0.4 : 1);
      if (a < 0.004) return;
      const up = at(o.up, y);
      DRAW[o.k](o, up ? { ...S, p: S.p.clone().addScaledVector(S.d, up * S.s) } : S, y, a, t, seed + i * 7.7);
    });
  },
  /** 播一次。where 每幀回答在哪裡：星球會自轉，所以不能只算一次 */
  play(id: VfxId, where: () => Spot) {
    let x = 0,
      was = -1;
    const seed = rnd(0, 40),
      T = this.recipe(id).T;
    entities.push((_: number, rd: number) => {
      if (x > T) return false;
      this.draw(id, x, { seed, ...where() }, undefined, was);
      was = x;
      x += rd;
    });
  },
  /** 還放得下一個新的小特效嗎。帶子一共 32 條，要替手上的武器留幾條；放不下就只剩粒子 */
  room: (keep = 12) => plasma.was < 32 - keep,
  /** 在星球表面播一次。n 是命中點（星球座標） */
  ground(id: VfxId, n: P3, s = 1, lv = 3) {
    const c = new V3().copy(n as V3).normalize();
    this.play(id, () => {
      const p = toWorld(c);
      return { p, d: p.clone().normalize(), s: s * range.fine, lv, ground: true };
    });
  },
};
