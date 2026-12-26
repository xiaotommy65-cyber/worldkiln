// 圖鑑（gallery.mjs）與展示間（play.mjs）共用的清單與鏡頭位置。VIEW 裡的函式都在遊戲網頁裡執行，不能用到外面的變數。
export const PLANETS = [['p0', '類地行星', 1], ['p1', '熔岩星', 0], ['p2', '冰封行星', 4], ['p3', '荒岩星', 2], ['p4', '氣態巨行星', 3], ['p5', '海洋星', 5, 1], ['p6', '結晶星', 6, 1], ['p7', '都市星', 7, 1], ['p8', '裸核星', 8, 1], ['p9', '甲烷星', 9, 1], ['p10', '空殼星', 10, 1], ['p11', '晨昏星', 11, 1]]; // 代號、名稱、母星系第幾顆；第四欄有值時，第三欄是型態，到最近有這一型的恆星系去拍
export const STARS = [['sun', '翻騰的太陽', [[9, .25], [5, .1], [2.6, .5], [1.45, .1]]], ['pulsar', '脈衝星', [[90, .3], [45, .2], [20, .5], [8, .1]]], ['hole', '黑洞', [[60, -.3], [34, -.33], [24, .1], [16, -.36]]],
  ['binary', '雙星', [[3.4, .5], [2.6, .25], [1.7, .4], [1.1, .2]]], ['giant', '紅巨星', [[8, .25], [3.4, .1], [2.2, .4], [1.4, .1]]], ['dwarf', '白矮星', [[2200, .3], [1100, .35], [100, .35], [9, .2]]], ['magnetar', '磁星', [[80, .3, 1.6], [28, .25, 7], [26, .2, .16], [8, .2, 4]]],
  ['belt', '小行星帶', [[.72, 5], [1, 0], [1.02, .1], [.99, .2]]]]; // 前兩個數字是距離（恆星半徑的倍數）與高度；磁星第三個是週期裡的秒數；小行星帶是（帶子半徑的倍數，厚度的倍數）
export const CRAFT = [['ship', '星艦'], ['mech', '機甲'], ['boost', '機甲噴射', null, '八個方向各噴一次。遊戲裡是 Shift＋方向鍵，或連按兩下方向鍵；手機把搖桿往任何方向輕甩'], ['swap', '武裝重組', null, '十三把武器輪流換裝並開火'], ['slash', '三連斬', null, '右上劈下、反手撩起、轉身橫斬。遊戲裡連按三次 X'], ['pike', '長槍三段蓄力', null, '自動示範：三段各蓄一次再擲出，最後短刺。按「慢四倍」看槍頭怎麼張開。遊戲裡按 V 變機甲、按 [ 選長槍，按住滑鼠蓄力'], ['foe', '敵方小隊'], ['swarm', '蜂群機', { jet: 1, swarm: 6 }, '整群一起掠過，用範圍武器或旋管機砲最快'], ['boat', '飛彈艇', { boat: 2, jet: 2 }, '停在後面放追蹤飛彈；飛彈可以打掉，也可以側閃'], ['aegis', '護盾艦', { aegis: 1, jet: 4 }, '替同伴擋傷害，先打它，或用穿甲棒、光刃'], ['moon', '衛星墜落', null, '打碎衛星，它會裂開砸在星球上。遊戲裡把準心壓到衛星上開火'], ['fort', '聯邦駐軍', { fort: 0 }, '艦隊在巡邏，你開火才會開戰：先兩波敵機，再來是旗艦'], ['flag', '聯邦旗艦', { fort: 3 }, '先打護盾產生器，再打主砲核心；主砲蓄力時打它可以打斷，或在發射前噴射閃開']]; // 第三欄是直接叫出來的編隊（fort 是駐軍的第幾波），第四欄是展示間的說明
export const VIEW = {
  // 在駐軍星球直接從第 k 波開始（要先換到那顆星球、打開敵人）
  fort: k => { const W = WORLDKILN, F = W.fort; W.store.s.fort = {}; W.game.integrity = 100; W.advance(1 / 60); F.mem.clear(); W.foes.clear(); F.st.stage = k; F.wait = .01; },
  // 衛星復原，再立刻打碎
  moon: () => { const W = WORLDKILN; W.game.integrity = 100; W.univ.focus.st.moon = 0; W.moon.reset(); for (let i = 0; i < 60; i++) W.advance(1 / 60); const o = W.moon.L[0].o; o.hp = 1; W.foes.hurt(o, 5); },
  // 換到第 i 顆行星；far 為真時 i 是型態，到最近有這一型的恆星系
  planet: ([i, far]) => { const W = WORLDKILN, u = W.univ; if (far) { const s = W.stars.near(u.gal, 400).map(x => x.s).find(s => !W.info(s).kind && W.systemOf(s).some(p => p.type === i)); u.dropFocus(); u.enter(s); i = u.planets.findIndex(p => p.type === i); } const q = u.planets[i]; if (u.focus !== q) { u.dropFocus(); u.finish(q); u.setFocus(q); } if (W.rig.mode !== 'orbit') { W.rig.pos.copy(q.pos).addScaledVector(q.pos.clone().normalize(), -q.R * 3.4); u.dock(true); for (let k = 0; k < 240 && W.rig.mode !== 'orbit'; k++) W.advance(1 / 60); } W.rig.pos.copy(q.pos); },
  // 繞著行星擺鏡頭：方位、高度、距離（星球半徑）
  look: ([a, y, d]) => { const W = WORLDKILN, f = W.univ.focus, V = W.camera.position.constructor, s = f.pos.clone().negate().setY(0).normalize(); W.camera.position.copy(s.applyAxisAngle(new V(0, 1, 0), a).setY(y).setLength(d)); for (let i = 0; i < 90; i++) W.advance(1 / 60); W.camera.position.setLength(d); W.advance(1 / 60); },
  // 飛到某種恆星旁；找不到時回傳 false
  star: id => { const W = WORLDKILN, u = W.univ; if (id === 'sun' || id === 'belt') { u.dropFocus(); u.undock(); return true; } const x = W.stars.wonders(u.gal).find(x => W.info(x.s).kind === id); if (!x) return false; u.dropFocus(); u.enter(x.s); u.undock(); return true; },
  // 對著恆星（或小行星帶，k 是第幾個角度）擺鏡頭
  near: ([d, y, t, k]) => { const W = WORLDKILN, R = W.info(W.univ.star).R, V = W.rig.pos.constructor; if (t) W.univ.t = Math.floor(W.univ.t / 11 + 1) * 11 + t; W.rig.pos.copy(new V(.8, y, .6).normalize().multiplyScalar(R * d)); const f = W.rig.pos.clone().negate();
      if (k) { const b = W.belt, a = b.ang + .6; W.rig.pos.set(Math.cos(a) * d * b.def.R, y * b.def.h, -Math.sin(a) * d * b.def.R); f.copy(W.rig.pos).negate(); if (d > .9) f.set(Math.sin(a), .02 * k, Math.cos(a)); }
      W.camera.up.set(0, 1, 0); W.camera.position.set(0, 0, 0); W.camera.lookAt(f); W.rig.vel.set(0, 0, 0); W.rig.thr = 0; for (let i = 0; i < 2; i++) W.advance(1 / 60); },
};
