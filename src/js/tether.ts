/* ───────────── 抓鉤的繩子與爪子 ─────────────
   只有畫面：抓到什麼、甩多快、砸在哪都在 src/sim/grapple.ts。之後要換成特效工廠的零件，改這一個檔就好。
   繩子是一節一節的金屬鏈，外面包一道細而亮的光（白芯、冰藍外緣）；繃得越緊越直、越亮。
   光帶併在 plasma.ts、鏈節與爪子併在 weapons.ts 的 metals，都不另外多一次繪圖。 */
import type { P3 } from '../sim/math';
import * as THREE from './three';
import { PI, TAU, V3, clamp, lerp, sstep } from './core';
import { camera, scene } from './render';
import { P, plasma } from './plasma';

const LINKS = 11,
  PRONGS = 4,
  Y = new V3(0, 1, 0),
  a = new V3(),
  b = new V3(),
  d = new V3(),
  m = new V3();
/** 爪子的一根爪：從根部往外撐開、尖端往內勾（朝 -Y 抓） */
export const prong = () => {
  const g = new THREE.CylinderGeometry(0.0055, 0.0012, 0.07, 5, 7),
    p = g.attributes.position;
  g.translate(0, -0.035, 0);
  for (let i = 0; i < p.count; i++) {
    const s = -p.getY(i) / 0.07;
    p.setX(i, p.getX(i) * (1.35 - 0.4 * s) + 0.03 * Math.sin(s * PI * 0.82) - 0.006 * s);
  }
  g.computeVertexNormals();
  return g;
};
/** 一節鏈：兩頭收窄的六角筒 */
export const link = () => new THREE.CylinderGeometry(0.0042, 0.0042, 0.017, 6).toNonIndexed();

export class Tether {
  private g = new THREE.Group();
  private hub: THREE.Object3D;
  private links: any[] = [];
  private claw = new THREE.Group();
  private prongs: THREE.Group[] = [];
  /** 甩出去的弧光：抓著的東西最近經過的位置 */
  private past: { p: V3; t: number }[] = [];
  private now = 0;
  private bow = new V3();
  /** part(k) 給一個 metals 的零件：5 是爪、6 是鏈節 */
  constructor(part: (k: number) => any) {
    for (let i = 0; i < LINKS; i++) this.links.push(part(6));
    this.hub = part(6);
    this.hub.scale.set(3, 1.5, 3);
    this.claw.add(this.hub);
    for (let i = 0; i < PRONGS; i++) {
      const o = new THREE.Group(),
        q = part(5);
      o.rotation.y = (i / PRONGS) * TAU + 0.4;
      q.position.x = 0.009;
      o.add(q);
      this.claw.add(o);
      this.prongs.push(o);
    }
    this.g.add(this.claw, ...this.links);
    this.g.visible = false;
    scene.add(this.g);
  }
  hide() {
    this.g.visible = false;
    this.past.length = 0;
    this.bow.set(0, 0, 0);
  }
  /** A 是機體這頭、H 是爪子、z 機體大小。tight 繃多緊（0–1）、open 爪子張多開、e 甩了幾段；
      lag 是抓著的東西在這一幀移動了多少（繩子往反方向彎）；cut 是放手之後繩子收回去幾成 */
  draw(rd: number, A: P3, H: P3, z: number, o: { tight: number; open: number; e: number; lag?: V3; cut?: number }) {
    const { tight, open, e } = o,
      cut = o.cut || 0,
      t = (this.now += rd) * 1;
    this.g.visible = true;
    a.copy(A as V3);
    b.copy(H as V3);
    if (cut) b.lerp(a, cut);
    d.subVectors(b, a);
    const L = d.length();
    if (o.lag) m.copy(o.lag).multiplyScalar(-2.4);
    else m.set(0, 0, 0);
    if (m.length() > 0.35 * L) m.setLength(0.35 * L);
    this.bow.lerp(m, 1 - Math.exp(-rd * 14));
    const [u, v] = plasma.side(d.divideScalar(L || 1)).map(x => x.clone()),
      slack = (1 - tight) * 0.045 * Math.min(L, 2 * z),
      at = (s: number, q: V3) => {
        const k = 4 * s * (1 - s),
          w = Math.sin(s * PI);
        return q
          .lerpVectors(a, b, s)
          .addScaledVector(this.bow, k)
          .addScaledVector(u, w * slack * Math.sin(s * 9 - t * 17))
          .addScaledVector(v, w * slack * Math.cos(s * 7 - t * 13));
      },
      // 寬度照離鏡頭多遠算，抓遠方的衛星時才不會細到看不見，近的也不會糊成一大條
      far = (q: V3) => clamp(camera.position.distanceTo(q), 0.05 * z, 30),
      wide = (k: number) => (s: number) => k * far(at(s, _w)),
      on = 1 - cut;
    // 細絲在起點會淡掉，所以頭尾各畫一條，合起來整條都亮
    const core = wide(0.0065 + 0.001 * e);
    plasma.strip(P.ARC, on * (1.4 + 0.3 * e), 1, core, at, 61);
    plasma.strip(
      P.ARC,
      on * (1.4 + 0.3 * e),
      1,
      s => core(1 - s),
      (s, q) => at(1 - s, q),
      62,
    );
    // 第二段起，繩子上竄著幾道細電弧
    if (e > 1)
      plasma.strip(
        P.ARC,
        on * 0.7 * sstep(1, 2, e),
        0.05,
        wide(0.0042),
        (s, q) => {
          const r = (0.006 + 0.004 * e) * Math.sin(s * PI) * far(at(s, q)) * Math.sin(s * 23 + t * 31);
          return q.addScaledVector(u, r).addScaledVector(v, r * Math.cos(s * 11 - t * 19));
        },
        63,
      );
    // 鏈節：往爪子那頭慢慢送出去，收線時倒著走
    for (let i = 0; i < LINKS; i++) {
      const s = ((((i + 0.5) / LINKS + (cut ? -cut : 0)) % 1) + 1) % 1,
        k = this.links[i];
      at(s, k.position);
      at(Math.min(1, s + 0.01), m).sub(k.position);
      if (m.lengthSq() > 1e-14) k.quaternion.setFromUnitVectors(Y, m.normalize());
      k.scale.setScalar(far(k.position) * (0.8 + 0.1 * e));
      k.visible = on > 0.05;
    }
    // 爪子：掛在繩子末端，抓的方向是繩子往外
    at(0.94, m);
    const c = this.claw;
    c.position.copy(b);
    m.subVectors(m, b);
    if (m.lengthSq() > 1e-14) c.quaternion.setFromUnitVectors(Y, m.normalize());
    c.scale.setScalar(Math.max(z * 0.9, far(b) * 0.34));
    for (const p of this.prongs) p.children[0].rotation.z = lerp(-0.12, 0.75, open);
  }
  /** 甩動的東西後面拖一道寬而淡的弧光。k 是強度、w 是半寬 */
  swoosh(rd: number, p: P3 | null, k: number, w: number) {
    const L = this.past;
    if (p) L.push({ p: new V3().copy(p as V3), t: 0 });
    for (const o of L) o.t += rd;
    while (L.length && L[0].t > 0.2) L.shift();
    if (L.length < 3 || k < 0.01) return;
    const at = (s: number, q: V3) => {
      const x = s * (L.length - 1),
        i = Math.min(L.length - 2, Math.floor(x));
      return q.lerpVectors(L[i].p, L[i + 1].p, x - i);
    };
    plasma.strip(P.FLOW, 0.4 * k, 0, s => w * 0.55 * s, at, 65);
  }
}
const _w = new V3();
