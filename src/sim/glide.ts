/* ───────────── 自由飛行的運動 ─────────────
   速限和最近天體的距離成正比：靠近自動變慢、遠離自動變快，不必換檔。
   低空時機頭沿著星球弧度自動下彎（貼地飛）、快撞地時自動拉起。
   長程推進（burn）：自動對準目標，速度與最近天體的距離成正比，所以兩端都是平順的加減速。
   這裡只有位置、速度與朝向；按鍵、聲音、鏡頭震動都在外面。長度單位和恆星系座標相同。 */
import { clamp, lerp, sstep, type P3 } from './math';
import { Quat, Vec3 } from './vec';

/** 最低高度（星球半徑）：剛好在大氣殼外，再低會穿進雲裡 */
export const FLOOR = 1.11;
// 大星球可以貼得更低，但再低鏡頭的近平面會切到地面
const LOW = 0.062;
/** 長程推進的速度：離最近天體多遠，每秒就飛那段距離的幾倍 */
export const PUSH = 2.6;
/** 機頭高過地平線幾度就完全不幫忙貼地（正弦）：平飛輕輕扶著，拉高就立刻放手 */
export const LET = Math.sin((18 * Math.PI) / 180);
const FRONT = { x: 0, y: 0, z: -1 },
  RIGHT = { x: 1, y: 0, z: 0 },
  UP = { x: 0, y: 1, z: 0 };

/** 玩家想怎麼飛 */
export interface Controls {
  /** 能不能操作（失控時不行） */
  on: boolean;
  /** 轉向：左右、上下；mouse 是滑鼠的部分，追目標時會變小 */
  yaw: number;
  pit: number;
  roll: number;
  mouse: [number, number];
  /** 手指直接轉的角度 */
  look: [number, number];
  /** 按著倒車、前進；左右平移 */
  back: boolean;
  fwd: boolean;
  side: number;
  /** 鍵盤升降；drift 是甩尾：機頭隨便轉，機體照原來的方向滑 */
  lift: number;
  drift: boolean;
  /** 軟鎖定中：速度不隨高度變快，也不會越繞越高、飛出戰場 */
  lock: boolean;
  /** 手機的左手移動：x 右、y 前；run 是衝刺加速到幾成 */
  move: { x: number; y: number };
  run: number;
  /** 鍵盤推進、自動導航、要不要接管方向 */
  boost: boolean;
  auto: boolean;
  go: boolean;
  /** 剛抵達或正在煞車、放手就停 */
  settle: boolean;
  still: boolean;
  /** 衝刺剩幾秒；側閃的速度（星球半徑／秒）與方向 */
  dash: number;
  slip: number;
  slipV: P3;
}
export interface Goal {
  /** 從這裡過去的方向與距離 */
  way: P3;
  D: number;
  /** 半徑；小行星帶沒有 */
  R: number;
  /** 就在這個恆星系裡：瞄準側邊，抵達時星球正好在腳下 */
  local: boolean;
  /** 是最近的那顆、是小行星帶 */
  near: boolean;
  belt: boolean;
}
export interface Body {
  pos: P3;
  R: number;
}
/** 四周有什麼 */
export interface Sky {
  /** 最近的行星與距地表多遠 */
  near: (Body & { d: number }) | null;
  /** 影響手感的那顆：在 60 倍半徑內；solid 是它還在（沒爆炸） */
  local: Body | null;
  solid: boolean;
  /** 長度單位：附近星球的半徑 */
  un: number;
  /** 鏡頭相對貼近幾倍（size.ts 的 close）：大星球上飛得更低、相對更慢，繞一圈更久 */
  close?: number;
  suns: { p: P3; R: number }[];
  /** 其他恆星的最近距離 */
  far: number;
  goal: Goal | null;
  /** 目標的地表還沒載完，先慢下來等 */
  loading: boolean;
  /** 小行星帶裡要慢下來 */
  slow(d: number): number;
  /** 剛接上推進：找一個目標 */
  seek(f: P3, h: number): Goal | null;
  /** 不能穿過去的東西 */
  solids(push: (p: P3, r: number) => void): void;
}
/** 手感：速度、轉向慣性、貼地輔助、暈眩敏感、長槍蓄力時的減速 */
export interface Feel {
  fly: number;
  heavy: number;
  assist: number;
  calm: boolean;
  slow: number;
  /** 煞車動作做到幾成 */
  brake: number;
}

