/* ───────────── 武器與畫面的接口 ─────────────
   武器的飛行、命中與傷害在 src/sim（range、shots、arms、melee），數值在 src/data/arms.ts 與 hits.ts。
   這裡把星球、敵人與機體現在的狀況告訴它，並把命中演出來。55、56、58、59 只負責畫。 */
const entities = [];
const HIT: any = Sim.HITS; // 每種命中的坑洞、傷害與特效份量，內容在 src/data/hits.ts
const ARMS = Sim.ARMS;
const range = new Sim.Range({
  get foes() {
    return foes;
  },
  get ok() {
    return game.mode === 'play';
  },
  get free() {
    return game.mode === 'play' && rig.mode !== 'warp';
  },
  get planet() {
    return !!univ.focus;
  },
  get flying() {
    return rig.mode === 'flight';
  },
  get eye() {
    return camera.position;
  },
  get look() {
    return camera.quaternion;
  },
  get size() {
    return TUNE.crater as any;
  },
  gunner: {
    bow: () => ship.bow(),
    pod: (s, k) => ship.pod(s, k),
    hand: () => ship.on(ship.m > 0.5 ? 29 : 0, 0, 0, 0),
    get at() {
      return ship.g.position;
    },
    get q() {
      return ship.g.quaternion;
    },
    get s() {
      return ship.g.scale.x;
    },
    get rs() {
      return ship.rs;
    },
  },
  wells,
  turn: () => world.getWorldQuaternion(_q),
  stamp: (n, o) => scars.stamp(n, o),
  blast: (n, o, done) => scars.blast(n, o, done),
  damage: (r, base, iced) => damage(r, base, iced),
  bore: (n, r) => surf.bore(new V3().copy(n as V3), r),
  freeze: (n, r) => surf.freeze(new V3().copy(n as V3), r),
  iced: n => surf.iced(n),
  scar: n => scars.scarAt(n)[0],
  count: k => store.s[k]++,
  later: (t, f) => react.at(t, f),
  dig: (n, o, base) => react.dig(n, o, base),
  hit(n, w, h, axis) {
    h.waves.forEach(o => fx.wave(n, o));
    fx.light(n, h.light);
    burst(w, { ...h.fx, axis } as any);
    fx.punch(...(h.punch as [any, any, any]));
  },
  shatter(n, w, h) {
    burst(w, { sparks: 60, debris: 16, smoke: 6, v: 1.2, s: 1, col: [0.7, 1.6, 2.4] });
    fx.wave(n, { d: 0.9, max: h.st.r * 5, w: 0.02, c: [0.5, 1.6, 2.4] });
  },
  through(n, o) {
    jet(o, 2.6, 1.3);
    jet(n, 1.3, 0.7);
    sfx.play('asteroid', { gain: 1.1, rate: 1.15, prio: true });
  },
});
const impact = (n, h, axis?) => range.impact(n, h, axis);
// 瞄準的東西現在在哪（渲染座標）；n.foe 有值時是敵人
const spot = n => new V3().copy(range.spot(n) as any);
// 離鏡頭多近：低空時火光與模型都要跟著縮小
const nearK = (w, a?, b?) => Sim.nearK(range, w, a, b);
const deny = () => !range.free;
// 持續效果只掛一份；星球切換時清單會被清空，所以每次都重新確認
const hold = fn => {
  if (!entities.includes(fn)) entities.push(fn);
};
/* 出手：s 是 src/sim 的一次出手；draw 每幀畫它，結束時 end(s) 收拾 */
const run = (s, draw, end: any = () => {}) =>
  entities.push((dt, rd) => {
    if (s.step(dt)) return draw?.(dt, rd);
    end(s);
    return false;
  });
const whoosh = () => sfx.play('jump', { offset: 0.86, rate: 1.9, gain: 0.2 });
