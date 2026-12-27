/* ───────────── 13 蓄力長槍 ─────────────
   按住：側身蓄力，分三段、共約三秒；放開：擲出，貫穿敵人後插進星球，約一秒後從內部引爆，再飛回手上。
   第一段深湛藍的光繞著機體匯進槍尖；第二段整支槍泡進冰藍白的能量場，槍尖拉出一道鏡頭耀斑；第三段純白，遠處的光也湧進來，擲出去會貫穿整顆星球。
   插進星球後裂紋往外爬、越閃越快，最後往內一縮，從正面（三段時連背面）噴出光柱。
   顏色一律照「電漿升溫」：深湛藍 → 冰藍白 → 純白，由 plasmaC() 算；光、雲、塵都是特效工廠的配方，在 data/vfx.ts。
   輕點：短刺。蓄力中噴射（機甲）：連人帶槍突刺，動作在 blade.ts 的 thrust。
   擲出去的槍不在手上，要等它飛回來才能再用。 */
import { emit } from './bus';
import * as Sim from '../sim/index';
import { CALM, V3, clamp, lerp, rnd, sstep } from './core';
import { game } from './state';
import { eye, post } from './render';
import { K, fx, parts, toWorld } from './fx';
import { Pool } from './pool';
import { plasmaC } from './plasma';
import { rig } from './universe';
import { moves } from './moves';
import { motion } from './motion';
import { mecha } from './mecha';
import { ARMS, entities, nearK, range, run } from './range';
import { ship } from './ship';
import { flight } from './flight';
import { pike } from './pike';
import { cockpit } from './cockpit';
import { crackle, pillar, side, wake } from './pillar';
import { vfx, type Spot } from './vfx';
import { rack } from './rack';
import { shot } from './shot';
import { WEAPONS, _s, jet, jetPuff, toScreen, launch } from './weapons';
import { blade } from './blade';
import { foes } from './foes';
import { sfx } from './sound';
import { tap } from './haptics';
import { ink } from './ink';
import { input, ray } from './input';
import { target } from './target';

