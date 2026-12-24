/* ───────────── 遊戲狀態與傷害結算 ───────────── */
const game = {
  mode: 'boot',
  planet: null,
  weapon: 0,
  time: 1,
  integrity: 100,
  total: 1,
  alive: 1,
  shown: 1,
  dead: 0,
  slow: 1,
  t: 0,
};
function damage(r, base = 0, iced = false) {
  // r：stamp() 回傳的受損面積／深度／死亡人口
  if (game.mode !== 'play') return;
  const o = Sim.settle(game, r, base, (TUNE.damage * foes.mult * (fort.on ? 0.25 : 1)) / game.planet.tough, iced);
  react.feel(o.lost);
  if (o.mass) hud.hit();
  store.s.kills += o.killed;
  if (o.broken) collapse();
}
