/* ───────────── 15 次元斬 ─────────────
   按住：拔刀，準心上出現一條貫穿畫面的細線，刀慢慢收回鞘裡；放開：收刀的喀一聲，靜下來，整條線才裂開。
   規則全在 src/sim/rift.ts。這裡接操作、聲音、慢動作、鏡頭與機體的動作，還有三個畫面：
   線與裂谷的光是 plasma 的帶子；整個畫面沿著線錯開、碎玻璃在 post-final.frag（uCut、uGlass），不另外佔繪圖指令。
   線以「畫圖用的鏡頭」為準（eye.cam），所以畫面上看到壓在誰身上，就是切到誰。 */
import { emit } from './bus';
import * as Sim from '../sim/index';
import { ARMS } from '../data/arms';
import { CALM, PI, TUNE, V3, clamp, lerp, rnd, rvec, sstep } from './core';
import { game } from './state';
import { K, fx, parts, toLocal, toWorld } from './fx';
import { rig } from './universe';
import { moves } from './moves';
import { entities, range } from './range';
import { ship } from './ship';
import { blade } from './blade';
import { foes, whereIs } from './foes';
import { ink } from './ink';
import { P, plasma } from './plasma';
import { RACK } from './rack';
import { eye, post } from './render';
import { sfx } from './sound';
import { WEAPONS } from './weapons';
import { aimAt, hitAt, input } from './input';
import { shot } from './shot';
import { vfx } from './vfx';

const T = ARMS.rift,
  ICE = [0.6, 1.5, 2.8] as const,
  GLASS = 0.75, // 碎玻璃多久恢復原狀（真實時間）
  LEAN = 0.32, // 附近沒有別的敵人時，線斜多少；每一刀換邊
  _d = new V3(),
  _u = new V3(),
  _p = new V3(),
  _q = new V3();
/** 收刀：整個人往下一沉，刀柄推到底 */
const SHEATHE = {
  T: 0.8,
  k: 3.2,
  hot: 0.3,
  keys: [
    [0, { gy: -0.012, gp: -0.12 }, 1, 1],
    [0.06, { gy: -0.03, gp: -0.22, tp: -0.16, hx: -0.2 }, 1.1, 1],
    [0.42, { gy: -0.026, gp: -0.18, tp: -0.13, hx: -0.16 }],
    [0.78, 0],
  ],
};

