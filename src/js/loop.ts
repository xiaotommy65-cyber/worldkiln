/* ───────────── 尺寸、畫質自適應、主迴圈 ───────────── */
import * as THREE from './three';
import * as Sim from '../sim/index';
import { Q, CALM, GFX, PI, QUALITY, TUNE, V3, clamp, gfxPref, lerp, sstep, typeOf } from './core';
import { game } from './state';
import { NOLOOK, SUN, camera, orbit, post, renderer, scene, shakeCam } from './render';
import { U, air, deck, ring, ringU, scars, surf, world } from './planet';
import { _q, fx, parts, rocks } from './fx';
import { swarm } from './swarm';
import { plasma } from './plasma';
import { ink } from './ink';
import { mark } from './hits';
import { shot } from './shot';
import { sway } from './sway';
import { store } from './store';
import { FOV, rig, univ } from './universe';
import { soon } from './moves';
import { entities } from './range';
import { laser, ship } from './ship';
import { cockpit } from './cockpit';
import { helm } from './helm';
import { flight } from './flight';
import { WEAPONS, missiles, pinch } from './weapons';
import { foes } from './foes';
import { exodus } from './exodus';
import { fist } from './fist';
import { arcweb } from './arcweb';
import { grapple } from './grapple';
import { rift } from './rift';
import { lance } from './lance';
import { react } from './react';
import { omens } from './omens';
import { radio } from './radio';
import { models } from './models';
import { music } from './music';
import { sfx } from './sound';
import { ruin } from './ruin';
import { belt } from './belt';
import { aim, aimAt, fire, hitAt, input, mid, pause, reticle, thrust } from './input';
import { hud } from './hud';
import { TALL, ui } from './ui';
import { guide } from './guide';
import { bay } from './bay';
import { camwork, reframe } from './camwork';
import { map } from './map';
import { shutter } from './shutter';
import { stick } from './touch';
import { gpu } from './gpu';
import { benching, late } from './late';

const canvasAt: any = {};
const forced = gfxPref !== 'auto' && !(GFX.real && !Q.has('q')); // 極致很吃顯示卡：在選單選了也照樣會自動降解析度；網址指定的（測試用）才固定
/* 上次在這台裝置跑得順的清晰度：開場就從這裡開始，不必每次先卡幾秒再慢慢降。
   換了螢幕大小、畫質分級或指定畫質就不採用；跑得順的話 perf 會照常升回去。 */
const FIT = 'worldkiln.fit',
  fitKey = () => [GFX.name, Math.max(screen.width, screen.height), devicePixelRatio || 1].join();
export let scale = (() => {
    try {
      const [k, s] = JSON.parse(localStorage.getItem(FIT) || '[]');
      if (!forced && k === fitKey() && s >= 0.4 && s < GFX.scale) return s as number;
    } catch {}
    return GFX.scale;
  })(),
  fitD = 3.4; // 入軌時離地球大小的星球多遠；實際用 fit()
