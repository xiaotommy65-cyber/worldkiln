export {}; // 這個檔用到最上層的 await，要讓 TypeScript 當成模組；組裝時會拿掉這一行
/* ───────────── 啟動 ───────────── */
ship.init();
cockpit.init();
fort.join(foes);
await store.open();
FEATS.find(f => f.id === 'arms').goal = WEAPONS.length;
resize();
{
  const m = store.meta?.at,
    L = systemOf(m?.star || HOME);
  await gpu.first(L, L[m ? m.i : 1] || L[0]);
  gpu.boot = false;
}
detail.bake();
hud.init();
if (store.s.mech) ship.morph(true, true);
cockpit.on = !!store.s.fpv;
{
  const m = store.meta?.at;
  univ.t = store.meta?.t || 0;
  univ.enter(m?.star || HOME);
  const p = univ.planets[m ? m.i : 1] || univ.planets[0];
  univ.finish(p);
  univ.setFocus(p);
  // 不能在背景編譯的裝置，趁開始畫面還蓋著先把同一個恆星系的都畫好
  if (!gpu.side) for (let i = 0; i < 200 && (univ.job || univ.low.length); i++) univ.step(true);
  if (!m) store.arrive(p);
  camera.position.copy(niceDir(p)).multiplyScalar(fitD);
  univ.aim(univ.planets[univ.planets.indexOf(p) ? 0 : 1]);
  univ.update(0, 0);
  skyJob.update(univ.gal, 0, true);
}
if (Q.get('start') !== '0') {
  if (sessionTake('go')) {
    if (!store.s.guide) guide.begin();
  } else ui.enter();
}
addEventListener('pagehide', () => store.save());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) store.save();
  sfx.hide(document.hidden);
});
window.WORLDKILN = {
  gpu,
  air,
  detail,
  QUALITY,
  cockpit,
  foes,
  fort,
  moon,
  music,
  exodus,
  react,
  chime,
  damage,
  motion,
  moves,
  rack,
  soon,
  RACK,
  flight,
  gust,
  lane,
  get scale() {
    return scale;
  },
  game,
  scars,
  fx,
  parts,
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
  SoundManager,
  pick,
  toLocal,
  toWorld,
  univ,
  far,
  rig,
  ship,
  stars,
  map,
  laser,
  skyJob,
  TUNE,
  bench,
  WEAPONS,
  surf,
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
  pike,

  crescent,
  pwa,
  input,
  bay,
  armory,
  LOOKS: PLANETS.map(t => t.look),
  GFX,
  systemOf,
  systems,
  known,
  info,
  belt,
  ODD,
  kepler,
  galaxy,
  HOME,
  AU,
  LY,
  comp,
}; // 除錯與自動驗證用
requestAnimationFrame(t => {
  last = t;
  frame(t);
  $('#boot').classList.add('off');
  setTimeout(() => gpu.warm(), 30);
});
