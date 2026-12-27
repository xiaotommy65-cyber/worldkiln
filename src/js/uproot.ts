/* ───────────── 鐵拳：把一棟樓連根拔起 ─────────────
   站在地面時按「抓樓」（鍵 E）：走到牆邊、扣住、扯起來舉過頭；再按一次朝鏡頭的方向丟出去，砸到什麼就一起倒。
   規則與每一塊怎麼飛在 sim/uproot.ts；這裡管畫面、聲音、塵土與手臂的動作。ground.ts 每幀呼叫。 */
import * as THREE from './three';
import { LIFT, PIECES, TIME, Uproot as Sim, spin } from '../sim/uproot';
import type { Body, Lot, Vec } from '../sim/uproot';
import { hash2 } from '../sim/ground';
import { BIG } from '../sim/stride';
import { HOUSE } from '../data/ground';
import { CALM, V3, clamp } from './core';
import { sfx } from './sound';
import { ship } from './ship';
import { mecha } from './mecha';
import { METAL } from './metal';
import { E, earth } from './earth';
import LIB from '../shaders/lib-ground.glsl';
import VERT from '../shaders/ground-held.vert';
import FRAG from '../shaders/ground-prop.frag';

/** 找得到多遠的樓（從牆面算起，公尺） */
const REACH = 46 * BIG;
const _v = new V3(),
  _w = new V3();
const say = (n: string, gain: number, rate = 1) => sfx.play(n, { gain, rate });
/** 手臂：往前扣住、舉過頭 */
const GRAB = { lx: 1.4, rX: 1.4, le: 0.42, re: 0.42, lz: 0.34, rz_: 0.34, wx: -0.2, hx: 0.1, lw: 0.2, rw: 0.2 },
  LIFTED = { lx: 2.62, rX: 2.62, le: 0.62, re: 0.62, lz: 0.5, rz_: 0.5, wx: 0.05, hx: 0.14, lw: 0.9, rw: 0.9 };