let vast = 1; // 佔滿畫面的大星球：每個像素都要算地表，先把內部解析度降一點，不等掉幀
/** 清晰度最多到多少。站在地面上細節多、又不必畫太空，標準畫質跑得順就讓它畫到最清楚 */
const best = () => (GFX === QUALITY.mid && late.ground.now?.ground.on ? 1 : GFX.scale);
addEventListener('pagehide', () => {
  if (forced || benching()) return;
  try {
    if (scale < GFX.scale) localStorage.setItem(FIT, JSON.stringify([fitKey(), +scale.toFixed(3)]));
    else localStorage.removeItem(FIT);
  } catch {}
});
export function resize(refit?: any) {
  ui.fit();
  hud.arc();
  const w = innerWidth,
    h = innerHeight,
    dp = devicePixelRatio || 1,
    pr = Math.min(dp, GFX.real ? 2 : 1.75) * scale * vast, // 極致：螢幕有多細就畫多細，跑不動才降
    op = Math.max(pr, Math.min(dp, GFX === QUALITY.low ? 1.5 : 2));
  if (renderer.getPixelRatio() !== op || w !== canvasAt.w || h !== canvasAt.h) {
    canvasAt.w = w;
    canvasAt.h = h;
    renderer.setPixelRatio(op);
    renderer.setSize(w, h, false);
  }
  camera.aspect = w / h;
  ui.lift = TALL.matches ? Math.round(h * 0.085) : 0;
  reframe();
  const s = renderer.getDrawingBufferSize(new THREE.Vector2());
  post.size(Math.round((s.x * pr) / op), Math.round((s.y * pr) / op), s.x, s.y);
  const t = Math.tan((FOV * PI) / 360) * Math.min(1, camera.aspect),
    old = fitD;
  fitD = Math.sqrt(1 + 1 / Math.pow(0.86 * t, 2));
  if (refit && rig.mode === 'orbit')
    camera.position.setLength(1 + ((camera.position.length() - 1) * (fitD - 1)) / (old - 1));
}
/** 入軌時離這顆星球的中心多遠：越大的星球停得越貼近，佔滿越多畫面 */
export const fit = (p: Sim.Planet | null = univ.focus) => Sim.snug(p, fitD);
/** 環繞時可以拉多近、多遠。直向手機的 fitD 很大，上限要留得夠毀滅時後退 */
export function reach() {
  orbit.minDistance = Sim.snug(univ.focus, 1.7);
  orbit.maxDistance = Math.max(Sim.snug(univ.focus, 9), fit() * 1.9);
  if (GFX.msaa < 4) return; // 只有精緻與極致吃緊
  const v = 1 - 0.18 * sstep(1.6, 2.4, Sim.close(univ.focus || { R: 1 }));
  if (Math.abs(v - vast) < 0.02) return;
  vast = v;
  perf.due = true;
}
addEventListener('resize', () => {
  resize(true);
  reach();
  map.draw();
});
/* 幀率：量出螢幕每秒更新幾次，再決定每隔幾次畫一張（只用整數倍，間隔才會平均）。
   - 「跟著螢幕」時，高更新率的螢幕若連續 3 秒撐不住，就固定降到約 60；穩定的 60 比忽快忽慢順，也比把畫面弄糊好。
     降了不是永久的：60 順順跑上 30 秒就再試一次，試失敗的話下次多等一倍（最久 8 分鐘），免得一直忽快忽慢。
   - 開選單、暫停又沒在操作時降到約 30，省電也不發燙。 */
export const pace = {
  pref: (() => {
    try {
      return localStorage.getItem('worldkiln.fps') || 'auto';
    } catch {
      return 'auto';
    }
  })(),
  hz: 60,
  was: 0,
  d: [] as any[],
  p: 0,
  last: 0,
  act: 0,
  lock: false,
  rest: false,
  set(v: string) {
    this.pref = v;
    this.lock = false;
    try {
      localStorage.setItem('worldkiln.fps', v);
    } catch {}
  },
  div(rest: boolean) {
    const T = rest || this.pref === '30' ? 30 : this.pref === '60' || this.lock ? 60 : 0;
    return T ? Math.max(1, Math.round(this.hz / T)) : 1;
  },
  goal() {
    return this.hz / this.div(false);
  },
  // 取較短的那些間隔來算：偶爾掉幀只會讓間隔變長，不會變短。沒掉幀的 60 以下螢幕（省電模式）一律當 60，交給自動解析度判斷
  feed(now: number) {
    const v = now - this.p;
    this.p = now;
    if (v < 2 || v > 60) return;
    this.d.push(v);
    if (this.d.length < 60) return;
    const a = this.d.sort((x, y) => x - y),
      q = a[12],
      b = a.filter(v => v > q * 0.75 && v < q * 1.25),
      f = (1000 * b.length) / b.reduce((x, y) => x + y);
    this.d = [];
    // 間隔不整齊（機器太忙、計時器在抖）就不採信；連續兩次量到一樣的才換
    const mid = b[b.length >> 1],
      hz = Math.max(
        60,
        [60, 72, 75, 90, 100, 120, 144, 165, 180, 240].find(h => Math.abs(f / h - 1) < 0.05) || Math.round(f),
      );
    if (b.length < 20 || b.filter(v => Math.abs(v / mid - 1) < 0.08).length < b.length * 0.7)
      return void (this.was = 0);
    if (hz === this.was) this.hz = hz;
    this.was = hz;
  },
  skip(now: number) {
    this.rest = !map.on && !benching() && (ui.on || (!game.time && now - this.act > 1200));
    const n = this.div(this.rest);
    if (n > 1 && now - this.last < ((n - 0.5) * 1000) / this.hz) return true;
    this.last = now;
    return false;
  },
};
for (const t of ['pointerdown', 'pointermove', 'wheel', 'keydown'])
  addEventListener(t, () => (pace.act = performance.now()), { passive: true, capture: true });