export class Glider {
  pos = new Vec3();
  vel = new Vec3();
  /** 朝向 */
  q = new Quat();
  /** 轉向速度；cy 是玩家想要的左右轉，機體立刻傾身，機頭慢半拍才跟上 */
  yaw = 0;
  pit = 0;
  roll = 0;
  cy = 0;
  bank = 0;
  /** 油門、巡航油門、長程推進做到幾成 */
  thr = 0;
  hold = 0;
  burn = 0;
  /** 速度，以及佔速限幾成：往前、往右 */
  speed = 0;
  nf = 0;
  ns = 0;
  /** 離地高度（星球半徑）、貼地做到幾成、上方 */
  h = 9;
  low = 0;
  up = new Vec3();
  private t = new Quat();

  /** 往前飛 dt 秒。回傳 true 表示抵達目標 */
  step(dt: number, C: Controls, S: Sky, F: Feel) {
    const { q, pos } = this,
      e = (r: number) => 1 - Math.exp(-dt * r),
      off = C.on ? 1 : 0,
      n = S.near,
      b = S.close || 1,
      un = S.un / b,
      c = S.local && S.solid ? S.local : null;
    let goal = S.goal;
    this.burn += ((C.go ? 1 : 0) - this.burn) * e(C.go ? 2.6 : 4);
    const gk = goal ? 1 - this.burn : 1;
    this.turn(dt, C, F, goal ? 0.12 : 1);
    const f = new Vec3().copy(FRONT).applyQuaternion(q),
      rt = new Vec3().copy(RIGHT).applyQuaternion(q),
      h = (this.h = c ? (pos.distanceTo(c.pos) / c.R - 1) * b : 9);
    if (c) this.up.copy(pos).sub(c.pos).normalize();
    // 推進中：機頭自己轉向目標
    if (C.go && !goal) goal = S.seek(f, h);
    let al = 1;
    if (goal) {
      const g = this.steer(goal, S);
      this.cy += clamp(g.dot(rt) * 2.2, -1.2, 1.2);
      const all = new Quat().setFromUnitVectors(f, g);
      q.premultiply(
        this.t.set(0, 0, 0, 1).slerp(all, Math.min(e(3.4) * this.burn, (2.1 * dt) / Math.max(f.angleTo(g), 0.01))),
      ).normalize();
      f.copy(FRONT).applyQuaternion(q);
      rt.copy(RIGHT).applyQuaternion(q);
      al = f.dot(g);
    }
    // 速限
    let d = n ? n.d : 1e9;
    const to = n ? new Vec3().copy(n.pos).sub(pos).normalize() : f.clone();
    for (const s of S.suns) {
      const ds = pos.distanceTo(s.p) - s.R;
      if (ds < d) {
        d = ds;
        to.copy(s.p).sub(pos).normalize();
      }
    }
    d = Math.min(d, S.far);
    const d0 = goal?.belt ? Math.min(d, goal.D) : C.go ? d : S.slow(d);
    d = S.slow(d);
    const G0 =
        (C.lock && c ? 1.5 * un : Math.max(1.15 * un, d * lerp(1.25, 0.6, sstep(1.5, 20, d / un)))) * F.fly * F.slow,
      top = lerp(f.dot(to) > 0.35 ? 1.6 : 4.5, 1.7, sstep(0.8, 0.2, h)),
      want = C.back ? 0 : off ? clamp(Math.max(C.fwd ? 1 : 0, this.hold, C.boost || C.auto ? 1 : 0), 0, 1) : 0.15;
    this.thr += (want - this.thr) * e(want > this.thr ? 4 : 9);
    if (this.thr < 0.004) this.thr = 0;
    const dz = C.dash > 0 ? 1.25 + 1.6 * C.dash : 0,
      s1 = Math.max(this.thr * (off && C.boost ? top : 1), dz) * G0,
      Rn = n && d0 === n.d ? n.R : un;
    let s2 = PUSH * F.fly * (d0 + 0.28 * Rn);
    if (goal?.near && n && S.loading && n.d < 66 * Rn) s2 *= 0.12;
    if (goal) s2 *= lerp(0.2, 1, sstep(-0.1, 0.7, al)); // 機頭還沒對準就先慢下來轉，才不會繞著目標打轉
    s2 = Math.max(s1, s2);
    const sp = this.burn > 0.01 ? Math.exp(lerp(Math.log(Math.max(s1, 0.02 * un)), Math.log(s2), this.burn)) : s1,
      // 手機的左手移動：前後左右一樣快。往後拉時貼著地面退，不會因為機頭朝下就往天上飄
      mv = C.move,
      G1 = G0 * lerp(1, Math.max(1.35, top), C.run),
      v = f.clone().multiplyScalar(mv.y > 0 ? Math.max(sp, mv.y * G1) : sp);
    if (mv.y < 0)
      v.addScaledVector(
        f
          .clone()
          .addScaledVector(this.up, -f.dot(this.up) * this.low)
          .normalize(),
        mv.y * G1,
      );
    if (C.lift) v.addScaledVector(new Vec3().copy(UP).applyQuaternion(q), off * C.lift * G0 * 0.42);
    v.addScaledVector(rt, off * C.side * (this.burn > 0.5 ? sp * 0.16 : G0 * 0.42) + mv.x * G1);
    if (C.lock && c) {
      const rise = v.dot(this.up);
      if (rise > 0) v.addScaledVector(this.up, -rise * sstep(0.6, 1.6, h));
    }
    const grip =
      this.burn > 0.3
        ? sp < this.vel.length()
          ? 14
          : 6
        : dz
          ? 9
          : C.back || F.brake > 0.2 || C.settle
            ? 5.2
            : Math.sqrt(mv.x * mv.x + mv.y * mv.y) > 0.05
              ? 6
              : C.still
                ? 3.6
                : 2.7;
    this.vel.lerp(v, e(C.drift ? 0.12 : grip));
    const arrived = !!goal && !!n && ((goal.near && n.d < 1.7 * Rn) || (goal.belt && goal.D < 20)),
      s0 = C.slip * clamp(h, 0.22, 1.1) * un,
      sl = s0 * C.slipV.x;
    if (c && h < 0.7) this.skim(c.R / b, h);
    pos
      .addScaledVector(this.vel, dt)
      .addScaledVector(rt, sl * dt)
      .addScaledVector(f, s0 * Math.min(0, C.slipV.z) * dt);
    this.speed = Math.hypot(this.vel.length(), sl);
    this.nf = Math.min(3, this.vel.dot(f) / G0);
    this.ns = (this.vel.dot(rt) + sl * 0.5) / G0;
    if (c) this.push(c.pos, c.R * (1 + Math.max((FLOOR - 1) / b, LOW)));
    S.solids((p, r) => this.push(p, r));
    this.low = c ? sstep(0.75, 0.12, h) : 0;
    if (c && h < 1.2) this.hug(dt, c, h, b, gk, F.assist, !C.roll);
    return arrived;
  }
  /** 軟鎖定：把鏡頭裡 from 的方向平順轉到 dir，並把地平線擺平（up 是上方），鏡頭不會跟著打滾 */
  track(dt: number, dir: P3, from: P3, up: P3) {
    const q = this.q,
      f = new Vec3().copy(from).applyQuaternion(q),
      all = new Quat().setFromUnitVectors(f, dir),
      k = Math.min(1 - Math.exp(-dt * 14), (6 * dt) / Math.max(f.angleTo(dir), 0.01));
    q.premultiply(this.t.set(0, 0, 0, 1).slerp(all, k));
    const X = new Vec3().copy(RIGHT).applyQuaternion(q).dot(up),
      Y = new Vec3().copy(UP).applyQuaternion(q).dot(up),
      a = -Math.atan2(X, Y) * Math.min(1, Math.hypot(X, Y) * 2) * (1 - Math.exp(-dt * 4));
    q.multiply(this.t.setFromAxisAngle({ x: 0, y: 0, z: 1 }, a)).normalize();
    this.bank = 0;
  }
  private turn(dt: number, C: Controls, F: Feel, ms: number) {
    const e = (r: number) => 1 - Math.exp(-dt * r),
      off = C.on ? 1 : 0,
      cy = off * (C.yaw + C.mouse[0] * ms * 1.35),
      cp = off * (C.pit + C.mouse[1] * ms * 1.05),
      [lx, ly] = C.look,
      lv = dt > 0 ? clamp(-lx / dt, -2.4, 2.4) * 0.6 : 0, // 手指轉視角是直接轉，機體只跟著傾身
      hv = 1 / Math.sqrt(F.heavy),
      b0 = this.bank;
    this.cy = cy + lv;
    this.yaw += (cy - this.yaw) * e(4.2 * hv);
    this.pit += (cp - this.pit) * e(5 * hv);
    this.roll += (off * C.roll * 1.6 - this.roll) * e(5);
    this.bank += (clamp(this.yaw + lv, -1.4, 1.4) * (F.calm ? 0 : 0.13) - this.bank) * e(3);
    this.q
      .multiply(this.t.setFromTurn(this.pit * dt - ly, this.yaw * dt - lx, this.roll * dt + this.bank - b0))
      .normalize();
  }
  /** 往目標該對準的方向：星球或恆星擋在路上就沿著邊緣繞過去 */
  private steer(t: Goal, S: Sky) {
    const g = new Vec3().copy(t.way),
      D = t.D,
      Y = new Vec3().copy(UP).applyQuaternion(this.q),
      block = (p: P3, r: number) => {
        const o = this.pos.clone().sub(p),
          x = -o.dot(g);
        if (x <= 0 || x > D) return;
        const q = o.addScaledVector(g, x),
          l = q.length();
        if (l >= r * 1.4) return;
        if (l < r * 0.02) q.copy(Y);
        g.copy(p)
          .addScaledVector(q.normalize(), r * 2.1)
          .sub(this.pos)
          .normalize();
      };
    if (t.local)
      g.multiplyScalar(D)
        .addScaledVector(Y.clone().addScaledVector(g, -Y.dot(g)).normalize(), t.R * 1.55)
        .normalize();
    if (S.local && !t.near) block(S.local.pos, S.un);
    for (const s of S.suns) block(s.p, s.R * 1.5);
    return g;
  }
  /** 貼地時不讓下墜太快，把多的速度轉成往前 */
  private skim(R: number, h: number) {
    const V = this.vel,
      vd = -V.dot(this.up),
      mx = Math.max(0, (h - (FLOOR - 1)) * 3.2 + 0.02) * R;
    if (vd <= mx) return;
    const s0 = V.length();
    V.addScaledVector(this.up, vd - mx);
    const s1 = V.length();
    if (s1 > 1e-6) V.multiplyScalar(Math.min(1.6, s0 / s1));
  }
  private push(p: P3, r: number) {
    const o = this.pos.clone().sub(p),
      l = o.length();
    if (l >= r) return;
    o.divideScalar(l || 1);
    this.pos.copy(p).addScaledVector(o, r);
    const vn = this.vel.dot(o);
    if (vn < 0) this.vel.addScaledVector(o, -vn);
  }
  /** 跟著星球弧度一起彎下去，飛再遠地平線都在原來的高度；俯得太陡時拉起，沒在滾轉時擺正 */
  private hug(dt: number, c: Body, h: number, b: number, gk: number, assist: number, level: boolean) {
    const q = this.q,
      t = this.t,
      u = this.pos.clone().sub(c.pos).normalize(),
      rise = u.dot(new Vec3().copy(FRONT).applyQuaternion(q)),
      g = this.low * assist * gk * (1 - sstep(LET * 0.6, LET, rise)),
      K = Math.min(1, g * 1.2);
    t.setFromUnitVectors(this.up, u);
    if (K < 1) t.slerp({ x: 0, y: 0, z: 0, w: 1 }, 1 - K);
    q.premultiply(t);
    this.vel.applyQuaternion(t);
    // 自動拉起：往前飛又俯得太陡時，把機頭帶到地平線下方一點，讓地平線落在畫面上緣、眼前大半是飛掠而過的地面
    const f = new Vec3().copy(FRONT).applyQuaternion(q),
      dv = -f.dot(u),
      mx = h > 0.95 ? 1 : Math.sin(Math.acos(1 / (1 + h / b)) * 0.8 + Math.max(0, h - 0.25) * 0.7),
      pu = clamp(this.nf * 1.6, 0, 1) * gk;
    if (dv > mx && pu > 0.05) {
      const x = f.cross(u);
      if (x.lengthSq() < 0.01) x.copy(RIGHT).applyQuaternion(q);
      q.premultiply(
        t.setFromAxisAngle(x.normalize(), Math.min(0.9, (dv - mx) * 3.2) * pu * Math.min(1, assist) * dt * 1.7),
      );
    }
    // 自動擺正：玩家沒在滾轉時，慢慢把地平線轉回水平
    if (level) {
      const X = new Vec3().copy(RIGHT).applyQuaternion(q).dot(u),
        Y = new Vec3().copy(UP).applyQuaternion(q).dot(u),
        a = clamp(-(Math.atan2(X, Y) - this.bank), -1, 1) * dt * 1.8 * g * Math.hypot(X, Y);
      q.multiply(t.setFromAxisAngle({ x: 0, y: 0, z: 1 }, a));
    }
    q.normalize();
  }
}