export const uproot = {
  s: null as unknown as Sim,
  mesh: null as any,
  cast: null as any,
  /** 地基斷開後的燈：啪一下熄掉 */
  dark: 0,
  /** 這次降落一共丟出去砸了幾棟 */
  hits: 0,
  /** 要 ground.ts 做的事：搖鏡頭、記一棟 */
  shake: 0,
  tally: 0,
  seen: null as Lot | null,
  scan: 0,

  init() {
    if (this.mesh) return;
    const g = new THREE.InstancedBufferGeometry(),
      b = new THREE.BoxGeometry(1, 1, 1);
    g.index = b.index;
    g.attributes.position = b.attributes.position;
    g.attributes.normal = b.attributes.normal;
    for (const [k, n] of Object.entries({ aA: 3, aB: 3, aP: 3, aS: 4, aQ: 4, aF: 2 })) {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(PIECES * n), n);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(k, a);
    }
    g.instanceCount = 0;
    const u = {
        ...E,
        uId: { value: new THREE.Vector4() },
        uHome: { value: new V3() },
        uPw: { value: 1 },
      },
      mk = (depth: boolean) => {
        const m: any = new THREE.Mesh(
          g,
          new THREE.ShaderMaterial({
            uniforms: u,
            defines: { TOWN: 1, HELD: 1, ...(depth && { DEPTH: 1 }) },
            vertexShader: LIB + VERT,
            fragmentShader: depth ? 'void main(){gl_FragColor=vec4(1.);}' : LIB + FRAG,
            side: depth ? THREE.DoubleSide : THREE.FrontSide,
          }),
        );
        m.frustumCulled = false;
        m.visible = false;
        return m;
      };
    this.mesh = mk(false);
    this.cast = mk(true);
    this.mesh.renderOrder = 1;
    earth.scene.add(this.mesh);
    earth.cast.add(this.cast);
    sfx.ready.then(() => sfx.make(METAL)); // 沒有錄音時的金屬聲
  },
  /** 每次降落從頭來 */
  start() {
    this.init();
    this.s = new Sim(HOUSE, earth.foot, {
      take: h => this.take(h),
      snap: () => this.snap(),
      toss: () => {
        say('dash', 0.9, 0.6);
        say('fist_blowout', 0.5, 0.7);
        this.shake = Math.max(this.shake, 0.7);
      },
      strike: (x, y, z, r, dir) => this.strike(x, y, z, r, dir),
      burst: (p, v) => this.burst(p, v),
      thud: (p, v) => {
        if (Math.random() < 0.35) say('quake', clamp(v / 90, 0.08, 0.35), 1.4 + Math.random() * 0.4);
        earth.puff(p.p[0], p.p[1], p.p[2], { v: [0, 3, 0], s: 4, g: 9, T: 1.6, a: 0.45 });
      },
    });
    this.hits = this.shake = this.tally = 0;
    this.seen = null;
    this.mesh.visible = this.cast.visible = false;
  },
  /** 鏡頭前方抓得到的那一棟：最近、最正對的 */
  seek(m: Body, yaw: number): Lot | null {
    const q = HOUSE.lot[0],
      n = Math.ceil((REACH + 20) / q),
      ci = Math.floor(m.x / q),
      cj = Math.floor(m.z / q);
    let best: Lot | null = null,
      low = 1e9;
    for (let j = cj - n; j <= cj + n; j++)
      for (let i = ci - n; i <= ci + n; i++) {
        const h = earth.stand(earth.house, i, j);
        if (!h || h.h > LIFT || Math.abs(h.y - m.y) > 14) continue;
        const gap = Math.max(Math.abs(m.x - h.x) - h.w / 2, Math.abs(m.z - h.z) - h.d / 2),
          a = Math.abs(((Math.atan2(m.x - h.x, m.z - h.z) - yaw + Math.PI * 5) % (Math.PI * 2)) - Math.PI);
        if (gap > REACH || a > 1) continue;
        const s = gap + a * 34;
        if (s < low) {
          low = s;
          best = h;
        }
      }
    return best;
  },
  /** 按下：抓，或把手上的丟出去。回傳要不要跟玩家說什麼 */
  press(m: Body & { air: boolean }, yaw: number, pit: number): string {
    const s = this.s;
    if (s.st === 'hold') return (s.throw(yaw, pit), '');
    if (s.busy || s.st === 'fly') return '';
    if (m.air) return '先落地才能抓';
    const h = this.seek(m, yaw);
    if (!h) return '前面沒有抓得動的樓，再靠近一點';
    s.reach(h);
    say('boost', 0.4, 0.7);
    return '';
  },
  take(h: Lot) {
    const g = this.mesh.geometry.attributes,
      L = this.s.list,
      u = this.mesh.material.uniforms;
    L.forEach((p, i) => {
      g.aA.setXYZ(i, ...p.lo);
      g.aB.setXYZ(i, ...p.hi);
      g.aS.setXYZW(i, p.s[0], p.s[1], p.o[0], p.o[1]);
      g.aF.setXY(i, p.kind, p.cut);
    });
    g.aA.needsUpdate = g.aB.needsUpdate = g.aS.needsUpdate = g.aF.needsUpdate = true;
    this.mesh.geometry.instanceCount = L.length;
    const r = hash2(h.i, h.j, HOUSE.lot[2] + 21);
    u.uId.value.set(r[0], r[1], earth.foot.town(h.x, h.z), h.h);
    u.uHome.value.set(h.x, h.y, h.z);
    u.uPw.value = 1;
    this.dark = 0;
    this.mesh.visible = this.cast.visible = true;
    // 原地那一棟換成早就倒好的：留下一圈地基的碎塊
    earth.raze(earth.house, h.i, h.j, 0, 60);
    say('fist_grab', 0.9, 0.8);
    say('metal_groan', 0.8, 0.7);
    say('quake', 0.5, 1.1);
    this.shake = Math.max(this.shake, 0.5);
    this.foot(h, 7, 12);
  },
  /** 樓腳一圈塵土 */
  foot(h: Lot, n: number, v: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28,
        c = Math.cos(a),
        s = Math.sin(a),
        k = 1 / Math.max(Math.abs(c), Math.abs(s));
      earth.puff(h.x + c * k * h.w * 0.52, h.y + 1, h.z + s * k * h.d * 0.52, {
        v: [c * v, 2 + Math.random() * 5, s * v],
        s: 5,
        g: 10,
        T: 1.3 + Math.random() * 0.7,
        a: 0.4,
      });
    }
  },
  snap() {
    const h = this.s.lot!;
    say('collapse', 0.9, 0.75);
    say('fist_tear', 0.9, 0.7);
    say('moon_impact', 0.5, 1.3);
    this.shake = Math.max(this.shake, 1.2);
    this.dark = 1e-3;
    this.foot(h, 20, 26);
  },
  strike(x: number, y: number, z: number, r: number, dir: number): 'house' | 'tower' | null {
    for (const [k, L] of [
      ['tower', earth.tower],
      ['house', earth.house],
    ] as const) {
      const h = earth.touch(L, x, y, z, r);
      if (!h) continue;
      earth.raze(L, h.i, h.j, dir);
      this.tally++;
      this.hits++;
      say('collapse', k === 'tower' ? 1 : 0.6, k === 'tower' ? 0.7 : 1);
      say('fist_hit', 0.7, 0.7);
      this.shake = Math.max(this.shake, k === 'tower' ? 1.2 : 0.7);
      for (let i = 0; i < 10; i++)
        earth.puff(x + (Math.random() - 0.5) * h.w, y + Math.random() * 14, z + (Math.random() - 0.5) * h.d, {
          v: [Math.sin(dir) * 24 * Math.random(), 4, Math.cos(dir) * 24 * Math.random()],
          s: 7,
          g: 13,
          T: 2.4,
          a: 0.6,
        });
      return k;
    }
    return null;
  },
  burst(p: Vec, v: number) {
    say('moon_impact', 1, 0.85);
    say('fist_crush', 0.9, 0.65);
    say('collapse', 1, 0.8);
    this.shake = Math.max(this.shake, clamp(v / 90, 0.4, 1.4));
    const y = earth.foot.at(p[0], p[2]);
    earth.ring(p[0], y, p[2], 44, 46, 12);
    for (let i = 0; i < 16; i++)
      earth.puff(p[0] + (Math.random() - 0.5) * 22, p[1] + Math.random() * 16, p[2] + (Math.random() - 0.5) * 22, {
        v: [(Math.random() - 0.5) * 20, 6 + Math.random() * 14, (Math.random() - 0.5) * 20],
        s: 9,
        g: 14,
        T: 2.6,
        a: 0.6,
      });
    // 落點四周的樓也站不住
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.283,
        h = earth.touch(earth.house, p[0] + Math.sin(a) * 26, y + 1, p[2] + Math.cos(a) * 26, 6);
      if (!h) continue;
      earth.raze(earth.house, h.i, h.j, a);
      this.tally++;
      this.hits++;
    }
  },
  /** 兩手掌心的中點，樓的底面就擺在上面 */
  palm(): Vec {
    const J = (mecha as any).J;
    _v.setFromMatrixPosition(J.haL.matrixWorld).add(_w.setFromMatrixPosition(J.haR.matrixWorld)).multiplyScalar(0.5);
    _v.applyMatrix4(ship.g.matrixWorld);
    return [_v.x, _v.y + 1.4 * BIG, _v.z];
  },
  /** 擺好機體之後呼叫 */
  tick(rd: number, m: Body, yaw: number) {
    const s = this.s,
      u = this.mesh.material.uniforms;
    s.step(rd, m, this.palm());
    // 舉著樓跑，掃到旁邊的也會倒
    if (s.st === 'hold' && Math.hypot(m.vx, m.vz) > 14 && s.lot)
      for (const e of [0.1, 0.9]) {
        const a = spin(s.q, [0, s.lot.h * e, 0]);
        this.strike(s.p[0] + a[0], s.p[1] + a[1] - 6, s.p[2] + a[2], s.lot.w * 0.35, Math.atan2(m.vx, m.vz));
      }
    if (this.dark) {
      this.dark += rd;
      const t = this.dark;
      u.uPw.value = t > 0.9 ? 0 : Math.max(0, 1 - t * 0.8) * (Math.sin(t * 71) + Math.sin(t * 43) > -0.3 ? 1 : 0.1);
    }
    // 舉起來那幾秒，底下一直掉土
    if ((s.st === 'rip' && s.t > TIME.strain) || (s.st === 'hold' && s.t < 2.5))
      for (let i = 0; i < 2; i++)
        if (Math.random() < rd * 34 && s.lot)
          earth.puff(s.p[0] + (Math.random() - 0.5) * 12, s.p[1] - 2, s.p[2] + (Math.random() - 0.5) * 12, {
            v: [0, -26, 0],
            s: 1.6,
            g: 4,
            T: 1.3,
            a: 0.6,
          });
    if (this.mesh.visible && !(s.st === 'rest' && s.list.every(p => p.idle > 0.4))) {
      const g = this.mesh.geometry.attributes;
      s.list.forEach((p, i) => {
        g.aP.setXYZ(i, ...p.p);
        g.aQ.setXYZW(i, ...p.q);
      });
      g.aP.needsUpdate = g.aQ.needsUpdate = true;
    }
    if ((this.scan -= rd) < 0) {
      this.scan = 0.25;
      this.seen = s.busy || s.st === 'fly' ? null : this.seek(m, yaw);
    }
  },
  /** 手臂與腰（ground.ts 的 pose 最後呼叫） */
  pose(o: any) {
    const s = this.s,
      mix = (P: any, w: number) => {
        for (const k in P) o[k] += (P[k] - o[k]) * w;
      };
    if (s.st === 'reach')
      mix(GRAB, clamp(1.4 - s.gap({ x: ship.g.position.x, z: ship.g.position.z } as Body) / (24 * BIG), 0, 1)); // prettier-ignore
    else if (s.st === 'rip') {
      const k = clamp((s.t - TIME.strain) / TIME.lift, 0, 1);
      mix(GRAB, 1);
      mix(LIFTED, k * k * (3 - 2 * k));
      o.wx -= 0.22 * (1 - k);
      if (!CALM && !k) o.tw += Math.sin(s.t * 40) * 0.02;
    } else if (s.st === 'hold') mix(LIFTED, 1);
    else if (s.st === 'toss') {
      const b = clamp(s.t / TIME.wind, 0, 1),
        f = clamp((s.t - TIME.wind) / (TIME.throw - TIME.wind), 0, 1);
      mix(LIFTED, 1);
      o.wx += 0.28 * b - 0.75 * f;
      o.lx += 0.25 * b - 1.1 * f;
      o.rX += 0.25 * b - 1.1 * f;
      o.le -= 0.4 * f;
      o.re -= 0.4 * f;
    } else if (s.st === 'fly' && s.t < 0.35) {
      const w = 1 - s.t / 0.35;
      o.wx -= 0.4 * w;
      o.lx += (1.3 - o.lx) * w;
      o.rX += (1.3 - o.rX) * w;
    }
  },
  /** 手指：抓著時張開托住，出力時扣緊 */
  grip() {
    const s = this.s?.st;
    return s === 'reach' ? -0.6 : s === 'rip' ? 0.55 : s === 'hold' || s === 'toss' ? 0.1 : undefined;
  },
  /** 起飛或離開 */
  end() {
    this.s?.drop();
  },
};
