/* ───────────── 機體動態：讓星艦與機甲有重量 ─────────────
   每個關節都是一根二階彈簧（頻率 f＝跟得多快，阻尼 z＝會不會晃過頭）。身體用快而穩的彈簧，手腳、光環、翼片依序放慢、放鬆，
   所以動作會從軀幹一路傳到末端，急停時先往前晃再穩住。
   用解析解推進，不是逐步累加：一幀隔再久都不會發散，幀率不同結果也一樣。 */
import { CALM, PI, TAU, V3, clamp, sstep } from './core';
import { spring, sprung } from './spring';
import { rig } from './universe';
import { moves } from './moves';
import { mecha } from './mecha';
import { ship } from './ship';
import { rack } from './rack';
import { lance } from './lance';

// 轉向時各部位慢幾秒才跟上：頭最快、胸肩其次、骨盆，最後是背翼與光環
const LATE = { head: 0.05, chest: 0.12, hip: 0.16, wing: 0.22 };
export const motion = {
  kit: { spring, sprung }, // 測試用
  yaw: spring(1.7, 0.5),
  pit: spring(1.9, 0.55),
  lean: spring(2.1, 0.62),
  trail: spring(1.2, 0.4),
  surge: spring(1.5, 0.34),
  side: spring(1.7, 0.42),
  ring: spring(0.9, 0.55),
  fork: spring(3, 0.5),
  flare: spring(2.2, 0.42),
  sweep: spring(2.4, 0.6),
  shake: spring(5, 0.18),
  door: [spring(3.4, 0.62), spring(3.4, 0.62)],
  hold: [0, 0],
  spin: 0,
  ang: 0,
  pf: 0,
  ps: 0,
  act: null as any,
  roll: 0,
  // 各種姿勢目前佔多少（0–1）。dash 衝刺 brake 急煞 dodge 側閃 hit 受擊 stun 失控 coil 躍遷蓄力 warp 躍遷中 turn 躍遷後半段減速
  w: { dash: 0, brake: 0, dodge: 0, hit: 0, stun: 0, coil: 0, warp: 0, turn: 0 },
  sd: 1,
  LEN: { dash: 0.75, brake: 0.8, dodge: 0.62, hit: 0.4 },
  play(id: string, side = 1) {
    this.act = { id, t: 0, T: (this.LEN as any)[id] };
    this.sd = side;
    // 機甲有自己的時間軸招式；星艦只用這裡的姿勢權重
    if (ship.mech) {
      if (id === 'dash') moves.play('boost', [0, 0, 1]);
      else if (id === 'dodge') moves.play('boost', [side, 0, 0]);
      else moves.play(id, side);
    }
    if (id === 'brake') this.puff(0, 0, -1, 1.3);
    if (id === 'hit') {
      this.shake.v += side * 9;
      mecha.jolt(0.7 * side, true);
    }
  },
  // 噴射時機體先衝出去，鏡頭慢半拍才追上；x 右 y 上 z 前
  jump: [spring(2, 0.5), spring(2, 0.5), spring(2, 0.5)],
  leap(x: number, y: number, z: number) {
    const k = CALM ? 1 : 3.4;
    this.jump[0].v += x * k;
    this.jump[1].v += y * k * 0.8;
    this.jump[2].v += z * k;
    // 衝出去的瞬間噴一下，快停住時換另一邊噴，把自己煞住
    this.puff(x, y, z, 1.25);
    this.back = { t: 0.3, d: [-x, -y, -z] };
  },
  /* 錯拍跟隨：每個部位還差多少角度沒轉到 [左右, 上下]。機甲用它把一次轉身拆成頭、胸、骨盆、背翼依序跟上 */
  late: { head: [0, 0], chest: [0, 0], hip: [0, 0], wing: [0, 0] } as Record<keyof typeof LATE, number[]>,
  /* 姿態小噴口：噴流的方向與強度（機體座標，+Z 是背後），畫法在 ship.ts。x 右 y 上 z 前是機體被推去的方向，所以噴流相反 */
  vent: new V3(),
  /** 機甲待機時胸口的呼吸，背翼慢一拍跟著開合（mecha.ts 每幀寫入） */
  air: 0,
  back: null as null | { t: number; d: number[] },
  puff(x: number, y: number, z: number, k = 1) {
    this.vent.set(-x * k, -y * k, z * k);
  },
  open(s: number) {
    this.hold[s > 0 ? 1 : 0] = 0.9;
  },
  /* yaw、pit：這一幀機頭實際轉了多快；steer：玩家推桿的方向，比實際轉向早到，所以會先傾身再轉彎；nf、ns：前進與側向速度（正規化） */
  update(rd: number, { yaw, pit, steer, roll, nf, ns }: any) {
    if (rd <= 0) return;
    const a = this.act,
      W = this.w,
      go = (n: number) => 1 - Math.exp(-rd * n),
      R = rig,
      w = R.w;
    if (a && (a.t += rd) >= a.T) this.act = null;
    const on = (id: string) => (this.act?.id === id ? 1 : 0),
      wp = R.mode === 'warp';
    const T = {
      dash: on('dash') || (R.dash > 0 ? 1 : 0),
      brake: on('brake'),
      dodge: on('dodge') * (a && a.t < a.T * 0.72 ? 1 : 0),
      hit: on('hit'),
      stun: ship.stun > 0 ? 1 : 0,
      coil: wp && R.t < 0.72 ? 1 : 0,
      warp: wp && R.t >= 0.72 && w && w.t < w.ta ? 1 : 0,
      turn: wp && w && w.t >= w.ta && w.t < w.T - 0.55 ? 1 : 0,
    };
    for (const k in W) {
      (W as any)[k] +=
        ((T as any)[k] - (W as any)[k]) *
        go(k === 'coil' ? 6 : k === 'turn' ? 3.2 : k === 'stun' ? 5 : (T as any)[k] > (W as any)[k] ? 13 : 6);
      if ((W as any)[k] < 1e-3) (W as any)[k] = 0;
    }
    for (const k in LATE) {
      const e = this.late[k as keyof typeof LATE],
        d = Math.exp(-rd / LATE[k as keyof typeof LATE]);
      e[0] = clamp((e[0] + yaw * rd) * d, -0.6, 0.6);
      e[1] = clamp((e[1] + pit * rd) * d, -0.4, 0.4);
    }
    this.vent.multiplyScalar(Math.exp(-rd * 8));
    if (this.back && (this.back.t -= rd) <= 0) {
      const [x, y, z] = this.back.d;
      this.back = null;
      this.puff(x, y, z, 0.8);
    }
    // 加速度：前進速度變化推著身體前後晃，側向速度變化推著身體左右晃
    const af = clamp((nf - this.pf) / rd, -5, 5),
      as = clamp((ns - this.ps) / rd, -5, 5);
    this.pf = nf;
    // 急加速、急轉側向時也會自己噴。平穩飛行時不噴
    const px = -clamp((Math.abs(as) - 1.2) * 0.4, 0, 0.8) * Math.sign(as),
      pz = clamp((Math.abs(af) - 1.2) * 0.4, 0, 0.8) * Math.sign(af);
    if (Math.abs(px) > Math.abs(this.vent.x)) this.vent.x = px;
    if (Math.abs(pz) > Math.abs(this.vent.z)) this.vent.z = pz;
    this.ps = ns;
    sprung(this.yaw, yaw, rd);
    sprung(this.pit, pit, rd);
    sprung(this.lean, steer + roll, rd);
    sprung(this.trail, yaw, rd);
    sprung(this.surge, af * 0.32, rd);
    sprung(this.side, as * 0.22 + ns * 0.35, rd);
    sprung(this.shake, 0, rd);
    for (const s of this.jump) sprung(s, 0, rd);
    sprung(this.fork, Math.min(1, ship.ch), rd);
    sprung(this.flare, W.brake + W.turn * 0.8 + W.stun * 0.5 + lance.open * 0.8, rd);
    sprung(this.sweep, W.dash + W.warp - W.coil * 0.7, rd);
    for (const i of [0, 1]) {
      this.hold[i] = Math.max(0, this.hold[i] - rd);
      sprung(this.door[i], this.hold[i] > 0 ? 1 : 0, rd, this.hold[i] > 0.8 ? 2.2 : 1);
    }
    // 環形窯爐：出力越大轉越快；停下時順勢轉到最近的四分之一圈（造型四面對稱），看起來是慢慢卡進定位
    const want =
      (ship.th > 0.2 ? ship.th * 1.6 : 0) +
      ship.ch * 5 +
      W.dash * 7 +
      W.coil * 9 +
      W.warp * 3 +
      (rack.R.spin && ship.m >= 1 ? rack.R.spin * Math.min(1, ship.ch * 3) : 0);
    this.spin += (want - this.spin) * go(want > this.spin ? 4 : 1.1);
    if (this.spin > 0.25) {
      this.ang = (this.ang + this.spin * rd) % (PI / 2);
      this.ring.x = this.ang;
      this.ring.v = this.spin;
    } else {
      this.spin = want > 0.25 ? this.spin : 0;
      if (this.ang || this.ring.x) {
        const g = this.ang > 0.35 ? PI / 2 : 0;
        sprung(this.ring, g, rd);
        if (Math.abs(this.ring.x - g) < 2e-3 && Math.abs(this.ring.v) < 0.02) this.ring.x = this.ring.v = this.ang = 0;
      }
    }
    // 桶滾：星艦側閃時繞著自己轉一圈，機甲只側身
    this.roll = this.act?.id === 'dodge' ? -this.sd * TAU * sstep(0, 1, Math.min(1, a.t / (a.T * 0.86))) : 0;
  },
  // 艦上零件的局部動作：i 是骨頭編號，回傳是否需要轉動
  part(i: number, E: any, C: any) {
    const s = i % 2 ? 1 : -1,
      W = this.w;
    switch (i) {
      case 1:
        C.set(0, 0, 0.045);
        E.set(0, 0, this.ring.x);
        return this.ring.x !== 0;
      case 2:
      case 3:
        C.set(s * 0.021, 0, -0.012);
        E.set(0, -s * (this.fork.x * 0.1 + this.flare.x * 0.05), 0);
        return true;
      case 4:
      case 5:
        C.set(s * 0.08, -0.002, 0.055);
        E.set(
          this.pit.x * 0.05 - this.fork.x * 0.05,
          0,
          s * (this.side.x * 0.12 + this.air * 0.05 * ship.m) - this.late.wing[0] * 0.3 * ship.m,
        );
        return true;
      case 6:
      case 7:
        C.set(s * 0.024, -0.014, 0.105);
        E.set(
          clamp(-this.pit.x * 0.3 - s * this.lean.x * 0.34, -0.8, 0.8) + this.flare.x * 0.75,
          s * this.sweep.x * -0.42,
          s *
            (this.flare.x * 0.55 -
              this.sweep.x * 0.28 +
              s * this.trail.x * 0.1 +
              this.shake.x * 0.12 +
              this.air * 0.07 * ship.m) -
            this.late.wing[0] * 0.35 * ship.m,
        );
        return true;
      case 20:
      case 21:
      case 22: {
        const y = [0.017, -0.011, -0.011][i - 20],
          x = [0, -0.019, 0.019][i - 20];
        C.set(x, y, 0.176);
        E.set(
          clamp(-this.pit.x * 0.22 + this.flare.x * (y > 0 ? -0.3 : 0.3), -0.45, 0.45),
          clamp(-this.yaw.x * 0.24 - W.dodge * this.sd * 0.4, -0.45, 0.45),
          0,
        );
        return true;
      }
      case 23:
      case 24: {
        const k = i - 23,
          q = k ? 1 : -1;
        C.set(q * 0.093, 0.009, 0.0085);
        E.set(this.door[k].x * 2.05, 0, 0);
        return true;
      }
    }
    return false;
  },
};
