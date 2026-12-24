/* ───────────── 武器展示艙 ─────────────
   武器庫打開時，把立體模型放在舷窗正中央，鏡頭上仰，讓星球的弧線落在下緣。 */
import * as THREE from './three';
import { CALM, PI, V3, sstep } from './core';
import { camera, post, renderer, scene } from './render';
import { univ } from './universe';
import { ship } from './ship';
import { WEAPONS } from './weapons';
import { late, lateFill, lateSrc } from './late';
import { ui } from './ui';
import { clock } from './loop';

export const bay = {
  id: '',
  o: null as any,
  k: 0,
  a: 0,
  spin: 0,
  // 武器縮圖：第一次用到時才算，之後共用。模型還沒載好時先留白，load() 會補上
  img: new Map<string, string>(),
  src(id: string) {
    if (!late.armory.now) this.load().catch(() => {});
    return lateSrc('arm', id, late.armory.now && this.thumb(id));
  },
  thumb(id: string) {
    let s = this.img.get(id);
    if (!s) this.img.set(id, (s = late.armory.now!.armory.thumb(id, 128, renderer).toDataURL() as string));
    return s;
  },
  async load() {
    const { armory } = await late.armory.load();
    // 著色器先在背景編好，模型一次建一件，開始畫面才不會頓住
    const rt = renderer.getRenderTarget();
    renderer.setRenderTarget(post.rt);
    const job = renderer.compileAsync(armory.get(WEAPONS[0].id), camera);
    renderer.setRenderTarget(rt);
    await job;
    await lateFill('arm', id => this.thumb(id));
  },
  pick(id: string) {
    const armory = late.armory.now?.armory;
    if (id === this.id || !armory) return;
    this.id = id;
    if (this.o) scene.remove(this.o);
    this.o = armory.get(id);
    scene.add(this.o);
    this.spin = 1;
    this.a = 0;
  },
  update(cam: any, rd: number) {
    const want = ui.on && ui.tab === 'arms' && ui.wr > 0;
    this.k += ((want ? 1 : 0) - this.k) * (CALM ? 1 : 1 - Math.exp(-rd * 9));
    if (this.k < 0.01) {
      this.k = 0;
      if (this.o) {
        scene.remove(this.o);
        this.o = null;
        this.id = '';
      }
      ship.g.visible = true;
      return;
    }
    if (want) this.pick(WEAPONS[ui.look].id);
    if (!this.o) return;
    const k = this.k;
    ship.g.visible = k < 0.4;
    cam.rotateX((univ.focus ? 0.36 : 0) * k);
    cam.updateMatrixWorld();
    this.a += rd * (CALM ? 0 : 0.32);
    this.spin *= Math.exp(-rd * 5);
    const alt = univ.focus ? Math.max(0.22, cam.position.length() - 1.02) : 3,
      d = Math.min(1, alt * 0.45),
      T = Math.tan((cam.fov * PI) / 360) * Math.min(1, cam.aspect),
      s = 0.72 * T * d * sstep(0.1, 1, k) * (1 - 0.35 * this.spin);
    this.o.position.copy(cam.position).add(new V3(0, 0.05 * T * d, -d).applyQuaternion(cam.quaternion));
    this.o.quaternion
      .copy(cam.quaternion)
      .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, this.a + this.spin * 2.2 - 0.5, 0.12, 'XYZ')));
    this.o.scale.setScalar(s);
    this.o.updateMatrixWorld(true);
    late.armory.now!.armory.tick(clock);
  },
};
