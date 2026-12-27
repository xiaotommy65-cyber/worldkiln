/* ───────────── 啟動 ─────────────
   進入點。模組之間可以互相 import，但載入當下只能用底層的東西（core、state、render、planet、space、fx、pool、spring、range），
   其餘要等這裡呼叫 init()、join() 或第一幀之後才用，這樣載入順序才不會有影響。 */
import { bus, emit } from './bus';
import './nav';
import './wire';
import './tally';
import './notices';
import './haptics';
import './feel';
import './witness';
import * as THREE from './three';
import * as Sim from '../sim/index';
import { $, GFX, PLANETS, Q, TUNE } from './core';
import { game } from './state';
import { bake, camera, eye, post, renderer, shakeCam } from './render';
import { U, air, deck, detail, scars, skins, surf, world, land } from './planet';
import { fx, parts, rocks, toLocal, toWorld } from './fx';
import { swarm } from './swarm';
import { damage } from './damage';
import { FEATS, packScar, store, unpackScar } from './store';
import {
  AU,
  HOME,
  LY,
  ODD,
  comp,
  far,
  galaxy,
  info,
  kepler,
  niceDir,
  rig,
  heaven,
  skyJob,
  stars,
  systemOf,
  systems,
  univ,
} from './universe';
import { belt } from './belt';
import { city } from './city';
import { drift } from './drift';
import { comet } from './comet';
import { moves, soon } from './moves';
import { motion } from './motion';
import { mecha } from './mecha';
import { entities, range, refit } from './range';
import { ink } from './ink';
import { mark } from './hits';
import { shot } from './shot';
import { dof } from './dof';
import { sway } from './sway';
import { plasma, plasmaC } from './plasma';
import { vfx } from './vfx';
import { laser, ship } from './ship';
import { cockpit } from './cockpit';
import { helm } from './helm';
import { suit } from './suit';
import { flight } from './flight';
import { pike } from './pike';
import { rack } from './rack';
import { WEAPONS, missiles } from './weapons';
import { blade, crescent } from './blade';
import { foes } from './foes';
import { exodus } from './exodus';
import { fort } from './fort';
import { fist } from './fist';
import { arcweb } from './arcweb';
import { grapple } from './grapple';
import { rift } from './rift';
import { lance } from './lance';
import { moon } from './moon';
import { react } from './react';
import { radio } from './radio';
import { SoundManager, sfx } from './sound';
import { music } from './music';
import { ruin } from './ruin';
import { input, pick, mid } from './input';
import { hud } from './hud';
import { chime, sessionTake, ui } from './ui';
import { guide } from './guide';
import { trigger } from './keys';
import { bay } from './bay';
import { map } from './map';
import { shutter } from './shutter';
import { advance, begin, fit, pace, perf, resize, scale } from './loop';
import { hand, pwa, stick, wheel } from './touch';
import { gpu } from './gpu';
import { late, openStudio } from './late';
import { assets } from './assets';
import { models } from './models';
import { bgm } from './stream';
import { back } from './back';
import { course } from './course';
import { trace } from './trace';
import { latch } from './latch';
import { tracks } from './tracks';
import { wear } from './wear';
import { gyro } from './gyro';

