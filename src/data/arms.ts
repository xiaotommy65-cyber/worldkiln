/* 每把武器的時間、射程與打敵人的威力。打在地面的坑洞與傷害在 hits.ts。
   時間是秒；角度與半徑以星球半徑為 1；foe 裡的距離以艦身大小為 1，hurt 是扣多少血（每秒的寫 burn）。 */
export const ARMS = {
  missile: {
    count: 7,
    max: 72,
    gap: 0.085, // 每發隔多久離架
    time: [0.95, 1.25],
    spread: [0.05, 0.2],
    foe: { r: 0.17, hurt: 44, quick: 0.78 },
  },
  asteroid: { open: 0.3, time: 1.05, foe: { time: 0.8, r: 0.75, hurt: 280 } },
  antimatter: { fall: 0.8, suck: 0.35, pull: 3.2, eat: 0.035, foe: { fall: 0.55, r: 1.5, hurt: 420 } },
  blackhole: {
    max: 3, // 同時最多幾個
    wind: 0.5,
    life: 4,
    pull: 0.42,
    eat: 0.045,
    tick: 0.075,
    burn: 0.55,
    foe: { r: 1.3, hurt: 300 },
  },
  rod: { time: 0.42, bore: 0.02, through: 0.2, exit: 0.45, foe: { near: 0.13, line: 0.17, hurt: 230 } },
  cutter: { close: 0.9, time: 2.3, r: 0.02, step: 0.0165, burn: 1.2, foe: { time: 1.6, hurt: 250 } },
  freeze: { time: 1.7, r: 0.52, tick: 0.17, base: 0.05, foe: { time: 1.1, near: 0.5, hold: 4.5, burn: 26 } },
  laser: {
    r: 0.0255,
    step: 0.0165,
    drill: 4.2, // 停在一點多久打穿地核
    bore: 0.014,
    wide: 0.062,
    vein: { every: 0.07, gap: 0.13, delay: 0.85 },
    foe: { burn: 150 },
  },
  gatling: {
    big: 6, // 每幾發夾一發熾熱彈
    spread: 0.034,
    round: { r: 0.0115, base: 0.1 },
    hot: { r: 0.021, base: 0.34, depth: 0.8, rays: 7, rayLen: 0.8 },
    foe: { round: 11, hot: 26 },
  },
  quake: {
    // 前一個數字是在軌道上，後一個是貼地飛行中
    time: [0.62, 0.26],
    beat: [0.42, 0.2],
    long: [3.25, 0.85],
    gap: [0.062, 0.12],
    vents: [44, 110],
    cracks: [24, 9],
    fork: 0.062,
    step: 0.009,
    base: 0.5,
    vent: 0.085,
    foe: { time: 0.5, beat: 0.26, r: 0.7, grow: 0.2, hurt: 72, stag: 1.5 },
  },
  flare: {
    rise: 0.8,
    time: 2.8,
    out: 0.45,
    r: 0.04,
    burn: 1.5,
    ice: 1.6,
    foe: { time: 1.5, r: 0.5, hurt: 60, burn: 170, near: 1.1, side: 75, low: 160 },
  },
  drones: {
    team: 6,
    max: 12,
    life: 10,
    round: { r: 0.0105, base: 0.038 },
    foe: { round: 9, r: 0.28, hurt: 60 },
  },
  lance: {
    tap: 0.2, // 比這短就是輕點
    full: 1.05, // 第一段蓄滿要多久；之後每段一秒
    squeeze: [0.12, 0.14, 0.43], // 放開到離手：第一段只夠甩出手臂，第二段起光先縮成一點，滿三段最久（和 lance_squeeze 錄音一樣長）
    stick: 1.1, // 插進星球多久後引爆，和 lance_drill 錄音一樣長
    fly: 0.3,
    back: 0.46,
    through: 0.5,
    air: 5.5, // 對著空中擲出去，飛多遠炸開
    foe: { near: 0.2, hurt: 140, more: 150, jab: 120, jabR: 0.16 },
    lunge: { near: 0.3, hurt: 200, more: 120, r: 0.42, end: 240, endMore: 220 },
  },
  grapple: {
    cast: 0.13, // 鉤子飛到目標
    haul: 0.3, // 拖回身邊
    back: 0.22, // 沒抓到，收回來
    stage: 0.75, // 甩滿一段要多久，共三段
    spin: [6.5, 15], // 剛開始、甩滿時每秒轉幾弧度
    clip: 34, // 甩的時候撞到人扣多少，乘上重量
    guard: 0.2, // 離多近的敵彈會被擋下
    fly: [0.46, 0.26], // 砸出去飛多久：沒甩、甩滿
    wrench: [90, 110], // 扯旗艦零件：基本，加上每段
    reap: 0.12, // 旗艦核心剩下幾成血以下可以整艘拖走，每段多這麼多
    hulk: 2.05, // 旗艦墜落多久（要比 fort.ts 斷開的 1.9 秒長）
    moon: [3.8, 2.2], // 衛星被扯下來後墜落多久：甩兩段、甩滿
    stray: [0.12, 0.34], // 太空石頭：小於後面這個半徑就整顆拖走，再大就扯下一塊
    frost: 0.16, // 冰層砸下去凍住多大一片（弧度）
    // 重量：一塊地殼是 1（各種地殼在 hits.ts 的 CRUSTS）。沒寫到的照血量推
    mass: { seeker: 0.25, swarm: 0.35, jet: 0.7, mech: 1.5, boat: 1.8, aegis: 2.1 },
    foe: { r: 0.42, hurt: 130, more: 75, pass: 70, push: 2.4, chain: 60 },
  },
  rift: {
    tap: 0.18, // 比這短就是輕點
    stage: 0.45, // 蓄滿一段要多久（真實時間，不受慢動作影響），共三段
    slow: [0.35, 0.8], // 拉線時世界剩幾成速度：前 hold 秒、之後（不能一直躲在慢動作裡）
    hold: 2.6,
    wait: 0.36, // 收刀後安靜多久才裂開
    flick: 0.12, // 輕點的
    open: 0.12, // 裂谷跑到兩端多久
    span: [0.24, 0.95], // 線往兩邊各張開幾弧度：輕點、第一段滿
    step: 0.0165,
    long: [0.3, 1.5], // 裂谷往兩邊各多長
    r: [0.017, 0.031], // 裂谷多寬
    base: [0.6, 4.4],
    foe: { near: 0.17, flick: 85, hurt: 95, more: 92, rock: 16 }, // rock：太空石頭多遠以內一起裂開
  },
  fist: {
    tap: 0.18, // 比這短就是輕點：抓、捏
    stage: 0.6, // 蓄滿一段要多久，共三段
    rush: 0.2, // 衝到目標面前
    wind: 0.07, // 手上抓著人，貼臉那一拳的預備
    stop: [0.03, 0.17], // 拳頭碰到之後停多久才炸開：沒蓄、多的部分（滿三段）
    back: 0.34, // 退回原位
    nip: 20, // 手指扣進外殼那一下
    haul: 0.3, // 把抓到的帶回身前
    crush: 0.74, // 捏爆：一口一口捏扁，最後斷開
    bite: [0, 0.17, 0.32, 0.59], // 每一口在第幾秒：對著錄音 fist_squeeze 裡鉚釘彈斷的那幾下
    dent: [0.12, 0.2, 0.55], // 變形：抓著時、每一口再加多少、被重拳打飛時
    heal: 0.35, // 捏爆補多少護盾
    boost: 1, // 捏爆之後，下一拳多蓄好幾段
    fresh: 5, // 搾到的能量留幾秒
    guard: 0.24, // 離多近的敵彈由抓著的敵機擋
    soak: 24, // 替你擋一發扣它多少
    wrench: 260, // 從旗艦上扯下一塊
    moon: [0.25, 0.3], // 打衛星扣幾成血：基本、每段
    foe: {
      hurt: 130,
      more: 110,
      part: 1.3,
      thru: 0.4,
      shove: 2.4,
      reach: 1.7,
      gust: 3.4, // 對著空中揮：拳風推多遠
      push: 2.6,
      fly: [3, 6.5],
      time: 0.7,
      r: 0.4,
      boom: 110,
    },
    // 打地面往外掀的地殼：第一圈多遠、每圈隔多遠、晚多久、背面多久後掀起來
    crust: { first: 0.11, gap: 0.085, wait: 0.11, r: 0.03, base: 0.028, meet: 0.32, far: 2.4 },
  },
  arc: {
    time: 1.15, // 電漿球落到地面多久
    arm: 0.16, // 離手多久之後，再按一次才會放電
    fade: 0.38, // 閃電熄掉多久
    air: 0.2, // 半空中放電時，幾處落點散開多遠（弧度）
    // 地面：幾道主幹、最多幾條（含分岔）、多長、多久爬完、分岔機會、坑多寬多深多燙、整次的固定傷害
    land: { arms: 5, most: 10, long: 0.34, step: 0.0165, time: 0.42, fork: 0.13, r: 0.0125, depth: 0.55, heat: 0.45, dark: 2.1, base: 2.6 }, // prettier-ignore
    sea: { arms: 6, most: 14, long: 1.25, step: 0.034, time: 1.5, fork: 0.12, r: 0.02, depth: 0.12, heat: 0.12, dark: 1.2, base: 4.4 }, // prettier-ignore
    foe: {
      speed: 1.7, // 球飛多快：故意很慢，才有時間挑時機
      life: 2.6,
      touch: 0.14,
      first: 1.35, // 放電時第一下跳多遠、之後每一下跳多遠
      reach: 1.6,
      stone: 0.45, // 太空石頭看起來近一半多：它們本來就離得遠
      lure: 0.5, // 護盾艦看起來近一半
      crack: 1.8,
      max: 20,
      gap: 0.05, // 隔多久跳下一個
      wait: 0.16, // 跳完到過載
      run: 0.022, // 過載竄過每一個要多久
      hurt: 24,
      more: 5, // 每多跳一個，下一個多痛這麼多
      over: 15, // 過載：乘上串到幾個
      moon: 130,
    },
  },
  blade: {
    // 三刀：a 揮的方向、h 刀痕的半長、base 固定傷害、r 刀痕粗細
    steps: [
      { a: -0.62, h: 0.62, base: 2.1, r: 0.026 },
      { a: Math.PI + 0.62, h: 0.62, base: 2.1, r: 0.026 },
      { a: -0.05, h: 0.98, base: 2.8, r: 0.034 },
    ],
    foe: { r: 0.3, hurt: [180, 180, 300] },
  },
};
