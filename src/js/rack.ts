/* ───────────── 武裝重組：機體的零件拆開，換個位置就是另一把武器 ─────────────
   每把武器有自己的「武器座標」W：原點在主握把，-Z 朝槍口，+Y 朝上。零件、雙手、槍口都掛在上面，
   雙手用兩段式手臂計算自己去握（mecha.ts 的 reach），所以武器怎麼動，手都不會離開。
   a/ar 舉槍時 W 在肩膀中心的哪裡（瞄準方向為準）、c/cr 平時拿在胸前哪裡（胸口為準）。
   p：零件掛在哪 [座標, 位置, 角度, 大小]。座標：W 武器、C 胸、P 骨盆、L/R 手、FL/FR 前臂。零件編號 1 光環 2/3 雙叉 4/5 彈艙 6/7 背翼。
   L/R：左右手握在 W 的哪裡 [位置, 角度]，沒寫就不握。m 槍口。fp 第一人稱時改放的位置（大零件會擋住視窗）。s 架勢（加在站姿上）。k 後座力：z 往後、p 往上跳、b 全身、y 扭腰。f 開火的動作。 */
import { emit } from './bus';
import * as THREE from './three';
import { PI, V3, clamp, rnd, rvec } from './core';
import { game } from './state';
import { PIKE } from './pike-spec';
import { K, parts } from './fx';
import { moves } from './moves';
import { motion } from './motion';
import { mecha } from './mecha';
import { ship } from './ship';
import { cockpit } from './cockpit';
import { WEAPONS } from './weapons';
import { lance } from './lance';