ship.init();
cockpit.init();
helm.init();
fort.join(foes);
await store.open();
const testing = sessionTake('bench') || Q.get('bench') === '1';
if (testing) store.guest();
FEATS.find(f => f.id === 'arms')!.goal = WEAPONS.length;
for (const w of WEAPONS) refit(w.id);
refit('blade');
resize();
// 別人分享的星標網址（?star=…&p=…）優先，沒有才回到上次離開的地方。用過就從網址拿掉，重新整理才不會又跳回去
const visit = Sim.readStar(Q.get('star'), Q.get('p'));
if (visit) {
  Q.delete('star');
  Q.delete('p');
  try {
    history.replaceState(history.state, '', location.pathname + (Q.size ? '?' + Q : '') + location.hash);
  } catch {}
}
{
  const m = visit || store.meta?.at,
    L = systemOf(m?.star || HOME);
  const p = L[m ? m.i : 1] || L[0];
  wear.ask(p); // 和著色器同時準備
  await gpu.first(p);
  for (let i = 0; i < 60 && wear.due(p); i++) await new Promise(r => setTimeout(r, 40)); // 最多多等兩秒多，還沒好就先開場
  gpu.boot = false;
}
detail.bake();
hud.init();
gyro.init();
if (store.s.mech) ship.morph(true, true);
cockpit.set(store.s.fpv as number);
{
  const m = visit || store.meta?.at;
  univ.t = store.meta?.t || 0;
  univ.enter(m?.star || HOME);
  const p = univ.planets[m ? m.i : 1] || univ.planets[0];
  univ.finish(p);
  univ.setFocus(p);
  // 不能在背景編譯的裝置，趁開始畫面還蓋著先把同一個恆星系的都畫好
  if (!gpu.side) for (let i = 0; i < 200 && (univ.job || univ.low.length); i++) univ.step(true);
  if (visit || !m) store.arrive(p);
  camera.position.copy(niceDir(p)).multiplyScalar(fit(p));
  if (!m) univ.aim(univ.planets[0]); // 新遊戲先帶去熔岩星；之後由領航決定
  univ.update(0, 0);
  heaven.bake();
  skyJob.update(univ.gal, 0, true);
}
await ui.worn; // 介面的材質圖換好了才掀開
ship.idle();
if (Q.get('start') !== '0' && !testing && !Q.has('vfx')) {
  if (sessionTake('go')) {
    guide.meet();
  } else ui.enter();
}
if (!ui.title) back.arm();
addEventListener('pagehide', () => store.save());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    store.save();
    dispatchEvent(new Event('blur')); // 有些手機切走時不送 blur：手指與按鍵一律當作放開，回來才不會自己一直開火
  }
  sfx.hide(document.hidden);
});
window.WORLDKILN = {
  city,
  wear,
  eroder: Sim.eroder,
  civOf: Sim.civOf,
  bake,
  land,
  bus,
  course,
  trace,
  latch,
  gyro,
  gpu,
  air,
  detail,
  deck,
  cockpit,
  helm,
  suit,
  foes,
  fort,
  moon,
  music,
  exodus,
  react,
  radio,
  chime,
  trigger,
  damage,
  motion,
  moves,
  rack,
  soon,
  flight,
  get scale() {
    return scale;
  },
  game,
  scars,
  fx,
  parts,
  swarm,
  rocks,
  entities,
  perf,
  pace,
  advance,
  camera,
  shakeCam,
  world,
  U,
  post,
  renderer,
  sfx,
  missiles,
  ruin,
  range,
  ink,
  plasma,
  plasmaC,
  vfx,
  sway,
  shot,
  dof,
  eye,
  mark,
  mid,
  SoundManager,
  pick,
  toLocal,
  toWorld,
  univ,
  tracks,
  far,
  rig,
  ship,
  stars,
  map,
  laser,
  skyJob,
  TUNE,
  get bench() {
    return late.tuner.now?.bench;
  },
  WEAPONS,
  surf,
  skins,
  store,
  packScar,
  unpackScar,
  FEATS,
  ui,
  guide,
  hud,
  shutter,
  stick,
  hand,
  wheel,
  mecha,
  blade,
  lance,
  grapple,
  rift,
  fist,
  arcweb,
  pike,

  crescent,
  pwa,
  input,
  bay,
  late,
  assets,
  models,
  bgm,
  THREE: {
    WebGLRenderTarget: THREE.WebGLRenderTarget,
    ShaderMaterial: THREE.ShaderMaterial,
    PlaneGeometry: THREE.PlaneGeometry,
    Scene: THREE.Scene,
    Camera: THREE.Camera,
    Mesh: THREE.Mesh,
  },
  PLANETS,
  GFX,
  systemOf,
  systems,
  info,
  belt,
  drift,
  comet,
  ODD,
  kepler,
  galaxy,
  HOME,
  AU,
  LY,
  comp,
  neb: Sim.nebulaeNear,
}; // 除錯與自動驗證用
requestAnimationFrame(t => {
  begin(t);
  $('#boot').classList.add('off');
  setTimeout(() => {
    gpu.eager = !!testing;
    const warm = gpu.warm();
    if (testing) late.tuner.load().then(m => m.bench.auto(warm));
    models.start();
    vfx.load();
    if (Q.has('vfx')) openStudio(Q.get('vfx') || '');
    if (store.slow) emit('save.slow', {});
  }, 30);
});