export const rift = new (class {
  on = false;
  /** 按了幾秒：真實時間，不受自己造成的慢動作影響 */
  t = 0;
  e = 0;
  cd = 0;
  /** 架勢擺出幾成（平滑過的） */
  w = 0;
  /** 世界剩幾成速度 */
  pace = 1;
  /** 收了刀、還沒裂開的那一次 */
  o: Sim.Rift | null = null;
  /** 線斜幾弧度 */
  ang = LEAN;
  /** 線上現在有誰 */
  marks = new Set<any>();
  private side = 1;
  private to = LEAN;
  private look = 0;
  /** 線看得見幾成、往兩邊拉開幾成、周圍壓暗幾成 */
  private a = 0;
  private long = 0;
  private hush = 0;
  private last: Sim.Plane | null = null;
  private heat = 0;
  /** 碎玻璃：第幾秒、多強、亂數 */
  private glass = { t: 9, k: 0, seed: 0 };
  private snd: any = null;
  get lv() {
    return Math.floor(this.e + 1e-6);
  }
  get tap() {
    return this.t < T.tap;
  }
  get busy() {
    return this.on || !!this.o || this.cd > 0 || !!blade.act;
  }
  begin() {
    if (this.busy) return false;
    this.on = true;
    this.t = this.e = this.long = this.look = 0;
    this.side = -this.side;
    this.ang = this.to = LEAN * this.side;
    this.marks.clear();
    sfx.own('rift_draw', { gain: 0.8, prio: true }, () => {
      sfx.own('lance_lock_1', { gain: 0.5, rate: 1.3, prio: true }, null);
      sfx.play('blade', { gain: 0.4, rate: 1.5, dur: 0.22 });
    });
    return true;
  }
  cancel() {
    this.on = false;
    this.snd?.stop(0.12);
    this.snd = null;
  }
  /** 被打中：掉一段 */
  jolt() {
    if (!this.on || this.e < 0.05) return;
    this.t = T.tap + T.stage * Math.max(0, this.lv - (this.e - this.lv < 0.3 ? 1 : 0));
    this.e = Sim.riftStage(this.t);
  }
  /** 現在這一刀的平面 */
  plane(a = this.ang): Sim.Plane {
    const cam = eye.cam,
      [x, y] = aimAt() as [number, number];
    _d.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.5)
      .unproject(cam)
      .sub(cam.position);
    _u.set(0, 1, 0).applyQuaternion(cam.quaternion);
    return Sim.plane(cam.position, _d, _u, a);
  }
  /** 裂谷從哪裡開始：準心指著的東西 */
  private aim(): any {
    const f = foes.find(input.x, input.y),
      h = f ? whereIs(f) : hitAt(...(aimAt() as [number, number]));
    if (!h) return null;
    const n: any = toLocal(h);
    if (f) n.foe = f;
    return n;
  }
  update(dt: number, rd: number) {
    const live = dt > 0 && fx.stop <= 0; // 暫停與停格時不蓄力
    this.cd = Math.max(0, this.cd - dt);
    if (this.on && (WEAPONS[game.weapon].id !== 'rift' || !this.fit())) this.cancel();
    if (this.o && !this.fit()) this.o = null;
    const wait = !!this.o,
      pace = wait ? 0.12 : this.on && !this.tap ? (this.t < T.hold ? T.slow[0] : T.slow[1]) : 1,
      ease = (k: number) => 1 - Math.exp(-rd * k);
    this.pace += (pace - this.pace) * ease(pace > this.pace && !this.on ? 26 : pace > this.pace ? 3 : 12);
    if (pace === 1 && this.pace > 0.995) this.pace = 1;
    this.w += ((this.on ? 1 : wait ? 0.85 : 0) - this.w) * ease(this.on ? 16 : 9);
    this.hush += ((wait ? 1 : this.on ? 0.35 + 0.2 * this.e : 0) * (CALM ? 0.5 : 1) - this.hush) * ease(wait ? 20 : 7);
    if (this.hush < 0.004) this.hush = 0;
    if (this.on && live) this.charge(rd);
  }
  private fit() {
    return game.mode === 'play' && ship.stun <= 0 && !blade.act && ['orbit', 'flight'].includes(rig.mode);
  }
  private charge(rd: number) {
    const was = this.lv;
    this.t += rd;
    this.e = Sim.riftStage(this.t);
    ship.ch = Math.max(ship.ch, 0.3);
    if (this.tap && input.down) return;
    if (!input.down) return this.release();
    this.long += (Sim.riftSpan(this.e) / T.span[1] - this.long) * (1 - Math.exp(-rd * 12));
    if (this.lv > was) emit('rift.lock', { lv: this.lv });
    this.snd = sfx.hold(this.snd, 'blackhole', { loop: true, gain: 0.1, rate: 1.1 });
    this.snd?.set?.(1.1 + 0.25 * this.e);
    this.snd?.vol?.(0.1 + 0.08 * this.e);
    // 線自己偏到壓得到最多敵人的角度：只挑附近的，不會整條亂轉
    if ((this.look -= rd) <= 0) {
      this.look = 0.12;
      const S = this.plane(0),
        up = _p.crossVectors(S.x as any, S.d as any);
      this.to = Sim.lean(range, S.eye, S.d, up, this.to, Sim.riftSpan(this.e)) ?? LEAN * this.side;
    }
    const turn = ((((this.to - this.ang + PI / 2) % PI) + PI) % PI) - PI / 2;
    this.ang += turn * (1 - Math.exp(-rd * 7));
    // 又壓到一架：一聲比一聲高
    const now = Sim.onLine(range, this.plane(), Sim.riftSpan(this.e));
    for (const o of now)
      if (!this.marks.has(o)) {
        this.marks.add(o);
        emit('rift.mark', { n: Math.min(9, this.marks.size) });
      }
    for (const o of this.marks) if (!now.includes(o as any)) this.marks.delete(o);
  }
  private release() {
    const { e } = this,
      n = this.aim(),
      S = this.plane();
    this.cancel();
    const o = range.by(
      'rift',
      () => new Sim.Rift(range, n, S, e, { split: (o, hit) => this.split(o, hit), crack: p => this.crack(p) }),
    );
    this.o = o;
    this.heat = 1;
    emit('weapon.fire', { id: 'rift' });
    emit('rift.sheathe', { e });
    if (ship.m >= 1) moves.play('fire', SHEATHE);
    if (e >= 3) shot.to('rift', 'still');
    // 等待的那段用真實時間算，否則會被自己的慢動作拖長；entities 會在離開星球時清空，所以 this.o 另外在 update 收
    let glow = 0;
    entities.push((dt: number, rd: number) => {
      const go = !o.done && o.advance(o.st === 'wait' ? (dt > 0 && fx.stop <= 0 ? rd : 0) : dt);
      if (this.o === o && (o.st === 'open' || o.done)) this.o = null;
      if (o.st === 'wait') return go ? undefined : false;
      glow += dt;
      const long = 0.7 + 0.6 * e;
      if (o.ground && glow < long) this.vein(o, sstep(0, 1, o.x), Math.pow(1 - glow / long, 1.6) * (0.5 + 0.17 * e));
      return go || (o.ground && glow < long) ? undefined : false;
    });
  }
  /** 裂谷底透出來的冷光 */
  vein(o: Sim.Rift, x: number, a: number) {
    o.arms.forEach((L, i) => {
      if (L.length < 3) return;
      const n = (L.length - 1) * x;
      plasma.strip(
        P.CRACK,
        a,
        1.1 * a,
        s => lerp(T.r[0], T.r[1], o.e / 3) * range.fine * 1.5 * (1.1 - 0.7 * s * s),
        (s, q) => {
          const j = Math.min(L.length - 2, Math.floor(s * n));
          q.copy(toWorld(_p.copy(L[j] as any).lerp(L[j + 1] as any, s * n - j)));
        },
        41 + i,
      );
    });
  }
  /** 裂谷裂到這裡：掀起一點塵與冷光的碎屑 */
  private crack(p: Sim.Vec3) {
    if (Math.random() > 0.5 * TUNE.parts!) return;
    const w = toWorld(_p.copy(p as any)),
      z = range.fine;
    for (let i = 0; i < 2; i++) {
      const v = _q
        .copy(w)
        .normalize()
        .multiplyScalar(rnd(0.08, 0.4) * z)
        .add(rvec(0.06 * z));
      parts.emit(K.SPARK, w.x, w.y, w.z, v.x, v.y, v.z, rnd(0.3, 0.9), rnd(0.0025, 0.006) * z, ...ICE);
    }
  }
  /** 裂開的那一刻 */
  private split(o: Sim.Rift, hit: any[]) {
    const { e } = o,
      S = o.plane(),
      full = o.lv > 2;
    this.cd = 0.55;
    this.a = 0;
    this.last = S;
    this.glass = { t: 0, k: e > 0 ? 0.55 + 0.15 * e : 0.3, seed: rnd(1, 40) };
    emit('rift.split', { e, n: hit.length, ground: o.ground });
    const at = o.ground
      ? toWorld(_p.copy(o.arms[0][0] as any)).clone()
      : new V3().copy((hit[0]?.w || new V3().copy(S.eye as any).addScaledVector(S.d as any, 3)) as any);
    if (full) ink.fire(at);
    if (full) shot.to('rift', 'fly', at);
    else if (shot.id === 'rift') shot.end();
    // 線上的敵人：各自沿著線的方向濺開
    hit.slice(0, 8).forEach((f, i) => {
      const p = new V3().copy(f.c || f.w),
        s = f.c ? f.R * 1.2 : foes.a * (0.5 + 0.12 * e);
      if (i < 5 && vfx.room()) vfx.play('riftHit', () => ({ p, d: S.x as any, s }));
      foes.sparks(p as any, 10 + 5 * o.lv, ICE as any);
    });
  }
  /** 擺好鏡頭之後才畫線，線才不會慢一格 */
  draw(rd: number) {
    const U = post.comp.uniforms,
      g = this.glass,
      o = this.o;
    g.t += rd;
    if (this.on || o) {
      this.last = o ? o.plane() : this.plane();
      this.a += (1 - this.a) * (1 - Math.exp(-rd * 22));
    } else this.a *= Math.exp(-rd * 16);
    if (this.a < 0.01) this.a = 0;
    this.heat = o ? 1 : this.on ? 0.45 + 0.13 * this.e : this.heat * Math.exp(-rd * 9);
    const shard = g.t < GLASS,
      S = this.last;
    if (!S || (!this.a && !shard)) return this.clear();
    const cam = eye.cam,
      e = o?.e ?? this.e,
      a = _p
        .copy(S.eye as any)
        .addScaledVector(S.d as any, 4)
        .project(cam),
      b = _q
        .copy(S.eye as any)
        .addScaledVector(S.d as any, 4)
        .addScaledVector(S.x as any, 0.4)
        .project(cam);
    // 蓄力時兩邊只錯開一點點，像繃緊的玻璃；裂開時整個滑開再合回來
    const x = clamp(g.t / GLASS, 0, 1),
      slip = shard ? 0.03 * g.k * sstep(0, 0.06, x) * Math.pow(1 - x, 2.2) : 0.0011 * e * this.a;
    U.uCut.value.set(
      a.x * 0.5 + 0.5,
      a.y * 0.5 + 0.5,
      Math.atan2(b.y - a.y, (b.x - a.x) * cam.aspect),
      slip * (CALM ? 0.25 : 1),
    );
    U.uGlass.value.set(x, shard ? g.k * (CALM ? 0.35 : 1) : 0, g.seed);
    if (this.hush) {
      const h = U.uHush.value;
      if (h.z < this.hush) h.set(a.x * 0.5 + 0.5, a.y * 0.5 + 0.5, this.hush);
    }
    if (this.a) this.line(S, o ? Sim.riftSpan(e) / T.span[1] : this.long, e, !!o);
  }
  private clear() {
    post.comp.uniforms.uCut.value.w = post.comp.uniforms.uGlass.value.y = 0;
    this.last = null;
  }
  /** 那條線：放在機體後面一點的地方，機體會擋住它，星球與敵人不會 */
  private line(S: Sim.Plane, long: number, e: number, still: boolean) {
    const cam = eye.cam,
      far = cam.position.distanceTo(ship.g.position) * 1.35,
      px = (2 * far * Math.tan((cam.fov * PI) / 360)) / innerHeight,
      reach = far * 5.5 * Math.max(cam.aspect, 1) * Math.tan((cam.fov * PI) / 360) * long,
      at = (s: number, q: any) =>
        q
          .copy(S.eye)
          .addScaledVector(S.d, far)
          .addScaledVector(S.x, (s * 2 - 1) * reach);
    // 收刀之後先亮到純白，再細到幾乎看不見，然後才裂
    const x = still ? this.o!.x : 0,
      thin = still ? 1 - 0.75 * sstep(0.35, 1, x) : 1,
      k = this.a * (still ? 1.35 : 0.5 + 0.2 * e);
    plasma.strip(P.STAR, k, 2, px * (2.8 + 0.4 * e) * thin, at, 50);
    if (e > 0.6) plasma.strip(P.STAR, 0.07 * k * thin, 0.2, px * (20 + 12 * e) * thin, at, 51);
    // 線壓到誰，誰的身上亮一點
    let i = 0;
    for (const f of still ? this.o!.marks : this.marks) {
      if (++i > 6 || plasma.was > 24) break;
      // 亮在線真的切過去的地方，不是在它的正中央
      const w = _p.copy(f.c || f.w).sub(S.eye as any),
        n = _q.crossVectors(S.d as any, S.x as any),
        r = (f.c ? f.R : foes.a * 0.26) * (1 + 0.12 * e);
      w.addScaledVector(n, -w.dot(n)).add(S.eye as any);
      plasma.strip(
        P.STAR,
        this.a * 0.9,
        1.6,
        r * 0.045,
        (s, q) => q.copy(w).addScaledVector(S.x, (s * 2 - 1) * r),
        52 + i,
      );
    }
  }
  /** 重播：同樣的裂谷再裂一次，只有畫面 */
  again(n: any) {
    const c = new V3().copy(n).normalize(),
      u = new V3(0, 1, 0).addScaledVector(c, -c.y).normalize(),
      w = new V3().crossVectors(u, c),
      arms = [0, 1].map(s =>
        Array.from({ length: 40 }, (_, i) => {
          const q = ((s ? -1 : 1) * i * 1.1) / 40;
          return new V3()
            .copy(c)
            .multiplyScalar(Math.cos(q))
            .addScaledVector(w, Math.sin(q))
            .addScaledVector(u, 0.3 * Math.sin(q))
            .normalize();
        }),
      ),
      o = { arms, e: 3 } as unknown as Sim.Rift;
    let t = 0;
    entities.push((dt: number) => {
      t += dt;
      this.vein(o, sstep(0, T.open, t), Math.pow(Math.max(0, 1 - t / 2.5), 1.6));
      return t < 2.5 ? undefined : false;
    });
  }
  /** 居合：左手扶鞘、右手握柄。拔出來一閃，刀隨著蓄力慢慢收回去，放開才推到底 */
  pose(o: any, k: number) {
    const w = this.w * k,
      R: any = RACK.rift;
    // 刀柄在鞘裡的位置：一閃時往右甩出去，再回到鞘口
    const swing = this.on ? sstep(0, 0.09, this.t) * (1 - sstep(0.16, 0.36, this.t)) : 0,
      out = (this.on ? 1 - this.e / 3 : 0) * this.w * (1 - swing);
    R.p[3][1][0] = 0.1 * swing;
    R.p[3][1][1] = 0.004 + 0.05 * swing;
    R.p[3][1][2] = R.z - 0.032 * out - 0.05 * swing;
    R.p[3][2][1] = -1.5 * swing;
    R.R[0][0] = 0.1 * swing;
    R.R[0][1] = 0.05 * swing;
    R.R[0][2] = R.h - 0.032 * out - 0.05 * swing;
    if (w < 0.01) return;
    o.gy -= 0.02 * w;
    o.gc -= 0.12 * w;
    o.tw += (0.06 - 0.6 * swing) * w;
    o.wy += (0.04 - 0.2 * swing) * w;
    o.rx -= 0.16 * w;
    o.tp -= 0.05 * w;
    o.ax += 0.5 * w;
    o.ak -= 0.75 * w;
    o.az += 0.1 * w;
    o.bx -= 0.4 * w;
    o.bk -= 0.35 * w;
    o.bz += 0.1 * w;
  }
})();
