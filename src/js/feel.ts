/* ───────────── 聲音與畫面衝擊 ─────────────
   大事發生時的聲音、頓一下、晃一下、閃一下。會跟著位置或動作走的特效（火花、碎片、光柱）留在各自的檔案。
   punch(晃動, 停頓秒數, 閃光, 閃光顏色) */
import { CALM, rnd } from './core';
import { bus } from './bus';
import { K, fx, parts } from './fx';
import { ship } from './ship';
import { cockpit } from './cockpit';
import { sfx } from './sound';
import { hud } from './hud';

const HOT = [1, 0.75, 0.5];
// 電影感：夠大的爆炸，鏡頭往後讓一下再靠回來；停頓的時間寫在 punch 裡
const back = (k: number) => (fx.pull = Math.max(fx.pull, CALM ? 0 : k));
/* 出手那一刻。投射武器要飛將近一秒才命中，各自的出手聲又是慢慢變大的，
   所以每一發另外補上馬上就有的：後座、槍口一閃、一聲短促的低音。
   [多重 0–1, 槍口光的顏色]；震動在 haptics.ts，開火鍵的反應在 keys.ts */
const SHOT: Record<string, [number, number[]]> = {
  laser: [0.3, [1, 2.4, 2.2]],
  missile: [0.55, [2.8, 1.4, 0.5]],
  asteroid: [0.8, [2.6, 1.5, 0.7]],
  antimatter: [0.9, [1.4, 1, 3]],
  blackhole: [0.8, [1.6, 0.8, 2.6]],
  rod: [1, [2.8, 2, 1.1]],
  cutter: [0.5, [2.6, 1.6, 0.6]],
  freeze: [0.4, [0.9, 2, 3]],
  quake: [1, [2.6, 1.6, 0.8]],
  flare: [0.7, [3, 1.5, 0.5]],
  drones: [0.45, [1, 2.2, 2.4]],
  lance: [0.6, [1, 2.2, 3]],
  grapple: [0.45, [0.6, 1.5, 2.6]],
  rift: [0.32, [0.6, 1.5, 2.8]],
  fist: [0.5, [0.6, 1.5, 2.6]],
  arc: [0.55, [0.8, 1.8, 3.2]],
};
bus.table({
  'weapon.fire'({ id }) {
    if (id === 'gatling') fx.jab = Math.max(fx.jab, 0.1); // 每秒二十幾發，槍口光與聲音它自己有
    const S = SHOT[id];
    if (!S) return;
    const [k, c] = S,
      p = ship.bow(),
      z = ship.rs;
    fx.jab = Math.max(fx.jab, k);
    ship.kick(0.4 + 0.6 * k);
    parts.emit(K.GLOW, p.x, p.y, p.z, 0, 0, 0, 0.09, (0.05 + 0.05 * k) * z, c[0], c[1], c[2]);
    if (id !== 'laser')
      sfx.play('bolt', { gain: 0.25 + 0.35 * k, rate: rnd(0.96, 1.04) * (0.95 - 0.35 * k), tag: 'shot', prio: true });
  },
  'planet.hit': ({ h }) => h.punch && h.punch[0] >= 0.7 && back(Math.min(0.85, h.punch[0] * 0.6)),
  'planet.dead': () => back(1),
  'weapon.swap': e => sfx.play('rack', { gain: 0.55, rate: e.rate }),
  // 刀聲：三刀各有高低
  'blade.hit': e => sfx.play('blade', { gain: 1, rate: [1, 1.12, 0.84][e.step], prio: true }),
  'blade.thrust': () => sfx.play('rod', { gain: 1, rate: 0.9, prio: true }),
  'lance.lock'({ lv }) {
    sfx.own('lance_lock_' + lv, { gain: 0.6 + 0.12 * lv }, () => {
      sfx.play('rack', { gain: 0.5 + 0.12 * lv, rate: [1.5, 1.5, 1.2, 0.72][lv] });
      if (lv === 3) sfx.play('quake', { gain: 0.3, rate: 0.7 });
    });
    fx.punch(0.14 + 0.08 * lv, lv > 1 ? 0.035 : 0, 0);
  },
  // 抓鉤：咬住的一頓、每繃緊一段的金屬聲、放手那一下
  'grapple.latch': ({ kind }) => fx.punch(kind === 'rock' ? 0.24 : 0.34, 0.045, 0),
  'grapple.tight'({ lv }) {
    sfx.play('rack', { gain: 0.42 + 0.12 * lv, rate: [1.4, 1.35, 1.1, 0.8][lv] });
    if (lv === 3) sfx.play('quake', { gain: 0.26, rate: 0.75 });
    fx.punch(0.12 + 0.07 * lv, lv > 1 ? 0.03 : 0, 0);
  },
  'grapple.fling'({ e, mass }) {
    fx.jab = Math.max(fx.jab, 0.5 + 0.17 * e);
    fx.punch(0.22 + 0.12 * e + 0.08 * mass, 0.02, 0.02);
  },
  // 次元斬：線壓到一架一聲，越多越高；收刀的一聲之後全部靜下來，裂開時聲音才一次湧出來
  'rift.mark': ({ n }) => sfx.play('blade', { gain: 0.2, rate: 1.7 + 0.12 * n, dur: 0.12, tag: 'mark' }),
  'rift.lock'({ lv }) {
    sfx.own('lance_lock_' + lv, { gain: 0.4 + 0.1 * lv, rate: 1.25 }, () =>
      sfx.play('rack', { gain: 0.36 + 0.1 * lv, rate: 1.8 - 0.2 * lv }),
    );
    fx.punch(0.06 + 0.03 * lv, 0, 0);
  },
  'rift.sheathe'({ e }) {
    sfx.own('rift_sheathe', { gain: 1, prio: true }, () => {
      sfx.play('rack', { gain: 0.7, rate: 2.1, dur: 0.1, prio: true });
      sfx.play('blade', { gain: 0.6, rate: 1.9, dur: 0.14, prio: true });
    });
    if (e) sfx.duck(0.28);
  },
  'rift.split'({ e, n }) {
    sfx.own('rift_shatter', { gain: 0.8 + 0.15 * e, prio: true }, () =>
      e
        ? sfx.own('collapse_shatter', { gain: 0.6 + 0.16 * e, rate: 1.3 - 0.08 * e, prio: true }, () =>
            sfx.play('shield', { gain: 1, rate: 1.4 - 0.1 * e, prio: true }),
          )
        : sfx.play('blade', { gain: 0.9, rate: 1.15, prio: true }),
    );
    if (e > 1) sfx.play('rod', { gain: 0.3 + 0.12 * e, rate: 0.7, prio: true });
    back(0.12 * e);
    fx.punch(0.2 + 0.2 * e + 0.03 * Math.min(6, n), e ? 0.05 : 0.02, CALM ? 0 : 0.02 + 0.02 * e, [0.7, 0.88, 1.1]);
  },
  // 電弧網：一聲一聲往上爬的爆裂，最後整條網一起炸開
  'arc.hop'({ n, at }) {
    fx.punch(0.05 + 0.012 * n, 0, 0);
    sfx.play('arc_zap_' + (1 + (n % 3)), { gain: 0.5 + 0.02 * n, rate: 0.86 + 0.03 * n, at, tag: 'zap' + (n % 3) });
  },
  'arc.over'({ n, at }) {
    fx.punch(
      0.2 + 0.07 * Math.min(10, n),
      n > 2 ? 0.03 + 0.004 * Math.min(12, n) : 0,
      CALM ? 0 : 0.03,
      [0.7, 0.88, 1.1],
    );
    sfx.play('arc_over', { gain: Math.min(1.15, 0.5 + 0.07 * n), rate: 1.2 - 0.03 * Math.min(12, n), at, prio: true });
    if (n > 7) back(0.4);
  },
  'arc.land'({ sea, at }) {
    sfx.play(sea ? 'arc_sea' : 'arc_strike', { gain: 1, at, prio: true });
  },
  // 鐵拳：扣住的一頓、捏爆、每升一段、打中
  'fist.grab'({ big }) {
    fx.punch(big ? 0.6 : 0.4, 0.06, 0);
    sfx.play('fist_grab', { gain: big ? 1.1 : 0.9, rate: big ? 0.8 : 1, prio: true });
  },
  'fist.crush'() {
    fx.punch(0.95, 0.11, 0.05, [0.7, 0.9, 1.1]);
    sfx.play('fist_crush', { gain: 1.1, prio: true });
  },
  'fist.tight'({ lv }) {
    sfx.play('rack', { gain: 0.42 + 0.13 * lv, rate: [1.3, 1.2, 0.95, 0.66][lv] });
    if (lv === 3) sfx.play('quake', { gain: 0.34, rate: 0.62 });
    fx.punch(0.13 + 0.08 * lv, lv > 1 ? 0.03 : 0, 0);
  },
  'fist.hit'({ e, foe }) {
    fx.jab = Math.max(fx.jab, 0.5 + 0.17 * e);
    if (foe) fx.punch(0.5 + 0.22 * e, 0.05 + 0.02 * e, CALM ? 0 : 0.03, [0.7, 0.9, 1.1]);
    if (foe) sfx.play('fist_hit', { gain: 0.8 + 0.1 * e, rate: 1.15 - 0.1 * e, prio: true });
    else sfx.play('asteroid', { gain: 0.8 + 0.14 * e, rate: 1.3 - 0.16 * e, prio: true });
    if (e > 1.99) sfx.give();
  },
  // 有錄音時，接槍的聲音由 lance 提早放，「喀鏘」才會剛好落在手上
  'lance.back': () => sfx.source.lance_catch === 'file' || sfx.play('rack', { gain: 0.45, rate: 1.7 }),
  'planet.hurt': e => e.deep && hud.hit(),
  'foe.down'({ foe }) {
    const big = foe.D.big,
      tiny = foe.kind === 'swarm';
    if (big) back(0.35);
    fx.punch(big ? 0.7 : tiny ? 0.18 : 0.4, big ? 0.11 : tiny ? 0 : 0.06, big ? 0.07 : tiny ? 0 : 0.03, HOT);
    sfx.play('burst', {
      gain: big ? 1 : tiny ? 0.5 : 0.8,
      rate: big ? 1.1 : tiny ? 1.6 : 1.4, // 小型機只取第一下爆裂，和飛彈命中分得開
      dur: big ? 0 : 0.6,
      tag: big ? 'burst' : 'kill',
      at: foe.w,
      prio: true,
    });
  },
  'shield.hit'({ side, left }) {
    fx.punch(0.5, 0.02, cockpit.k > 0.5 ? 0.03 : 0.012, [1, 0.62, 0.4]);
    sfx.play('shield', { gain: 0.7, rate: 0.8 + 0.35 * left, pan: side * 0.5, prio: true });
  },
  'shield.down'() {
    fx.punch(0.8, 0.12, 0.2, [1, 0.5, 0.3]);
    sfx.play('shield', { gain: 1, rate: 0.5, prio: true });
    sfx.play('missile', { gain: 0.5, rate: 0.8 });
  },
  'shield.up': () =>
    sfx.own('shield_deploy', { gain: 0.45 }, () => sfx.play('morph', { gain: 0.4, rate: 1.7, offset: 0.6 })),
  'fort.war': () => sfx.play('siren', { gain: 0.6, prio: true }),
  'fort.wave': e => e.stage === 3 && sfx.play('siren', { gain: 0.7, prio: true }),
  'flag.part'() {
    fx.punch(0.8, 0.1, 0.16, HOT);
    sfx.play('burst', { gain: 1, prio: true });
    sfx.own('metal_groan', { gain: 0.8, prio: true }, () => {});
  },
  'flag.jam': () => fx.punch(0.6, 0.08, 0.1, HOT),
  'flag.fire'() {
    sfx.own('flag_cannon', { gain: 1.1, prio: true }, () => {
      sfx.play('laser', { gain: 0.9, rate: 0.5, prio: true });
      sfx.play('missile', { gain: 1, rate: 0.5, prio: true });
    });
    fx.punch(0.5, 0.03, 0.04, [1, 0.7, 0.4]);
  },
  'flag.split'() {
    back(0.8);
    fx.punch(CALM ? 0.4 : 1.2, 0.14, 0.3, [1, 0.8, 0.55]);
    sfx.own('flag_sink', { gain: 1.4, prio: true }, () => {
      sfx.play('burst', { gain: 1.4, rate: 0.62, prio: true });
      sfx.play('shield', { gain: 0.8, rate: 0.4, prio: true });
    });
  },
  'moon.break'({ at }) {
    fx.punch(0.9, 0.12, 0.12, [1, 0.8, 0.55]);
    sfx.own('moon_break', { gain: 1.2, prio: true, at }, () => {
      sfx.play('burst', { gain: 1.1, rate: 0.55, prio: true, at });
      sfx.play('quake', { gain: 0.9, rate: 0.6 });
    });
  },
  'moon.crash'({ at }) {
    back(0.7);
    sfx.own('moon_impact', { gain: 1.4, prio: true, at }, () => {
      sfx.play('asteroid', { gain: 1.3, rate: 0.5, prio: true, at });
      sfx.play('antimatter', { offset: 0.14, gain: 0.9, rate: 0.55 });
    });
  },
  'warp.start': () => sfx.play('jump', { gain: 0.9, prio: true, rate: 0.9, exact: true }), // 爆點對上轉頭完、衝出去的 0.85 秒
  'warp.end'() {
    sfx.play('jump', { gain: 0.5, rate: 0.62, offset: 0.72 });
    fx.punch(0.3, 0, 0.03, [0.9, 0.95, 1]); // 抵達的第一眼就是星球，閃光不能蓋過它
  },
  'ship.morph': () => sfx.play('morph', { gain: 0.9, prio: true }),
  'ship.lock': () => fx.punch(0.28, 0, 0),
  'auto.end'() {
    sfx.play('dash', { gain: 0.5, rate: 0.6 });
    fx.shake = Math.max(fx.shake, 0.3);
  },
});