export const RACK = (() => {
  const H = -PI / 2,
    // 收在身上時的位置：光環在背後、雙叉掛在腰側像兩把刀、彈艙在肩上、背翼半收
    ring = ['C', [0, 0.05, 0.05], [-0.1, 0, 0], 0.66],
    hip = (s: number) => ['P', [s * 0.047, 0.006, 0.004], [-2.38, s * 0.16, 0], 0.8],
    pod = (s: number) => ['C', [s * 0.066, 0.112, 0.014], [0.1, 0, -s * 0.1], 0.8],
    fin = (s: number) => ['C', [s * 0.034, 0.05, 0.048], [0.2, -s * 0.6, s * 0.6], 1.25], // 往兩側斜張，不擋住頭
    stow = { 1: ring, 2: hip(-1), 3: hip(1), 4: pod(-1), 5: pod(1), 6: fin(-1), 7: fin(1) },
    set = (p: any) => ({ ...stow, ...p }),
    // 雙叉並排在武器上，g 是兩叉的間距
    twin = (g: number, z = -0.012, s = 0.86, y = 0) => ({
      2: ['W', [-g, y, z], [0, 0, 0], s],
      3: ['W', [g, y, z], [0, 0, 0], s],
    }),
    grip = 1.12;
  interface TShape {
    laser: any;
    missile: any;
    asteroid: any;
    antimatter: any;
    blackhole: any;
    rod: any;
    cutter: any;
    freeze: any;
    gatling: any;
    quake: any;
    flare: any;
    drones: any;
    lance?: any;
    grapple?: any;
    fist?: any;
  }
  const T: TShape = {
    // 雙叉並攏成步槍，架在左肩（環繞時機體站在畫面右側，槍在左邊才看得到）
    laser: {
      p: set(twin(0.0058)),
      a: [-0.056, -0.012, -0.05],
      c: [-0.034, -0.05, -0.05],
      cr: [-0.55, -0.75, 0],
      L: [
        [-0.001, -0.008, 0.02],
        [grip, 0, -0.15],
      ],
      R: [
        [0.002, -0.012, -0.046],
        [1.3, 0, 0.5],
      ],
      m: [0, 0, -0.164],
      s: { tw: 0.6, wy: 0.18, tp: -0.08, wx: -0.06, bx: 0.3, bk: -0.36, bz: 0.05, ax: -0.28, ak: -0.16, az: 0.08 },
      k: { z: 0.8, p: 0.6, b: 0.6, y: -0.5 },
      snd: 1.0,
    },
    // 兩側彈艙翻到肩上往前推，雙腿撐開、雙拳收在腰間
    missile: {
      p: set({
        4: ['C', [-0.057, 0.127, -0.014], [0.16, 0.05, 0.12], 1.0],
        5: ['C', [0.057, 0.127, -0.014], [0.16, -0.05, -0.12], 1.0],
      }),
      m: [0, 0.03, -0.05],
      s: {
        wx: -0.16,
        tp: -0.14,
        lx: 0.1,
        lz: 0.42,
        le: 1.05,
        lt: 0.3,
        rX: -0.3,
        rz_: 0.4,
        re: 0.85,
        ax: 0.3,
        ak: -0.45,
        az: 0.26,
        bx: 0.12,
        bk: -0.42,
        bz: 0.26,
        py: -0.012,
      },
      k: { z: 0, p: 0.5, b: 1.3, y: 0.2 },
      // 蹲低頂住 → 一整排離架時上身被往後推、雙臂甩開 → 站回來
      f: {
        T: 1.15,
        hot: 0.62,
        keys: [
          [0, { tp: -0.3, rx: -0.16, ax: 0.75, ak: -1.2, bx: 0.35, bk: -1.0, le: 1.5, re: 1.5, py: -0.022 }],
          [
            0.1,
            {
              rx: 0.22,
              tp: 0.24,
              wx: 0.12,
              lx: -0.5,
              rX: -0.5,
              lz: 0.85,
              rz_: 0.85,
              le: 0.7,
              re: 0.7,
              ax: 0.85,
              ak: -0.95,
              bx: 0.3,
              bk: -0.9,
              hx: -0.12,
            },
            1,
            1,
          ],
          [
            0.6,
            {
              rx: 0.14,
              tp: 0.16,
              wx: 0.08,
              lx: -0.42,
              rX: -0.42,
              lz: 0.72,
              rz_: 0.72,
              le: 0.8,
              re: 0.8,
              ax: 0.75,
              ak: -0.9,
              bx: 0.24,
              bk: -0.85,
            },
          ],
          [0.84, { rx: -0.08, tp: -0.12, ax: 0.35, bx: 0.1 }],
          [1.12, 0],
        ],
      },
      snd: 0.86,
    },
    // 光環飛到左掌前當重力投石索，右手扶住左腕
    asteroid: {
      p: set({ 1: ['W', [0, 0.004, -0.034], [0, 0, 0], 0.8] }),
      a: [-0.034, 0.004, -0.062],
      fp: [-0.05, -0.1, -0.15],
      c: [-0.04, -0.01, -0.055],
      cr: [-0.7, 0.3, 0],
      L: [
        [0, 0, 0.018],
        [1.62, 0, 0],
      ],
      R: [
        [0.028, -0.026, 0.03],
        [1.1, 0.4, 0.5],
      ],
      m: [0, 0.004, -0.05],
      s: { tw: 0.34, wy: 0.12, rx: 0.06, ax: -0.2, ak: -0.1, bx: 0.42, bk: -0.5, az: 0.1, bz: 0.12 },
      k: { z: 1.5, p: 0.5, b: 1.5, y: -0.8 },
      f: {
        T: 0.7,
        hot: 0.22,
        keys: [
          [0, { gz: 0.012, gp: 0.1 }],
          [0.07, { gz: -0.03, gp: -0.25, tw: -0.35, rx: -0.42, wx: -0.2, bx: -0.2, ax: 0.5, ak: -0.7 }, 1, 1],
          [0.24, { gz: -0.02, gp: -0.2, tw: -0.2, rx: -0.3, wx: -0.14, bx: -0.1, ax: 0.4, ak: -0.6 }],
          [0.45, { gz: 0.014, gp: 0.12 }],
          [0.68, 0],
        ],
      },
      snd: 0.8,
    },
    // 雙叉張開成鉗，兩手各握一支，把能量夾在中間推出去
    antimatter: {
      p: set({
        2: ['W', [-0.03, 0, -0.004], [0, 0.26, 0.5], 0.78],
        3: ['W', [0.03, 0, -0.004], [0, -0.26, -0.5], 0.78],
      }),
      a: [0, -0.052, -0.052],
      c: [0, -0.012, -0.058],
      cr: [-0.35, 0, 0],
      L: [
        [-0.032, -0.006, 0.014],
        [1.35, 0, -0.6],
      ],
      R: [
        [0.032, -0.006, 0.014],
        [1.35, 0, 0.6],
      ],
      m: [0, 0, -0.12],
      s: { wx: -0.2, tp: -0.1, ax: 0.46, ak: -0.62, az: 0.2, bx: 0.3, bk: -0.7, bz: 0.22, py: -0.01 },
      k: { z: 2.2, p: 0.9, b: 2, y: 0 },
      f: {
        T: 0.8,
        hot: 0.26,
        keys: [
          [0, { gz: 0.02 }],
          [0.06, { gz: -0.036, rx: -0.3, wx: -0.3, tp: -0.2 }, 1, 1],
          // 後座：上身往後仰，兩條腿被甩到前面
          [
            0.2,
            { gz: 0.03, gp: 0.3, rx: 0.42, wx: 0.16, tp: 0.12, ax: 1.05, ak: -1.0, bx: 0.7, bk: -1.3, az: 0.26 },
            1,
            1,
          ],
          [0.45, { gz: -0.008, rx: -0.1, ax: 0.3, ak: -0.7, bx: 0.2 }],
          [0.78, 0],
        ],
      },
      snd: 0.72,
    },
    // 雙手把光環高舉過頭，黑洞在環裡成形，再整個人往前砸出去
    blackhole: {
      p: set({ 1: ['W', [0, 0, -0.012], [0, 0, 0], 0.92] }),
      a: [0, 0.098, -0.026],
      fp: [0, -0.115, -0.15],
      ar: [0.5, 0, 0],
      c: [0, -0.0, -0.064],
      cr: [-0.5, 0, 0],
      L: [
        [-0.07, -0.004, 0.0],
        [1.5, 0.2, -1.2],
      ],
      R: [
        [0.07, -0.004, 0.0],
        [1.5, -0.2, 1.2],
      ],
      m: [0, 0, -0.03],
      s: { rx: 0.14, wx: -0.24, tp: -0.16, ax: 0.7, ak: -0.75, az: 0.16, bx: -0.18, bk: -0.4, bz: 0.18, py: -0.008 },
      k: { z: 1.8, p: 0.2, b: 1.8, y: 0 },
      f: {
        T: 0.9,
        hot: 0.3,
        keys: [
          [0, { gz: 0.03, gc: 0.5, tp: 0.2, rx: 0.12 }],
          [0.1, { gz: -0.055, gy: -0.03, gp: -0.7, gc: -0.4, rx: -0.42, tp: -0.3, wx: -0.16, bk: -0.4 }, 1, 1],
          [0.34, { gz: -0.05, gy: -0.03, gp: -0.6, gc: -0.2, rx: -0.36, tp: -0.26, wx: -0.14, bk: -0.36 }],
          [0.62, { gz: 0.01, gc: 0.05 }],
          [0.88, 0],
        ],
      },
      snd: 0.66,
    },
    // 雙叉前後接成一根長砲扛在右肩，左手往前壓住砲身
    rod: {
      p: set({
        3: ['W', [0, 0, -0.03], [0, 0, 0], 0.98],
        2: ['W', [0, 0.001, 0.13], [0, 0, PI], 0.9],
      }),
      a: [0.052, 0.03, -0.012],
      c: [0.05, 0.034, -0.012],
      cr: [0.95, 0.05, 0],
      R: [
        [0.002, -0.014, -0.03],
        [1.5, 0, 0.2],
      ],
      L: [
        [-0.012, -0.01, -0.056],
        [1.25, 0, -0.9],
      ],
      m: [0, 0, -0.208],
      s: {
        tw: -0.62,
        wy: -0.2,
        rz: -0.06,
        tr: -0.12,
        wx: -0.08,
        ax: 0.62,
        ak: -0.6,
        az: 0.12,
        bx: -0.42,
        bk: -0.12,
        bz: 0.14,
        py: -0.01,
      },
      k: { z: 3, p: 1.5, b: 2.8, y: 1.4 },
      f: {
        T: 0.85,
        hot: 0.16,
        keys: [
          [0, 0],
          [0.05, { gz: 0.05, gp: 0.42, rx: 0.4, tp: 0.26, wx: 0.2, ax: 0.95, bx: 0.1, bk: -0.5 }, 1, 1],
          [0.24, { gz: 0.03, gp: 0.22, rx: 0.24, tp: 0.12, wx: 0.1, ax: 0.8, bx: 0, bk: -0.4 }],
          [0.55, { gz: -0.006, gp: -0.04 }],
          [0.84, 0],
        ],
      },
      snd: 0.76,
    },
    // 光環拿在右手，像擲飛盤那樣收在身後；甩出去後過一會兒自己飛回來
    cutter: {
      p: set({ 1: ['W', [0.0, 0, -0.05], [PI / 2, 0, 0], 0.9] }),
      a: [0.074, -0.028, 0.004],
      fp: [0.085, -0.07, -0.07],
      ar: [0, -0.9, 0.3],
      c: [0.07, -0.02, -0.02],
      cr: [-0.5, -0.7, 0.2],
      R: [
        [0, 0, 0.016],
        [1.5, 0, 0],
      ],
      m: [0, 0, -0.05],
      s: {
        tw: -0.8,
        wy: -0.3,
        rx: -0.12,
        lx: 0.95,
        lz: 0.5,
        le: 0.3,
        ax: 0.6,
        ak: -0.7,
        az: 0.2,
        bx: -0.35,
        bk: -0.4,
        bz: 0.26,
      },
      k: { z: 0.4, p: 0, b: 1.2, y: -1 },
      away: 2.5,
      f: {
        T: 0.75,
        hot: 0.24,
        keys: [
          [0, 0],
          [
            0.09,
            {
              gx: -0.05,
              gz: -0.08,
              gy: 0.02,
              gb: 1.5,
              tw: 0.75,
              wy: 0.4,
              ry: 0.2,
              rx: -0.4,
              lx: -0.6,
              lz: 0.9,
              bx: 0.3,
              ax: 0.1,
            },
            1,
            1,
          ],
          [
            0.26,
            {
              gx: -0.07,
              gz: -0.06,
              gy: 0.02,
              gb: 1.8,
              tw: 0.8,
              wy: 0.4,
              ry: 0.2,
              rx: -0.36,
              lx: -0.6,
              lz: 0.9,
              bx: 0.3,
              ax: 0.1,
            },
          ],
          [0.5, { tw: -0.95, gb: -0.1 }],
          [0.74, 0],
        ],
      },
      snd: 1.18,
    },
    // 雙叉分到兩隻前臂上，雙掌往前合攏
    freeze: {
      p: set({
        2: ['W', [-0.027, -0.012, 0.012], [0, 0, 0.7], 0.72],
        3: ['W', [0.027, -0.012, 0.012], [0, 0, -0.7], 0.72],
      }),
      a: [-0.034, 0.002, -0.074],
      c: [0, -0.03, -0.05],
      cr: [-0.9, 0, 0],
      L: [
        [-0.017, 0, 0.01],
        [1.62, 0, -0.35],
      ],
      R: [
        [0.017, 0, 0.01],
        [1.62, 0, 0.35],
      ],
      m: [0, 0, -0.075],
      s: {
        tw: 0.34,
        wy: 0.12,
        wx: -0.1,
        tp: -0.12,
        ax: 0.42,
        ak: -0.9,
        az: 0.06,
        bx: -0.1,
        bk: -0.7,
        bz: 0.08,
        af: 0.4,
        bf: 0.4,
      },
      k: { z: 1.2, p: 0.4, b: 1.1, y: 0 },
      // 雙掌一推，頂著寒流撐住一秒多，再收手
      f: {
        T: 1.75,
        hot: 1.2,
        keys: [
          [0, { gz: 0.03, tp: 0.12 }],
          [
            0.09,
            { gz: -0.03, rx: -0.34, wx: -0.2, tp: -0.22, ax: 0.95, ak: -1.0, bx: -0.55, bk: -0.3, az: 0.12, bz: 0.14 },
            1,
            1,
          ],
          [
            1.15,
            {
              gz: -0.022,
              rx: -0.24,
              wx: -0.16,
              tp: -0.18,
              ax: 0.85,
              ak: -1.0,
              bx: -0.45,
              bk: -0.35,
              az: 0.12,
              bz: 0.14,
            },
          ],
          [1.36, { gz: 0.012, rx: 0.1, tp: 0.12 }],
          [1.72, 0],
        ],
      },
      snd: 1.3,
    },
    // 光環縮小套住雙叉當轉管，端在腰側掃射
    gatling: {
      p: set({ ...twin(0.0085, -0.004, 0.9), 1: ['W', [0, 0, -0.058], [0, 0, 0], 0.4] }),
      a: [-0.066, -0.078, -0.03],
      c: [-0.046, -0.06, -0.034],
      cr: [-0.35, -0.5, 0],
      L: [
        [-0.004, 0.008, 0.028],
        [0.9, 0, -0.2],
      ],
      R: [
        [0.014, 0.012, -0.024],
        [1.2, -0.5, 0.9],
      ],
      m: [0, 0, -0.168],
      s: {
        tw: 0.62,
        wy: 0.2,
        wx: -0.14,
        tp: -0.06,
        bx: 0.5,
        bk: -0.6,
        bz: 0.18,
        ax: -0.26,
        ak: -0.3,
        az: 0.2,
        py: -0.008,
      },
      k: { z: 0.9, p: 0.35, b: 0.5, y: -0.3 },
      spin: 26,
      snd: 1.12,
    },
    // 雙叉與光環收到右前臂組成打樁機，舉高再往下連捶三下
    quake: {
      p: set({
        2: ['FR', [-0.007, -0.03, 0], [H, 0, 0], 0.9],
        3: ['FR', [0.007, -0.03, 0], [H, 0, 0], 0.9],
        1: ['FR', [0, -0.022, 0], [H, 0, 0], 0.42],
      }),
      a: [0.05, 0.04, 0.0],
      c: [0.066, -0.03, -0.03],
      cr: [-1.0, 0, 0],
      R: [
        [0, 0, 0],
        [1.55, 0, 0],
      ],
      m: [0, 0, -0.13],
      s: {
        tw: -0.6,
        wy: -0.25,
        rx: 0.08,
        tr: -0.16,
        lx: 0.9,
        lz: 0.6,
        le: 0.5,
        ax: 0.75,
        ak: -0.9,
        az: 0.24,
        bx: -0.3,
        bk: -0.4,
        bz: 0.26,
      },
      k: { z: 1, p: 0, b: 1.6, y: -0.6 },
      f: {
        T: 1.5,
        hot: 1.0,
        k: 3.6,
        keys: [0, 0.42, 0.84]
          .flatMap(t => [
            [t, { gz: 0.02, tw: -0.7, tp: 0.1 }],
            [t + 0.08, { gz: -0.108, gy: -0.05, tw: 0.4, wy: 0.2, rx: -0.4, tp: -0.3, py: -0.014 }, 1, 1],
            [t + 0.2, { gz: -0.098, gy: -0.05, tw: 0.34, wy: 0.16, rx: -0.36, tp: -0.26, py: -0.012 }],
          ])
          .concat([[1.45, 0]]),
      },
      snd: 0.7,
    },
    // 背翼全開，左手握著單叉高舉，像甩鞭一樣抽下來
    flare: {
      p: set({
        2: ['W', [0, 0, -0.008], [0, 0, 0], 0.95],
        6: ['C', [-0.034, 0.07, 0.046], [-0.1, 0.35, -1.25], 2.0],
        7: ['C', [0.034, 0.07, 0.046], [-0.1, -0.35, 1.25], 2.0],
      }),
      a: [-0.07, 0.066, -0.018],
      ar: [0.75, 0.25, 0],
      c: [-0.066, -0.03, -0.03],
      cr: [-0.7, 0.4, 0],
      L: [
        [0, 0, 0.012],
        [1.4, 0, 0],
      ],
      m: [0, 0, -0.18],
      s: {
        tw: 0.5,
        wy: 0.2,
        tp: 0.12,
        tr: 0.14,
        rX: -0.4,
        rz_: 0.85,
        re: 0.35,
        ax: -0.1,
        ak: -0.3,
        az: 0.08,
        bx: 0.55,
        bk: -1.0,
        bz: 0.1,
        py: 0.006,
      },
      k: { z: 0.6, p: 0, b: 1.1, y: -1 },
      f: {
        T: 0.95,
        hot: 0.34,
        keys: [
          [0, 0],
          [
            0.1,
            {
              gp: -1.5,
              gz: -0.045,
              gy: -0.055,
              tw: -0.4,
              wy: -0.25,
              rx: -0.45,
              tp: -0.3,
              bx: -0.35,
              bk: -0.3,
              ax: 0.9,
              ak: -1.3,
              rX: -0.9,
            },
            1,
            1,
          ],
          [
            0.36,
            {
              gp: -1.25,
              gz: -0.04,
              gy: -0.045,
              tw: -0.35,
              wy: -0.2,
              rx: -0.38,
              tp: -0.24,
              bx: -0.25,
              bk: -0.35,
              ax: 0.8,
              ak: -1.2,
              rX: -0.8,
            },
          ],
          [0.64, { gp: 0.12 }],
          [0.94, 0],
        ],
      },
      snd: 1.24,
    },
    // 彈艙往兩側翻開、背翼展開，雙臂一揮把獵機放出去
    drones: {
      p: set({
        4: ['C', [-0.092, 0.1, 0.022], [0.7, 0.5, 0.5], 0.9],
        5: ['C', [0.092, 0.1, 0.022], [0.7, -0.5, -0.5], 0.9],
        6: ['C', [-0.034, 0.066, 0.048], [0.25, 0.5, -0.72], 1.75],
        7: ['C', [0.034, 0.066, 0.048], [0.25, -0.5, 0.72], 1.75],
      }),
      m: [0, 0.04, -0.04],
      s: {
        rx: 0.08,
        tp: 0.14,
        hx: -0.06,
        lx: 0.55,
        lz: -0.05,
        le: 0.95,
        lw: 0.3,
        rX: 0.45,
        rz_: -0.05,
        re: 0.9,
        ax: 0.05,
        ak: -0.35,
        az: -0.06,
        bx: 0.35,
        bk: -0.9,
        bz: -0.04,
        py: 0.004,
      },
      k: { z: 0, p: 0, b: 1, y: 0 },
      f: {
        T: 0.9,
        hot: 0.4,
        keys: [
          [0, 0],
          [0.1, { lx: 1.2, rX: 1.1, lz: -0.35, rz_: -0.35, le: 1.3, re: 1.3, tp: -0.26, rx: -0.2 }, 1, 1],
          [0.24, { lx: 0.9, rX: 0.8, lz: 1.6, rz_: 1.6, le: 0.05, re: 0.05, tp: 0.26, rx: 0.12, hx: -0.15 }, 1, 1],
          [0.5, { lx: 0.8, rX: 0.7, lz: 1.35, rz_: 1.35, le: 0.1, re: 0.1, tp: 0.2, rx: 0.1, hx: -0.12 }],
          [0.88, 0],
        ],
      },
      snd: 1.06,
    },
  };
  // 長槍是獨立的一支（pike.ts），機體零件全部收在身上；夾在右腋下，左手往前托
  T.lance = {
    p: set({}),
    a: [0.046, -0.042, -0.014],
    fp: [0.125, -0.135, -0.17],
    c: [0.07, -0.02, -0.02],
    cr: [0.55, -0.75, 0],
    R: [
      [0, -0.002, 0.004],
      [1.5, 0, 0],
    ],
    L: [
      [-0.003, -0.01, -0.052],
      [1.25, 0, -0.8],
    ],
    m: [0, 0, -(PIKE.tip - PIKE.x0) * PIKE.s],
    s: {
      tw: -0.6,
      wy: -0.2,
      rx: 0.02,
      tp: -0.04,
      ax: 0.5,
      ak: -0.62,
      az: 0.2,
      bx: -0.36,
      bk: -0.26,
      bz: 0.22,
      py: -0.008,
    },
    k: { z: 0, p: 0, b: 0.2, y: 0 }, // 用擲的，不往後頂
    hot: [0, 0],
    out: [] as any[], // 擲出去時機體上沒有零件離手，不見的是那支槍
    snd: 0.9,
  };
  // 光環縮小成絞盤的出線口，雙叉一上一下夾著它當導軌；右手單手拿，左手放開保持平衡
  T.grapple = {
    p: set({
      1: ['W', [0, 0.002, -0.052], [0, 0, 0], 0.44],
      2: ['W', [0, 0.021, -0.016], [0, 0.12, PI / 2], 0.7],
      3: ['W', [0, -0.017, -0.016], [0, -0.12, PI / 2], 0.7],
    }),
    a: [0.066, 0.034, -0.026],
    fp: [0.11, -0.1, -0.12],
    c: [0.07, -0.024, -0.026],
    cr: [-0.6, -0.4, 0],
    R: [
      [0, 0, 0.016],
      [1.5, 0, 0],
    ],
    m: [0, 0.002, -0.066],
    s: {
      tw: -0.36,
      wy: -0.12,
      rx: 0.04,
      tp: 0.04,
      lx: 0.5,
      lz: 0.7,
      le: 0.35,
      ax: 0.34,
      ak: -0.6,
      az: 0.18,
      bx: -0.2,
      bk: -0.42,
      bz: 0.22,
      py: -0.008,
    },
    k: { z: 0.9, p: 0.5, b: 1.2, y: -0.7 },
    snd: 0.94,
  };
  // 雙手都空出來：雙叉扣在前臂外側、尖端朝手肘，像推進拳頭的噴口，不擋到手，光環在背後張大
  T.fist = {
    p: set({
      1: ['C', [0, 0.062, 0.052], [-0.06, 0, 0], 0.95],
      2: ['FL', [-0.0125, -0.012, 0.003], [-H, 0, 0], 0.5],
      3: ['FR', [0.0125, -0.012, 0.003], [-H, 0, 0], 0.62],
    }),
    m: [0.05, 0.05, -0.1],
    s: { tw: -0.35, wy: -0.1, lx: 0.75, lz: 0.2, le: 1.35, rX: 0.1, rz_: 0.42, re: 1.7, ax: 0.42, ak: -0.6, az: 0.16, bx: -0.26, bk: -0.34, bz: 0.2, py: -0.008 }, // prettier-ignore
    k: { z: 0, p: 0, b: 1.4, y: 0.6 },
    snd: 0.78,
  };
  for (const k in T) {
    const o = (T as any)[k];
    // 雙叉有沒有拿在手上：收在腰側的不發亮
    o.hot ||= [2, 3].map(i => (o.p[i][0] === 'P' ? 0 : 1));
    o.a ||= [0.03, -0.05, -0.05];
    o.ar ||= [0, 0, 0];
    o.c ||= [0.018, -0.006, -0.052];
    o.cr ||= [-0.62, 0.75, 0.1];
    o.w = !!(o.L || o.R);
  }
  return T;
})();