/* 自動解析度：慢就降、順了再升。標準是「目標幀率」的八成；目標超過 60 時，畫面已經降到七成清晰度就不再為了高幀率繼續犧牲。
   - 切走再回來、換裝置方向時，會有單獨一幀隔很久，那不是跑不動，不列入計算。
   - 降到底還是一樣慢，代表瓶頸不在解析度（例如省電模式鎖在 30 FPS），就還給玩家清楚的畫面，除非之後又明顯變慢；一旦又跑得順，這個判斷就作廢。
   - 剛升回來沒多久又降，代表真的撐不住，下次要順得更久才再升（5 秒起，最久 160 秒）；撐得住就恢復成 5 秒。永遠不會鎖死在模糊的畫面。
   畫布固定在螢幕解析度，調整的只有 3D 的內部解析度；一樣記下 due，等下一幀開畫前才套用。 */
export const perf = {
  ms: undefined as any,
  t: 0,
  n: 0,
  cpu: 0,
  fps: 60,
  wait: 0,
  low: 48,
  from: null as any,
  gap: false,
  due: false,
  miss: 0,
  hold: 5, // 要順幾秒才升解析度
  calm: 0, // 已經連續順了幾秒
  held: 99, // 上次升解析度到現在幾秒
  back: 30, // 降到 60 之後，順幾秒才再試高幀率
  relax() {
    this.t = this.n = this.cpu = 0;
    this.wait = Math.max(this.wait, 1);
  },
  tick(rd: number, cpu: number) {
    const gap = rd > 0.25;
    if (rd > 2 || (gap && !this.gap)) {
      this.gap = true;
      this.t = this.n = this.cpu = 0;
      this.wait = 2;
      return;
    }
    this.gap = gap;
    this.t += rd;
    this.n++;
    this.cpu += cpu;
    if (this.t < 1) return;
    this.fps = this.n / this.t;
    this.ms = this.cpu / this.n;
    this.t = this.n = this.cpu = 0;
    this.held++;
    const G = pace.goal(),
      low = Math.min(this.low, G > 66 && scale > GFX.scale * 0.7 ? G * 0.8 : 48, G * 0.8);
    if (document.hidden || --this.wait > 0) return;
    this.calm = this.fps > G * 0.975 ? this.calm + 1 : 0;
    if (G >= 110 && pace.pref === 'auto') {
      if (this.fps < G * 0.8) {
        if (++this.miss > 2) {
          this.miss = 0;
          pace.lock = true;
          this.wait = 2;
        }
        return;
      }
      this.miss = 0;
      if (this.calm > 60) this.back = 30;
    }
    if (pace.lock && this.calm >= this.back && scale >= GFX.scale) {
      pace.lock = false;
      this.back = Math.min(480, this.back * 2);
      this.calm = 0;
      this.wait = 2;
      return;
    }
    if (forced) return;
    if (scale > best()) {
      scale = best();
      this.due = true;
      this.wait = 2;
      return;
    }
    if (this.calm > 10) this.low = 48;
    if (this.calm > 60) this.hold = 5;
    if (this.fps < low && scale > 0.45) {
      this.from ||= { s: scale, f: this.fps };
      scale *= clamp(Math.sqrt(this.fps / G), 0.65, 0.82); // 成本跟著像素數走，慢越多一次就降越多，少卡幾秒
      this.due = true;
      this.wait = 2;
      if (this.held < 20) this.hold = Math.min(160, this.hold * 2);
      this.held = 99;
    } else if (this.fps < low && this.from) {
      if (this.fps < this.from.f * 1.15) {
        scale = this.from.s;
        this.low = this.fps * 0.7;
        this.due = true;
        this.wait = 2;
      }
      this.from = null;
    } else if (this.calm >= this.hold && scale < best()) {
      this.from = null;
      scale = Math.min(best(), scale * 1.12);
      this.due = true;
      this.wait = 2;
      this.calm = this.held = 0;
    }
  },
};

