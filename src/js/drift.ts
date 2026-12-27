/* ───────────── 途中的流石 ─────────────
   在恆星系裡飛的時候，偶爾有一小群石塊與碎冰從旁邊掠過，被恆星照亮一側。兩顆行星之間才不會什麼都沒有。
   只是演出：不擋路、打不到、不存檔。真正的速度快到看不見，所以把速度壓成看得清楚的快慢。
   和小行星帶共用網格與材質（兩者不會同時出現），所以不多花著色器，也不會超過小行星帶的繪圖指令。 */
import * as THREE from './three';
import { TAU, V3, clamp, rnd, rvec, sstep } from './core';
import { belt } from './belt';
import { camera } from './render';
import { flight } from './flight';
import { AU, rig, univ } from './universe';

const FAR = 110, // 從多遠出現（一個單位大約是機體的大小）
  GROUPS = 2,
  EACH = 11;
interface Stone {
  /** 離那一群的中心 */
  o: V3;
  R: number;
  s: number;
  ax: V3;
  w: number;
  p: number;
}
interface Group {
  c: V3;
  L: Stone[];
}
const _d = new V3(),
  _a = new V3(),
  _p = new V3(),
  _s = new V3(),
  _q = new THREE.Quaternion(),
  _m = new THREE.Matrix4();
export const drift = new (class {
  G: Group[] = [];
  /** 現在看得到幾成 */
  k = 0;
  /** 在前方 z 遠的地方放一群。離航線有一段距離，正前方留給目的地 */
  group(dir: V3, z: number): Group {
    const side = _a.copy(rvec(1)).cross(dir).normalize(),
      ice = Math.random() < 0.15,
      big = rnd(1.4, 3.6);
    return {
      c: new V3().copy(dir).multiplyScalar(z).addScaledVector(side, rnd(5, 13)),
      L: Array.from({ length: EACH }, (_, i) => ({
        o: i ? new V3().copy(rvec(1)).multiplyScalar(big + rnd(0.6, 9)) : new V3(),
        R: i ? big * 0.42 * Math.random() ** 3.5 + 0.04 : big, // 一塊大的帶著一群小的，才有主從
        s: ice ? rnd(0.88, 1) : rnd(0, 0.6),
        ax: new V3().copy(rvec(1)).normalize(),
        w: rnd(-0.5, 0.5) / (0.6 + (i ? 0 : big)),
        p: rnd(0, TAU),
      })),
    };
  }
  /** 每幀，在 belt.update 之後 */
  update(rd: number, dt: number) {
    const sp = rig.vel.length(),
      f = univ.held(),
      on =
        rig.mode === 'flight' && !belt.k && rig.pos.length() < 90 * AU
          ? sstep(0.5, 40, sp) * (f ? sstep(5, 12, f.d / f.p.R) : 1) * (1 - sstep(0.1, 0.4, rig.wf))
          : 0;
    this.k += (on - this.k) * (1 - Math.exp(-rd * 2.5));
    if (this.k < 0.004) {
      this.k = 0;
      this.G.length = 0;
      return;
    }
    if (sp > 1e-3) _d.copy(rig.vel).divideScalar(sp);
    else _d.set(0, 0, -1).applyQuaternion(camera.quaternion);
    while (this.G.length < GROUPS) this.G.push(this.group(_d, 26 + (this.G.length * (FAR - 26)) / GROUPS));
    const go = clamp(4 + Math.log10(1 + sp) * 3.4, 4, 18) * dt * (flight.boost() ? 1.5 : 1);
    for (const m of belt.lod) m.count = 0;
    for (let i = 0; i < this.G.length; i++) {
      let g = this.G[i];
      g.c.addScaledVector(_d, -go);
      if (g.c.dot(_d) < -30 || g.c.lengthSq() > FAR * FAR * 1.5) g = this.G[i] = this.group(_d, FAR * rnd(0.95, 1.1));
      for (const o of g.L) {
        _p.copy(g.c).add(o.o);
        const l = _p.length(),
          r = o.R * this.k * sstep(FAR, FAR * 0.7, l) * sstep(2.5, 5, l - o.R);
        if (r < 0.004) continue;
        o.p += o.w * dt;
        let M = belt.lod[r / l > 0.05 ? 0 : 1];
        if (M.count >= M.N) M = belt.lod[1];
        if (M.count >= M.N) continue;
        _m.compose(
          _p.add(camera.position),
          _q.setFromAxisAngle(o.ax, o.p),
          _s.set(1, 0.74 + 0.2 * o.s, 0.84).multiplyScalar(r),
        );
        M.setMatrixAt(M.count, _m);
        M.a.array[M.count++] = o.s;
      }
    }
    for (const m of belt.lod) {
      m.visible = m.count > 0;
      m.instanceMatrix.needsUpdate = m.a.needsUpdate = true;
    }
  }
})();