export const rack = {
  F: null as any, // 武器座標這一幀在哪（艦體座標）
  id: '',
  R: RACK.laser,
  t: 9,
  SWAP: 0.3, // 全部零件卡定
  OPEN: 0.18, // 這麼久之後就能開火
  // 每個零件晚多久出發：[延遲, 飛行時間]。同一時間只有一兩塊在卡定，聽起來才會是「喀、喀、鏘」
  D: { 1: [0.05, 0.24], 2: [0, 0.15], 3: [0.04, 0.17], 4: [0.02, 0.17], 5: [0.06, 0.18], 6: [0, 0.2], 7: [0.03, 0.2] },
  C: {
    1: [0, 0, 0.045],
    2: [-0.0225, 0, -0.03],
    3: [0.0225, 0, -0.03],
    4: [-0.093, -0.002, 0.055],
    5: [0.093, -0.002, 0.055],
    6: [-0.024, -0.014, 0.105],
    7: [0.024, -0.014, 0.105],
  },
  from: {} as Record<string, any>, // 出發時的位置（胸口座標）
  live: {} as Record<string, any>, // 這次換裝會動到的零件
  now: {} as Record<string, any>, // 這一幀的位置（艦體座標）
  gone: 0, // 光環丟出去多久了
  hide: 0, // 長槍擲出去了：1＝手上沒有
  n: 0,
  _m: new THREE.Matrix4(),
  _i: new THREE.Matrix4(),
  _p: new V3(),
  _q: new THREE.Quaternion(),
  _s: new V3(),
  _p2: new V3(),
  _q2: new THREE.Quaternion(),
  _s2: new V3(),
  _e: new THREE.Euler(),
  _o: new V3(),
  // 能不能開火：機甲換裝到一半時先等零件就位
  ready() {
    return ship.m < 1 || !this.id || (this.t >= this.OPEN && this.id === WEAPONS[game.weapon]?.id);
  },
  // 選了另一把：記住零件現在在哪，從那裡直接飛往新位置（還沒裝完就再換也一樣）
  swap(id: string, quiet: boolean) {
    const old = this.R,
      R = (RACK as any)[id] || RACK.laser;
    this.id = id;
    this.R = R;
    if (quiet) {
      this.t = 9;
      this.gone = 0;
      return;
    }
    const inv = this._i.copy(mecha.J.chest.matrixWorld).invert();
    this.live = {};
    for (let i = 1; i < 8; i++) {
      const a = old.p[i],
        b = R.p[i];
      if (this.t < this.SWAP || JSON.stringify(a) !== JSON.stringify(b) || (a[0] === 'W' && old !== R))
        this.live[i] = 1;
      (this.from[i] ||= new THREE.Matrix4()).copy(inv).multiply(this.now[i] || mecha.J.chest.matrixWorld);
    }
    this.gone = 0;
    this.t = 0;
    this.n++;
    moves.play('draw', this.n % 2 ? 1 : -1);
    motion.fork.v += 6;
    emit('weapon.swap', { id, rate: R.snd });
  },
  step(rd: number) {
    const id = WEAPONS[game.weapon]?.id || 'laser';
    if (id !== this.id) this.swap(id, !this.id || ship.m < 1 || rd <= 0);
    const t0 = this.t;
    this.t += rd;
    if (this.t < 1 && t0 < this.SWAP)
      for (const i in this.live) {
        const e = (this.D as any)[i][0] + (this.D as any)[i][1] * 0.82;
        if (t0 < e && this.t >= e) this.clack(+i);
      }
    this.hide = lance.out && this.R.out ? 1 : Math.max(0, this.hide - rd / 0.07);
    if (this.gone > 0) {
      this.gone += rd;
      if (this.gone > this.R.away || !this.R.away) this.gone = 0;
    }
  },
  // 一塊零件卡進定位：小火花、身體跟著震一下
  clack(i: number) {
    const k = i === 1 ? 1 : 0.45,
      q = mecha.q;
    q.gz.v += 0.16 * k;
    q.gp.v += (i % 2 ? 1 : -1) * 1.6 * k;
    q.tp.v += 1.4 * k;
    q.wx.v -= 0.8 * k;
    q.py.v -= 0.05 * k;
    if (!this.now[i] || cockpit.k > 0.5) return;
    const p = this._p.setFromMatrixPosition(this.now[i]).applyMatrix4(ship.g.matrixWorld),
      z = ship.g.scale.x;
    for (let n = 0; n < (i === 1 ? 7 : 3); n++) {
      const j = rvec(0.34 * z);
      parts.emit(
        K.SPARK ?? K.MOTE,
        p.x,
        p.y,
        p.z,
        j.x,
        j.y,
        j.z,
        rnd(0.12, 0.26),
        rnd(0.003, 0.006) * z,
        2.4,
        1.5,
        0.7,
      );
    }
  },
  // 開火的那一刻：後座力之外，投擲類武器還有自己的動作
  shot() {
    if (ship.m < 1) return;
    const R = this.R;
    if (R.f && !['boost', 'cut'].includes(moves.cur?.id)) moves.play('fire', R.f);
    if (R.away) this.gone = 1e-4;
  },
  // 背翼與光環最晚轉到：繞著自己掛在胸口的那一點偏回去
  sway(p: number[]) {
    const L = motion.late,
      [x, y, z] = p,
      v = this._o.set(x, y, z);
    this._m.makeRotationFromEuler(
      this._e.set((L.chest[1] - L.wing[1]) * mecha.loose, (L.chest[0] - L.wing[0]) * 1.6 * mecha.loose, 0),
    );
    v.applyMatrix4(this._m);
    return this._m.setPosition(x - v.x, y - v.y, z - v.z);
  },
  /* 算出零件 i 這一幀在哪。F 是各個座標的矩陣，結果寫進 now[i] */
  put(i: number, F: any, tgt: any) {
    const [at, p, r, s] = this.R.p[i],
      c = (this.C as any)[i],
      M = (this.now[i] ||= new THREE.Matrix4()),
      m = this._m;
    M.compose(
      this._p.set(...(p as [number, number, number])),
      this._q.setFromEuler(this._e.set(...(r as [number, number, number]))),
      this._s.setScalar(s),
    );
    if (at === 'C' && (i === 1 || i > 5)) M.multiplyMatrices(this.sway(p as number[]), M);
    M.premultiply(F[at]);
    if (i === 1 && this.gone) this.fly(M, tgt);
    if (this.hide && this.R.out?.includes(i)) M.scale(this._s.setScalar(Math.max(1e-3, 1 - this.hide)));
    const [d, T] = (this.D as any)[i],
      u = this.live[i] ? clamp((this.t - d) / T, 0, 1) : 1;
    if (u < 1) {
      // 飛行：先往外繞開身體，最後一小段衝過頭再卡回來
      const x = u - 1,
        e = u <= 0 ? 0 : 1 + 2.4 * x * x * x + 1.4 * x * x,
        A = m.copy(this.from[i]).premultiply(F.C);
      // from 已經扣掉樞紐偏移，這裡補回來才能和新位置用同一個點內插
      A.multiply(this._i.makeTranslation(...(c as [number, number, number])));
      A.decompose(this._p2, this._q2, this._s2);
      M.decompose(this._p, this._q, this._s);
      const o = this._o.copy(this._p2).add(this._p).multiplyScalar(0.5);
      o.sub(this._p.clone().setFromMatrixPosition(F.C));
      M.decompose(this._p, this._q, this._s);
      const l = o.length() || 1;
      this._p2.lerp(this._p, e).addScaledVector(o, (Math.sin(PI * u) * 0.045) / l);
      this._q2.slerp(this._q, Math.min(1, e));
      this._s2.lerp(this._s, Math.min(1, e));
      M.compose(this._p2, this._q2, this._s2);
    }
    M.multiply(m.makeTranslation(-c[0], -c[1], -c[2]));
    return M;
  },
  // 切割環離手：沿著瞄準方向飛遠縮小，時間到再從前方飛回手上
  fly(M: any, tgt: any) {
    const T = this.R.away,
      g = this.gone,
      out = 0.3,
      k = g < out ? g / out : g > T - out ? (T - g) / out : 1;
    M.decompose(this._p, this._q, this._s);
    this._p.addScaledVector(tgt, k * k * 1.6);
    this._s.multiplyScalar(k >= 1 ? 1e-3 : 1 - k * 0.75); // 不能縮到 0：矩陣拆不回角度
    M.compose(this._p, this._q, this._s);
  },
};