interface LANCEShape {
  L: number;
  wind: any;
  brace?: any;
  call?: any;
  hurl?: any;
  recall?: any;
  jab?: any;
}
export const LANCE: LANCEShape = {
  L: 0.47, // 槍長（艦體座標）
  // 蓄力時加在架勢上的姿勢：整個人側過來拉成一張弓，槍舉到耳後，左臂平舉指著目標，重心壓在後腳
  wind: {
    tw: -0.3,
    wy: -0.16,
    ry: -0.2,
    rx: 0.18,
    tp: 0.14,
    tr: 0.12,
    hy: 0.4,
    lx: 0.12,
    lz: 1.2,
    le: -0.42,
    gx: 0.03,
    gy: 0.094,
    gz: 0.066,
    gp: 0.2, // 槍尖略微上揚，從背後也看得到
    gb: 0.12,
    ax: 0.75,
    ak: -0.95,
    bx: -0.5,
    bk: -0.38,
    bf: 0.3,
    py: -0.024,
  },
};
// 第二段起加上去：弓再拉滿一點，腳踩得更開、後膝壓低、背後的零件張開
LANCE.brace = {
  tp: 0.08,
  rx: 0.06,
  wy: -0.06,
  tw: -0.08,
  ax: 0.2,
  ak: -0.2,
  bx: -0.16,
  bk: -0.3,
  gz: 0.012,
  py: -0.01,
};
// 槍不在手上、還插在星球裡：右手張開伸向它，像遙控著它
LANCE.call = {
  tw: 0.95,
  wy: 0.28,
  ry: 0.1,
  rx: 0.04,
  gx: -0.02,
  gy: 0.05,
  gz: -0.088,
  lx: -0.25,
  lz: 0.35,
  le: 0.5,
  ax: -0.15,
  ak: 0.2,
  bx: 0.1,
};
/* 擲槍的時間軸。WHIP 是從開始甩到離手：力量從腳、骨盆、腰、胸一路傳到手，手伸到最前面的那一刻槍才離手 */
const WHIP = 0.12;
{
  // 離手那一刻：右肩整個送到最前面，槍身對準目標
  const out = {
      ry: 0.25,
      wy: 0.32,
      tw: 0.58,
      tr: -0.12,
      rx: -0.5,
      wx: -0.2,
      tp: -0.2,
      hx: 0.5,
      hy: -0.3,
      gx: -0.012,
      gy: 0.088,
      gz: -0.112,
      gp: -0.04,
      gb: 0,
      lx: -0.5,
      lz: 0.6,
      le: 0.95,
      ax: 0.95,
      ak: -0.6,
      bx: -0.95,
      bk: -0.45,
      bf: 0.9,
      py: 0.004,
    },
    // 餘勢：身體被甩過去，右手一路掃到左腰，後腳跟著甩起來
    follow = {
      ry: 0.42,
      wy: 0.44,
      tw: 0.95,
      tr: -0.2,
      rx: -0.86,
      wx: -0.34,
      tp: -0.32,
      hx: 0.95,
      hy: -0.55,
      gx: -0.088,
      gy: -0.03,
      gz: -0.05,
      gp: -0.9,
      gb: 0.5,
      lx: -0.95,
      lz: 0.95,
      le: 0.6,
      ax: 1.15,
      ak: -1.25,
      bx: -1.15,
      bk: -1.0,
      bz: 0.3,
      bf: 0.9,
      py: -0.012,
    };
  LANCE.hurl = {
    T: 1.02,
    k: 3.8,
    hot: 0.3,
    free: { L: 1, R: 0 },
    fist: { L: [[0, 1]], R: [[0, 1], [WHIP, -1], [0.4, -0.3]] }, // prettier-ignore
    keys: [
      [0, 0],
      // 骨盆先轉，手還留在後面，把腰扭緊
      [0.045, { ry: 0.12, hx: 0.2, gz: 0.09, gy: 0.1, gp: 0.1, tw: -0.72, rx: 0.02, bx: -0.3, bk: -0.7 }, 1, 1],
      [WHIP - 0.01, out, 1.06, 1],
      [0.24, follow, 1.05, 1],
      [0.44, follow, 0.92],
      [0.74, follow, -0.07],
      [1, 0],
    ],
  };
  // 引爆與接槍：握拳往回一扯（引爆），手往外上方伸出去等，接住後整個人被帶著往後沉，槍在手上轉一圈再架好
  const back = ARMS.lance.back,
    yank = {
      gx: 0.03,
      gy: -0.012,
      gz: 0.07,
      tw: -0.85,
      wy: -0.3,
      ry: -0.25,
      rx: 0.16,
      tp: 0.16,
      hy: 0.5,
      lz: 0.7,
      ax: 0.7,
      ak: -0.8,
      bx: -0.45,
      bk: -0.3,
    },
    grab = {
      gx: 0.034,
      gy: 0.1,
      gz: -0.062,
      gp: 0.5,
      tw: 0.1,
      wy: 0.05,
      ry: 0,
      rx: 0.02,
      tr: 0.16,
      hx: 0.2,
      lx: -0.3,
      lz: 0.8,
      ax: 0.4,
      ak: -0.5,
      bx: -0.3,
      bk: -0.6,
    };
  LANCE.recall = {
    T: back + 0.66,
    k: 3,
    hot: back + 0.16,
    free: { L: 1, R: 0 },
    fist: { L: [[0, 1]], R: [[0, 1], [0.2, -1], [back - 0.02, 1]] }, // prettier-ignore
    twirl: [back + 0.03, back + 0.4],
    keys: [
      [0, 0],
      [0.06, yank, 1.1, 1],
      [0.18, yank, 0.9],
      [back - 0.1, grab, 1.04],
      [back, grab, 1],
      [
        back + 0.09,
        { ...grab, gx: 0.05, gy: 0.05, gz: 0.07, gp: 0, tw: -1.0, wy: -0.4, ry: -0.35, rx: 0.24, tr: 0.2, bk: -1.1 },
        1.1,
        1,
      ],
      [back + 0.36, { gx: 0.04, gy: 0.03, gz: 0.01, tw: -0.7, lz: 0.9, lx: 0.1 }],
      [back + 0.64, 0],
    ],
  };
  LANCE.jab = {
    T: 0.36,
    k: 3.6,
    hot: 0.09,
    free: { L: 0, R: 0 },
    keys: [
      [0, { gz: 0.03 }],
      [0.05, { gz: -0.105, tw: 0.3, wy: 0.16, rx: -0.26, bx: -0.5, ax: 0.7, ak: -0.8 }, 1.08, 1],
      [0.13, { gz: -0.09, tw: 0.26, wy: 0.14, rx: -0.22, bx: -0.46, ax: 0.65, ak: -0.76 }],
      [0.25, { gz: 0.012 }],
      [0.35, 0],
    ],
  };
}
/** 蓄到 e 段時多熱：第一段深湛藍、第二段冰藍白、第三段純白 */
const heat = (e: number) => clamp(e - 1, 0, 2);
/* 飛在外面的那支槍：和手上的是同一支（pike.ts），槍尖朝 -Z */
export const lances = new Pool(() => pike.loose());