let last = performance.now();
export let clock = 0; // 畫面時間：暫停、慢動作時照走
const _rp = new V3();
export function advance(rd: number) {
  const L = late.ground.now?.ground; // 站在地面上：太空這邊整個停住
  if (L?.on) return L.tick(rd);
  const D = late.drone.now?.drone; // 拍照中：時間由無人機決定，凍結時整個世界停住
  if (D?.on && !(rd = D.tick(rd))) return;
  let ts = game.time * game.slow;
  if (fx.stop > 0) {
    fx.stop -= rd;
    ts *= 0.03;
  } else ts *= shot.slow(rd) * rift.pace;
  const dt = rd * ts;
  plasma.clear(rd);
  game.t += dt;
  store.step(dt);
  U.uTime.value = game.t;
  clock += rd;
  ruin.update(dt, rd);
  if (game.time) shutter.update(rd);
  if (camwork.frame(ruin.t, rd)) reframe();
  univ.update(dt, rd);
  models.update(rd);
  if (univ.focus) world.rotation.set(0, univ.focus.rot, univ.focus.tilt, 'ZYX');
  U.uCloudRot.value -= dt * 0.0016;
  world.updateMatrixWorld(true);
  world.getWorldQuaternion(_q).invert();
  U.uSun.value.copy(SUN).applyQuaternion(_q);
  U.uCam.value.copy(camera.position).applyQuaternion(_q);
  foes.update(dt, rd);
  helm.track(rd);
  music.update(rd);
  exodus.update(dt);
  react.update(dt, univ.focus, () => game.mode === 'play');
  omens.update(dt);
  soon.tick(rd);
  if (input.down && game.weapon && game.time) {
    input.cd -= dt;
    if (input.cd <= 0) {
      if (fire() !== false) input.cd = pause();
    }
  }
  laser.update(dt, rd);
  lance.update(dt, rd);
  grapple.update(dt, rd);
  rift.update(dt, rd);
  fist.update(dt, rd);
  arcweb.update();
  for (let i = entities.length - 1; i >= 0; i--) if (entities[i](dt, rd) === false) entities.splice(i, 1);
  missiles.update(dt);
  pinch.update(rd);
  rocks.update(dt);
  parts.update(dt);
  swarm.ease = Math.min(1, scale / GFX.scale) ** 2;
  swarm.update(dt);
  scars.cool(dt * (TUNE.cool as any));
  surf.sync(dt);
  fx.update(dt, rd);
  shot.update(rd);
  rift.draw(rd);
  radio.tick(rd);
  guide.tick(rd);
  sfx.listen(camera, !!store.s.space);
  const target = Sim.cracked(game.integrity);
  U.uFrac.value += (target - U.uFrac.value) * (1 - Math.exp(-rd * 3));
  const fly = rig.mode === 'flight',
    sight = input.touch && ((stick.sight > 0 && rig.mode === 'orbit') || fly),
    h =
      game.mode !== 'play' || foes.lock
        ? null
        : sight
          ? hitAt(...(mid() as [number, number]))
          : input.over && !input.touch
            ? hitAt(input.x, input.y)
            : null;
  aim.tick(rd, fly, h || foes.lock || belt.under(...(aimAt() as [number, number])));
  thrust.tick(rd);
  mark.tick(rd);
  reticle.visible = !!h && !(fly && flight.low > 0.6) && !shot.play;
  if (h) {
    reticle.position.copy(h).multiplyScalar(1.02);
    reticle.lookAt(h.clone().multiplyScalar(3));
    reticle.scale.setScalar(
      WEAPONS[game.weapon].ret *
        (input.down ? 0.85 : 1) *
        (fly ? clamp(camera.position.distanceTo(h) * 0.5, 0.2, 1) : 1),
    );
    reticle.material.uniforms.uA.value = laser.on ? 0.25 : 1;
  }
}
// 第一幀
export function begin(t: number) {
  last = t;
  frame(t);
}
// 後製的共用設定：太空與地面都用這一份
function grade(look: { con: number; sat: number }) {
  const C = post.comp.uniforms,
    g = C.uGrade.value,
    k = 0.06;
  C.uTime.value = clock % 10;
  C.uBloom.value = 0.55 * (TUNE.bloom as any);
  C.uExpo.value = TUNE.expo;
  C.uSharp.value = lerp(0.55, 0.16, sstep(0.5, 1, scale));
  g.x += (look.con - g.x) * k;
  g.y += (look.sat - g.y) * k;
}
function frame(now: number) {
  requestAnimationFrame(frame);
  pace.feed(now);
  if (pace.skip(now)) return;
  const c0 = performance.now(),
    raw = (now - last) / 1000,
    rd = clamp(raw, 0, 0.05);
  last = now;
  if (gpu.lost) return;
  if (perf.due) {
    perf.due = false;
    resize();
  }
  if (!WORLDKILN.hold) advance(rd);
  const L = late.ground.now?.ground;
  if (L?.on) {
    clock += rd;
    grade(L.look);
    gpu.poll();
    L.draw(rd);
    perf.tick(raw, performance.now() - c0);
    late.tuner.now?.bench.tick(raw * 1000, performance.now() - c0);
    return;
  }
  shakeCam.copy(camera);
  L?.dive(shakeCam);
  if (!late.drone.now?.drone.on) shot.apply(shakeCam);
  sway.apply(shakeCam, rd);
  ui.view(shakeCam, rd);
  bay.update(shakeCam, rd);
  // 往後讓：環繞時照離地高度算，低空只退一點點；座艙裡更少，免得頭往後縮
  if (fx.far > 1e-3)
    shakeCam.translateZ(
      fx.far *
        0.075 *
        (univ.focus ? Math.min(2.4, camera.position.length() - 1) : ship.rs * 0.6) *
        (1 - 0.7 * cockpit.k),
    );
  // 出手的後座：鏡頭往後頂、往上抬一點。只動畫面不動瞄準，準心不會跑
  if (fx.jab > 1e-3 && !CALM) {
    const k = fx.jab * (TUNE.shake as any);
    shakeCam.translateZ(k * 0.035 * Math.min(1, ship.rs));
    shakeCam.rotateX(k * 0.01);
  }
  const a = fx.shake * fx.shake * (CALM ? 0.008 : 0.034) * (TUNE.shake as any),
    t = clock * 38;
  if (a > 1e-5) {
    const k = Math.min(1, ship.rs),
      sx = a * (Math.sin(t * 1.1) + Math.sin(t * 2.3 + 1) * 0.6),
      sy = a * (Math.sin(t * 1.3 + 2) + Math.sin(t * 2.9) * 0.6);
    shakeCam.translateX(sx * k);
    shakeCam.translateY(sy * k);
    shakeCam.rotateX(sy * 0.22 * (1 - k));
    shakeCam.rotateY(-sx * 0.22 * (1 - k)); // 平移隨艦體大小縮小，低空才不會把艦體震出畫面；少掉的份量改用轉動
    shakeCam.rotateZ(a * 0.35 * Math.sin(t * 0.9 + 4));
  }
  shakeCam.updateMatrixWorld();
  const C = post.comp.uniforms;
  C.uFlash.value.copy(fx.flash);
  C.uCA.value = fx.ca;
  grade(univ.focus ? typeOf(univ.focus).look : NOLOOK);
  hud.tick(rd);
  shutter.draw();
  if (late.tuner.now?.bench.bare) return late.tuner.now.bench.tick(raw * 1000, performance.now() - c0);
  if (map.on) return; // 星圖是蓋滿畫面的不透明 2D 畫布，底下的 3D 不必畫
  const D = late.drone.now?.drone;
  if (D?.on) D.frame(shakeCam, rd);
  {
    const u = post.comp.uniforms.uRush.value,
      s = ship.g,
      d = s.position.distanceTo(shakeCam.position) || 1,
      r = CALM
        ? 0
        : rig.mode === 'flight'
          ? flight.low * Math.min(1.3, rig.nf || 0) * 0.05 + (flight.dash > 0 ? 0.05 : 0)
          : 0,
      p = _rp.copy(s.position).project(shakeCam);
    u.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, (0.21 * s.scale.x) / (d * 2 * Math.tan((shakeCam.fov * PI) / 360)), r);
    post.motion(shakeCam, rd, r);
  }
  gpu.poll();
  if (univ.focus) air.update();
  U.uRing.value = ring.visible ? ringU.uFade.value : 0;
  ship.light();
  gpu.mark('影子');
  ship.shade();
  ink.draw(shakeCam, rd);
  post.render(scene, shakeCam, rd);
  if (D?.on) D.done(shakeCam);
  pace.rest ? perf.relax() : perf.tick(raw, performance.now() - c0);
  if (!WORLDKILN.hold && !pace.rest && !D?.on) swarm.guard(raw, pace.goal());
  deck.tick(rd, scale / GFX.scale);
  late.tuner.now?.bench.tick(raw * 1000, performance.now() - c0);
}
