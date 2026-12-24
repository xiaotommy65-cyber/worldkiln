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
function damage(r, base = 0) {
  // r：stamp() 回傳的受損面積／深度／死亡人口
  if (game.mode !== 'play') return;
  const i0 = game.integrity;
  game.integrity = Math.max(
    0,
    game.integrity -
      (((r.area + r.deep) * 62 + base) * (TUNE.damage as any) * foes.mult * (fort.on ? 0.25 : 1)) / game.planet.tough,
  );
  react.feel(i0 - game.integrity);
  const a0 = game.alive,
    cap = game.total * clamp(game.integrity / 24, 0, 1);
  game.alive = Math.max(0, Math.min(game.alive - r.kill, cap));
  if (r.kill > game.total * 2e-5) hud.hit();
  if (game.integrity <= 0) game.alive = 0;
  store.s.kills += a0 - game.alive;
  if (game.integrity <= 0) collapse();
}