// 從地裡噴出來的火花
const SPIT = [0.7, 1.35, 2.3];
// 蓄力時手機的心跳：[隔幾秒, 怎麼震]，一段比一段急、一段比一段重
const PULSE: [number, number | number[]][] = [
  [0.5, 8],
  [0.35, 12],
  [0.26, [10, 25, 16]],
];
export const lance = new (class extends Sim.Charge {
  w = 0; // 側身的程度（平滑過的）
  r = 0; // 槍插在星球裡、伸手等它的程度
  whip = false; // 這一次已經開始甩了
  hush = 0; // 周圍壓暗多少
  open = 0; // 背翼張開多少
  low: any = null; // 第三段的低頻聲
  out: any = null; // 飛在外面的那一支
  mesh: any = null;
  st = ''; // 飛在外面的那一支現在：go 飛出去 in 插著 back 飛回來
  cd = 0;
  spin = 0; // 蓄力的光轉到哪裡
  beat = 0; // 下一次心跳還有幾秒
  snd: any = null;
  get busy() {
    return this.on || !!this.sq || !!this.out || this.cd > 0 || !!blade.act;
  }
  override begin() {
    if (this.busy) return false;
    super.begin();
    this.beat = 0.5;
    return true;
  }
  // 蓄力中被打中
  override jolt() {
    if (!super.jolt()) return false;
    foes.sparks(ship.bow(), 20, plasmaC(heat(this.e)));
    return true;
  }
  // 現在瞄準的東西，格式和其他武器的 n 一樣；沒對準任何東西時是 null
  aim(far = 0) {
    return target(1, far);
  }
  cancel(f = 0.15) {
    if (this.on && shot.id === 'lance') shot.end();
    super.stop();
    this.snd?.stop(f);
    this.low?.stop(f);
    this.snd = this.low = null;
  }
  // 每幀更新光：槍尖的光照在機體上、周圍壓暗。沒在蓄力時很快收掉
  glow(rd: number) {
    const U = ship.u,
      e = this.e,
      q = this.sq,
      to = q ? 1 : this.on ? 0.92 * sstep(1.8, 2.8, e) : 0;
    this.hush += (to * (CALM ? 0.5 : 1) - this.hush) * (1 - Math.exp(-rd * (q ? 40 : this.on ? 6 : 16)));
    this.open += ((this.on || q ? sstep(0.9, 1.5, e) : 0) - this.open) * (1 - Math.exp(-rd * 9));
    if (this.hush < 0.004) this.hush = 0;
    const lit = this.on && this.t > ARMS.lance.tap;
    if (!lit && !q) {
      U.uTipC.value.multiplyScalar(Math.exp(-rd * 14));
      if (!this.hush) return;
    }
    const A = ship.bow(),
      z = ship.g.scale.x;
    if (lit) U.uTipC.value.set(...plasmaC(heat(e), 0.5 + 0.35 * e));
    if (q) U.uTipC.value.set(...plasmaC(2, 0.12));
    const c = eye.cam.position;
    U.uTip.value.set(A.x - c.x, A.y - c.y, A.z - c.z, 0.012 * z * z);
    const p = toScreen(A, 1);
    post.comp.uniforms.uHush.value.set(p.x, p.y, this.hush);
  }
  home() {
    if (this.mesh) lances.put(this.mesh);
    this.mesh = this.out = null;
    this.st = '';
  }
  update(dt: number, rd: number) {
    this.cd = Math.max(0, this.cd - dt);
    if (this.out && !entities.includes(this.out)) this.home();
    const held = this.on || this.sq;
    this.w +=
      ((this.sq ? 1 : this.on ? sstep(0.06, 0.3, this.t) : 0) - this.w) * (1 - Math.exp(-rd * (held ? 16 : 26)));
    const far = this.out && this.st === 'in' && !blade.act && rack.id === 'lance' ? 1 : 0;
    this.r += (far - this.r) * (1 - Math.exp(-rd * (far ? 7 : 22)));
    if (this.out && rack.id === 'lance') ship.hot = Math.max(ship.hot, 0.3); // 槍回來之前都面向它
    this.glow(rd);
    post.comp.uniforms.uHush.value.z = this.hush;
    if (!held) return;
    if (
      WEAPONS[game.weapon].id !== 'lance' ||
      !range.ok ||
      ship.stun > 0 ||
      blade.act ||
      !['orbit', 'flight'].includes(rig.mode)
    )
      return this.cancel();
    if (this.sq) {
      // 收縮：光全部縮進槍尖，只剩一個白點
      const q = this.sq,
        A = ship.bow(),
        z = ship.g.scale.x,
        x = clamp(1 - q.t / q.T, 0, 1);
      if (q.e >= 2) this.aura(A, z * lerp(1, 0.25, x * x), q.e, 1 + 0.5 * x, 0);
      // 收縮的最後一小段開始甩：手伸到最前面時剛好離手
      if (!this.whip && q.t - dt <= WHIP) {
        this.whip = true;
        if (ship.m >= 1) moves.play('fire', LANCE.hurl);
      }
      if ((q.t -= dt) > 0) return;
      this.cancel(0.03);
      return this.hurl(q.n, 1, q.e);
    }
    this.add(dt);
    if (dt > 0 && this.t > ARMS.lance.tap) {
      const { e } = this,
        own = sfx.source.lance_charge === 'file';
      this.snd = own
        ? sfx.hold(this.snd, 'lance_charge', { loop: true, gain: 0.35, exact: true })
        : sfx.hold(this.snd, 'laser', { loop: true, gain: 0.26, rate: 0.5 });
      this.snd?.set?.(own ? 1 + e * 0.25 : 0.5 + e * 0.42);
      if (own) this.snd?.vol?.(0.35 + e * 0.1);
      // 第三段：底下再疊一層，跟著畫面壓暗的程度變大聲
      if (e > 2 && sfx.source.lance_charge_overdrive === 'file') {
        this.low = sfx.hold(this.low, 'lance_charge_overdrive', { loop: true, gain: 0.02, exact: true });
        this.low.vol?.(0.8 * this.hush);
        this.low.set?.(0.96 + 0.26 * (e - 2));
      } else if (e > 2) this.low = sfx.hold(this.low, 'laser', { loop: true, gain: 0.34, rate: 0.2 });
      else if (this.low) this.low = this.low.stop(0.2) || null;
      this.charge(dt);
    }
    if (input.down) return;
    const n = this.aim(),
      k = this.k,
      e = this.e,
      tap = this.tap;
    this.whip = false;
    // 星艦沒有手臂可以甩，第一段放開就出手
    if (!tap && (e >= 2 || ship.m >= 1) && this.release(n)) {
      this.snd?.stop(0.02);
      this.low?.stop(0.02);
      this.snd = this.low = null;
      if (this.sq!.t > 0.4) sfx.own('lance_squeeze', { gain: 1.1, prio: true, exact: true }, null);
      if (this.lv > 2) shot.to('lance', 'wind');
      if (e >= 2) mecha.q.gz.v += 1.2; // 機體往後拉到底
      return;
    }
    this.cancel();
    if (tap) this.jab(n || this.aim(1.7));
    else this.hurl(n, k, e);
  }
  // 槍尾到槍尖的方向（世界座標）
  axis(A: any) {
    // 機甲握著的那支槍：直接用槍身的朝向，光才會貼著槍走
    if (ship.m > 0.5 && pike.k > 0.5)
      return new V3(0, 0, -1).transformDirection(pike.M[0]).transformDirection(ship.g.matrixWorld);
    return A.clone()
      .sub(ship.on(ship.m > 0.5 ? 29 : 0, 0, 0, 0))
      .normalize();
  }
  /** 在 p 播一次朝著 d 的特效 */
  pop(id: 'lanceRise' | 'lanceThrow' | 'lancePierce', p: V3, d: V3, s: number) {
    const S: Spot = { p: p.clone(), d, s, lv: this.lv };
    vfx.play(id, () => S);
  }
  /** 蓄力的光（配方 lanceCharge）。z 大小、e 蓄到幾段 */
  aura(A: any, z: number, e: number, a: number, dt: number) {
    this.spin += dt * (1 + e);
    // 座艙裡離眼睛太近，淡一點
    const S: Spot = { p: A, d: this.axis(A), s: z, a: a * (cockpit.k > 0.4 ? 0.35 : 1), dt };
    vfx.draw('lanceCharge', e, S, this.spin);
  }
  /* 蓄力中的每一幀：光、心跳震動、升段 */
  charge(dt: number) {
    if ((this.beat -= dt) <= 0) {
      const [T, p] = PULSE[Math.max(1, this.lv) - 1];
      this.beat = T;
      tap(p);
    }
    const A = ship.bow(),
      z = ship.g.scale.x,
      e = this.e;
    this.aura(A, z, e, 1, dt);
    if (e > 2 && !CALM) fx.shake = Math.max(fx.shake, 0.09 * (e - 2));
    fx.shake = Math.max(fx.shake, 0.05 * this.k);
    // 升段：鏘
    if (!this.rise()) return;
    const lv = this.lv;
    shot.to('lance', lv);
    if (lv > 1) this.pop('lanceRise', A, this.axis(A), z);
    emit('lance.lock', { lv });
  }
  // 短刺：一道短促的穿刺，直接命中瞄準的地方
  jab(n: any) {
    this.cd = 0.26;
    emit('weapon.fire', { id: 'lance' });
    if (ship.m >= 1) moves.play('fire', LANCE.jab);
    ship.ch = Math.max(ship.ch, 0.5);
    sfx.play('bolt', { gain: 0.3, rate: 0.7 });
    if (!n) return;
    const o = range.by('lance', () => new Sim.Jab(range, n));
    run(o, null, () => {
      if (o.done !== 'hit') return;
      const A = ship.bow(),
        w = new V3().copy(o.w as any);
      for (let i = 0; i < 26; i++) {
        _s.lerpVectors(A, w, i / 26);
        parts.emit(
          K.MOTE,
          _s.x,
          _s.y,
          _s.z,
          0,
          0,
          0,
          rnd(0.06, 0.16),
          rnd(0.005, 0.009) * lerp(ship.rs, 1, (i / 26) * (n.foe ? foes.a : 1)),
          ...plasmaC((i / 26) * 1.2),
        );
      }
      if (!n.foe) return;
      foes.sparks(w, 18, plasmaC(0.2));
      fx.punch(0.22, 0.03, 0);
    });
  }
  // 擲出
  hurl(n: any, k: number, e = 1) {
    const lv = Math.floor(e + 1e-6);
    if (!n) foes.air = 4;
    emit('weapon.fire', { id: 'lance' });
    ship.kick(1);
    // 段數越高越低沉、越響
    const [rate, gain] = [
      [1.12, 0.74],
      [1.12, 0.74],
      [1, 0.9],
      [0.9, 1.08],
    ][lv];
    sfx.own('lance_throw', { gain, rate, prio: lv > 2 }, () => {
      launch('antimatter');
      if (lv > 1) sfx.play('missile', { gain: 0.3 + 0.12 * lv, rate: 1.5 - 0.25 * lv });
    });
    if (lv > 2) sfx.give();
    fx.punch(0.24 + 0.2 * k + 0.16 * Math.max(0, lv - 1), 0, 0.04);
    if (lv > 1) {
      // 爆發：槍尖張開錐形震波，鏡頭一推，機體被餘勢往前帶
      const A = ship.bow(),
        d = this.axis(A),
        z0 = ship.g.scale.x;
      this.pop('lanceThrow', A, d, (0.7 + 0.15 * lv) * z0);
      motion.surge.v += 0.9 * lv;
      if (!CALM) flight.fov += 3.5 * lv;
    }
    const g = (this.mesh = lances.get()),
      o0 = Math.max(1, pike.o.x), // 飛出去時槍頭維持展開
      F = n?.foe,
      a0 = ship.g.scale.x,
      dir = new V3(),
      fw = new V3(0, 0, -1),
      fold = (o: number, hot: number) => g.userData.set(o, hot),
      face = (d: any) => g.quaternion.setFromUnitVectors(fw, dir.copy(d).normalize());
    // 滿三段的那一擊閃一次黑白：瞄著敵機就在貫穿時，否則在星球上爆開時
    let inked = lv < 3;
    const flash = (w: any) => {
      if (!inked) inked = ink.fire(w) || true;
    };
    const trail = wake(lv, a0);
    let size = a0,
      crack: ReturnType<typeof crackle> | null = null;
    const o = range.by(
      'lance',
      () =>
        new Sim.Javelin(
          range,
          n,
          n
            ? null
            : ray(input.x, input.y)
                .d.clone()
                .applyQuaternion(foes.i as any),
          k,
          e,
          {
            land(_, w) {
              size = nearK(w);
              crack = crackle(o.hit!, lv);
              fx.punch(0.16, 0.035, 0);
              vfx.ground('lanceLand', o.hit!, 0.55 + 0.15 * lv, lv);
              sfx.own('lance_drill', { gain: 1.1, prio: true, exact: true, at: w }, () =>
                sfx.play('rod', { gain: 0.9, prio: true, at: w }),
              );
            },
            pierce(w, i) {
              sfx.own('lance_pierce', { gain: 1, prio: true, rate: Math.min(1.4, 0.96 + 0.06 * (i - 1)), at: w }, null);
              lance.pop('lancePierce', new V3().copy(w as any), dir.clone(), foes.a);
              if (F) flash(w);
              fx.punch(0.2, 0.045, 0);
            },
            burst(j) {
              boom(1);
              flash(toWorld(j.hit));
              jet(j.hit, 1.1 + 0.7 * k, 0.8 * size, SPIT);
              pillar(j.hit!, lv, k);
              if (lv > 2) shot.to('lance', 'burst', toWorld(j.hit));
            },
            // 沒打到東西：在遠處炸成一顆冷白的火球
            air(w) {
              const p = new V3().copy(w as any),
                s = (0.3 + 0.16 * lv) * foes.a;
              flash(p);
              vfx.play('antimatterBurst', () => ({ p, d: dir, s }));
              foes.sparks(p, 30 + 20 * lv, plasmaC(0.4));
              fx.punch(0.25 + 0.15 * lv, 0.03, 0.04);
              sfx.own('lance_blast', { gain: 0.9, prio: true, exact: true, at: p }, () =>
                sfx.play('erupt', { gain: 0.9, rate: 1.12, prio: true, at: p }),
              );
            },
            crack: p => jetPuff(toWorld(p), 0.4, SPIT),
          },
        ),
    );
    // 這兩顆錄音的爆點不在開頭，要提早放：引爆在第 0.08 秒，接槍的「喀鏘」在第 0.364 秒
    let rung = false,
      caught = false;
    const boom = (x: number) => {
      if (rung || (1 - x) * ARMS.lance.stick > 0.08) return;
      rung = true;
      const at = toWorld(o.hit);
      sfx.own('lance_blast', { gain: 1.1, prio: true, exact: true, at }, () =>
        sfx.play('erupt', { gain: 1, rate: 1.12, prio: true, at }),
      );
      sfx.give();
    };
    // 飛出去：剛離手時整支槍拉長成一道光，後面拖著螺旋光帶；兩側留下音爆環
    let gone = 0,
      rings = 0;
    const fly = (dt: number) => {
      const P = new V3().copy(o.P as any),
        L = new V3().copy(o.L as any),
        end = F || !n ? Math.max(0.12, foes.a) : nearK(o.w),
        z = lerp(a0, end, o.grow);
      gone += dt;
      g.scale.set(z, z, z * (1 + 0.7 * sstep(0, 0.05, gone) * (1 - sstep(0.08, 0.2, gone))));
      if (P.distanceToSquared(L) > 1e-10) face(_s.subVectors(P, L));
      fold(o0, 0.8);
      g.position.copy(P);
      trail(P, z);
      vfx.draw('lanceFly', e, {
        p: _s
          .copy(P)
          .addScaledVector(dir, 0.34 * z)
          .clone(),
        d: dir,
        s: z,
        a: lerp(0.4, 1, side(P, dir)),
        dt,
      });
      if (lv > 1 && rings < lv - 1 && gone > 0.03 + 0.08 * rings) {
        rings++;
        this.pop('lanceRise', P, dir.clone(), (0.7 + 0.2 * rings) * z);
      }
      if (o.st === 'back') size = z;
    };
    // 插在地上：越鑽越深、裂縫往外噴火花，最後一瞬間往下一沉
    const stick = (dt: number) => {
      const x = o.x,
        w = toWorld(o.hit),
        j = 0.004 * x * x * size;
      boom(x);
      fold(lerp(o0, Math.max(o0, 2), x), 0.4 + 0.6 * x * x);
      face(w.clone().negate());
      g.scale.setScalar(size);
      g.position
        .copy(w)
        .multiplyScalar(1 + size * lerp(0.14, 0.04, x))
        .add(_s.set(rnd(-j, j), rnd(-j, j), rnd(-j, j)));
      for (let i = dt * (4 + 40 * x * x); i > 0; i--) if (Math.random() < i) jetPuff(w, (0.2 + 0.4 * x) * size, SPIT);
      crack!(x);
      vfx.draw('lanceStick', x, { p: w.clone().multiplyScalar(1 - 0.05 * size), d: dir, s: size, dt });
      fx.shake = Math.max(fx.shake, 0.05 + 0.12 * x * x);
    };
    // 轉著飛回手上
    const back = (dt: number) => {
      const x = o.x,
        y = x * x * (3 - 2 * x);
      if (!caught && (1 - x) * ARMS.lance.back <= 0.364) {
        caught = true;
        sfx.own('lance_catch', { gain: 0.8, prio: true, exact: true }, null);
      }
      fold(o0 * (1 - y), 0.5 * (1 - x));
      g.position.copy(o.P as any);
      g.scale.setScalar(lerp(size, ship.g.scale.x, y));
      g.quaternion.slerpQuaternions(g.quaternion, ship.g.quaternion, x * x);
      g.rotateX(dt * 26 * (1 - x));
    };
    const fn = (dt: number) => {
      const st = o.st;
      const more = o.advance(dt, size);
      if (more && o.st !== this.st) {
        this.st = o.st;
        // 引爆的機位（burst）自己會接到接槍，這裡不要搶
        if (!(o.st === 'back' && o.hit) && (lv > 2 || o.st === 'go'))
          shot.to('lance', lv > 2 ? o.st : 'throw', o.hit ? toWorld(o.hit) : null);
        if (o.st === 'back' && ship.m >= 1 && rack.id === 'lance' && !blade.act) moves.play('fire', LANCE.recall);
      }
      if (more) {
        if (st === 'go') fly(dt);
        else if (o.st === 'in') stick(dt);
        else back(dt);
        return;
      }
      this.home();
      if (o.done === 'hit') {
        rack.clack(1);
        emit('lance.back', {});
      }
      return false;
    };
    this.out = fn;
    entities.push(fn);
  }
  // 蓄力中噴射：整台機甲跟著槍衝出去
  rush() {
    const n = this.aim(),
      k = Math.max(0.25, this.k),
      e = this.e;
    this.cancel();
    this.cd = 0.3;
    emit('weapon.fire', { id: 'lance' });
    blade.spear(n, k, e);
    return true;
  }
})();
