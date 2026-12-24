/* ───────────── 聯邦駐軍與旗艦的畫面 ─────────────
   流程、血量、主砲與擊沉的時間都在 src/sim/fort.ts；這裡把旗艦畫出來，並演出爆炸、光柱、煙與遠處的混戰。 */
import * as THREE from './three';
import * as Sim from '../sim/index';
import { CALM, PI, TUNE, V3, clamp, rnd, rvec, sstep } from './core';
import { game } from './state';
import { GLOW, scene } from './render';
import { U } from './planet';
import { K, fx, parts, rocks } from './fx';
import { store } from './store';
import { systemOf, univ } from './universe';
import { foes, tier } from './foes';
import { late } from './late';
import { sfx } from './sound';
import { buzz } from './input';
import { hud } from './hud';

const { FLAG } = Sim;

export const fort = new (class extends Sim.Garrison {
  far: any[] = []; // 遠處交叉飛行的聯邦機，只是背景：不會打你，也打不到
  tr: any[] = []; // 它們的曳光彈
  vx = new V3();
  vy = new V3();
  vz = new V3();
  vq = new THREE.Quaternion();
  u = {
    uPd: { value: [0, 0, 0, 0, 0, 0, 0] },
    uPh: { value: [0, 0, 0, 0, 0, 0, 0] },
    uTy: { value: new THREE.Vector2() },
    uTc: { value: new THREE.Vector2() },
    uChg: { value: 0 },
    uBk: { value: 0 },
  };
  declare mesh: Mesh3;
  declare ray: Mesh3;
  constructor() {
    super({
      get on() {
        return foes.on;
      },
      get taken() {
        return store.s.fort;
      },
      calm: CALM,
      system: s => systemOf(s),
      slow: k => (game.slow = k),
      arrive: () => foes.livery(1),
      enter: (s, dead) => fort.rise(dead),
      broke: o => fort.crack(o),
      jam() {
        foes.pop(foes.out(fort.muzzle(foes.vt)), 1.3);
        fx.punch(0.6, 0.08, 0.1, [1, 0.75, 0.5]);
        hud.tip('主砲被打斷了，趁現在集中火力');
      },
      fire() {
        sfx.own('flag_cannon', { gain: 1.1, prio: true }, () => {
          sfx.play('laser', { gain: 0.9, rate: 0.5, prio: true });
          sfx.play('missile', { gain: 1, rate: 0.5, prio: true });
        });
        fx.punch(0.5, 0.03, 0.04, [1, 0.7, 0.4]);
      },
      sink: k => fort.burst(k),
      won(p, clean) {
        const s = store.s;
        s.forts++;
        if (clean) s.clean++;
        store.mark = '';
        hud.tip('攻破駐軍，行星護盾消失了');
        if (univ.focus) hud.planet();
      },
      dropped: () => fort.hide(),
    });
  }
  note(p: any) {
    return this.held(p) ? '聯邦駐軍' : foes.on && store.s.fort[p.key] ? '駐軍已攻破' : '';
  }

  /* ── 旗艦 ── */
  async load() {
    this.build((await late.flagship.load()).flagship);
  }
  build(flagship: any) {
    if (this.mesh) return;
    const mat = foes.jet.material,
      g = foes.shape(flagship);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { ...mat.uniforms, uLiv: { value: 2 }, ...this.u },
        side: THREE.DoubleSide,
        transparent: true,
        vertexShader: `attribute float aM,aJ;attribute vec3 aN,aG;attribute vec4 aE;uniform float uPd[7],uPh[7],uChg,uBk;uniform vec2 uTy,uTc;varying float vM,vH;varying vec3 vO,vW,vQ,vN,vG;varying vec4 vE;
    mat3 ry(float a){float s=sin(a),c=cos(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}mat3 rx(float a){float s=sin(a),c=cos(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}
    void main(){int j=int(aJ+.5);vM=aM;vO=position;vE=aE;vH=uPh[j];vQ=vec3(j==6?uChg:j==2?uTc.x:j==3?uTc.y:0.,0.,uPd[j]);vec3 p=position;mat3 r=mat3(1.);
    if(j==2||j==3){vec3 c=j==2?vec3(${FLAG.turrets[0]}):vec3(${FLAG.turrets[1]});r=ry(j==2?uTy.x:uTy.y);p=r*(p-c)+c;}
    if(uBk>0.){float f=j==0||j==2||j==6&&p.z<${FLAG.split}?-1.:1.;mat3 b=rx(f*uBk*-.55)*ry(f*uBk*.2);vec3 c=vec3(0.,-.18,${FLAG.split});p=b*(p-c)+c+vec3(0.,-uBk*uBk*.22,f*uBk*.34);r=b*r;if(j==6&&p.z<-.2)p=c;}
    r=mat3(modelMatrix)*r;vN=r*aN;vG=r*aG;vec4 w=modelMatrix*vec4(p,1.);vW=w.xyz-cameraPosition;gl_Position=projectionMatrix*viewMatrix*w;}`,
        fragmentShader: mat.fragmentShader,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4.6;
    this.mesh.visible = false;
    // 主砲：蓄力時是一條細瞄準線，發射時脹成光柱
    this.ray = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 1, 14, 1, true).rotateX(PI / 2).translate(0, 0, 0.5),
      new THREE.ShaderMaterial({
        ...GLOW,
        side: THREE.DoubleSide,
        uniforms: { uA: { value: 0 }, uF: { value: 0 }, uTime: U.uTime },
        vertexShader: `varying vec3 vN,vV;varying float vZ;void main(){vZ=position.z;vec4 w=modelMatrix*vec4(position,1.);vN=normalize(mat3(modelMatrix)*vec3(position.xy,0.));vV=cameraPosition-w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
        fragmentShader: `varying vec3 vN,vV;varying float vZ;uniform float uA,uF,uTime;void main(){float f=abs(dot(normalize(vN),normalize(vV)));f=mix(.6,f*f*(.8+.2*sin(vZ*90.-uTime*70.)),uF);gl_FragColor=vec4(mix(vec3(1.5,.42,.08),vec3(3.6,2.,.8),f*f*uF)*uA*mix(1.,f,uF)*smoothstep(0.,.02,vZ)*smoothstep(1.,.8,vZ),1.);}`,
      }),
    );
    this.ray.frustumCulled = false;
    this.ray.renderOrder = 6;
    this.ray.visible = false;
    scene.add(this.mesh, this.ray);
  }
  rise(dead: any) {
    this.load().catch(() => {}); // 平常早就載好了；還沒好的話，造型晚一點出現，戰鬥照常
    const u = this.u;
    u.uPh.value.fill(0);
    u.uPd.value.fill(0);
    for (const [kind, j] of Sim.PARTS) if (dead.has(kind)) u.uPd.value[j] = 1;
    u.uBk.value = u.uChg.value = 0;
    sfx.play('jump', { rate: 0.55, gain: 1, prio: true });
    fx.punch(0.7, 0, 0.12, [1, 0.8, 0.5]);
  }
  hide() {
    if (this.mesh) this.mesh.visible = this.ray.visible = false;
    this.tr.length = 0;
  }
  // 船身上的一點 → 渲染座標
  spot(x: number, y: number, z: any) {
    return foes.out(this.at(this.vx.set(x, y, z), foes.vt), this.vy);
  }
  // 零件爆開
  crack(o: any) {
    this.u.uPd.value[o.j!] = 1;
    foes.pop(o.w, 1.7);
    foes.cook(o, new V3());
    for (let k = 0; k < 14; k++) rocks.emit(o.w, rvec(rnd(0.3, 1.1) * foes.a), rnd(0.01, 0.03) * foes.a, 1, k < 4);
    fx.punch(0.8, 0.1, 0.16, [1, 0.75, 0.5]);
    sfx.play('burst', { gain: 1, prio: true });
    buzz([20, 20, 60]);
  }
  // 擊沉：連環爆 → 斷成兩截 → 餘燼
  burst(what: string) {
    const F = foes,
      hull = () => this.spot(rnd(-0.12, 0.12), rnd(-0.25, 0.25), rnd(-0.85, 0.95));
    if (what === 'ember') return F.pop(hull(), rnd(0.4, 0.8));
    if (what === 'chain') {
      F.pop(hull(), rnd(0.6, 1.1));
      return sfx.play('missile', { gain: 0.6, rate: rnd(0.7, 1.2) });
    }
    F.pop(hull(), 1.6);
    const w = this.spot(0, -0.05, FLAG.split);
    F.pop(w, 3);
    for (let k = 0; k < 40; k++) rocks.emit(w, rvec(rnd(0.2, 1.3) * F.a), rnd(0.012, 0.045) * F.a, 1, k < 10);
    fx.punch(CALM ? 0.4 : 1.2, 0.14, 0.3, [1, 0.8, 0.55]);
    sfx.own('flag_sink', { gain: 1.4, prio: true }, () => {
      sfx.play('burst', { gain: 1.4, rate: 0.62, prio: true });
      sfx.play('shield', { gain: 0.8, rate: 0.4, prio: true });
    });
    buzz([40, 30, 120]);
  }
  /* 遠處的混戰：幾架敵機來回穿梭，互相射出一串串曳光彈，末端炸成小小的防空煙團。全都不會碰到玩家 */
  scene(dt: number) {
    const F = foes,
      want = this.on && this.st.stage > 0 && F.allow() ? [2, 4, 6][tier()] : 0,
      L = this.far;
    while (L.length < want)
      L.push({
        kind: 'swarm',
        t: rnd(0, 99),
        s: rnd(0.75, 1.25) * (L.length % 2 ? 1 : -1),
        p: new V3(),
        w: new V3(),
        fw: new V3(0, 0, 1),
        v: new V3(),
        n: 0,
        cd: rnd(0.5, 3),
        st: 'far',
        arm: 0,
        ld: 0,
        hit: 0,
        chg: 0,
        ice: 0,
        stag: 0,
        hp: 1,
        max: 1,
      });
    if (L.length > want) L.length = want;
    if (dt <= 0) return;
    const W = F.hw,
      Z = F.dz,
      A = F.a;
    L.forEach((o, i) => {
      const f = (o.t += dt * 0.5 * o.s) + i * 1.3,
        l = this.vx.copy(o.p);
      o.p.set(
        Math.sin(f) * W * 2.1,
        0.55 + 0.5 * Math.sin(f * 1.7 + i) + i * 0.08,
        -Z * 1.7 - 0.5 * Math.cos(f * 0.8 + i),
      );
      const d = this.vy.subVectors(o.p, l);
      if (d.lengthSq() > 0 && d.lengthSq() < 1) o.fw.lerp(d.normalize(), 1 - Math.exp(-dt * 6)).normalize();
      o.ld = -0.7 * Math.sin(f) * Math.sign(o.s);
      F.out(o.p, o.w);
      const w = this.vy
        .copy(o.fw)
        .multiplyScalar(-0.05 * A)
        .applyQuaternion(F.q)
        .add(o.w);
      if (Math.random() < dt * 40) parts.emit(K.MOTE, w.x, w.y, w.z, 0, 0, 0, rnd(0.2, 0.4), 0.011 * A, 1.5, 0.5, 0.14);
      if ((o.cd -= dt) > 0 || this.tr.length > 44) return;
      // 一次六發，排成一條線
      if (!o.n) o.to = new V3(rnd(-1, 1) * W * 1.7, rnd(0.2, 1.3), -Z * rnd(1.5, 1.9));
      const v = o.to.clone().sub(o.p).normalize().multiplyScalar(3.2);
      this.tr.push({ p: o.p.clone(), v, t: 0, l: o.to.distanceTo(o.p) / 3.2, s: 0.45, end: o.n === 5 });
      o.cd = ++o.n > 5 ? rnd(1.6, 4) : 0.08;
      if (o.n > 5) o.n = 0;
    });
    const T = this.tr;
    for (let i = T.length - 1; i >= 0; i--) {
      const b = T[i];
      b.p.addScaledVector(b.v, dt);
      if ((b.t += dt) < b.l) continue;
      if (b.end && want) F.pop(F.out(b.p, this.vy), 0.42);
      T[i] = T[T.length - 1];
      T.pop();
    }
  }
  /* 照著狀態畫出來，由 foes.update 每幀呼叫 */
  show(dt: any) {
    this.scene(dt);
    // 等撤退的都飛走了才換回一般守軍的紅漆，不然會在眼前變色
    if (!this.p && !foes.busy) foes.livery(0);
    const s = this.s;
    if (!s || !this.mesh) return;
    const F = foes,
      M = this.mesh,
      u = this.u,
      P = s.part;
    M.visible = true;
    F.out(s.p, M.position);
    M.quaternion.copy(F.Q).multiply(this.vq.copy(this.q as any));
    // 躍遷進場：從一條線縮成正常長度
    M.scale.setScalar(F.a * s.size * (s.die ? 1 - sstep(5, 6.4, s.die) : 1));
    M.scale.z *= 1 + 7 * Math.pow(1 - sstep(0, 0.7, s.t), 3);
    for (const o of Object.values(P)) {
      u.uPh.value[o.j!] = o.hit * 0.6;
      u.uPd.value[o.j!] = 0.7 * clamp(1 - (o.hp / o.max) * 1.3, 0, 1);
    }
    u.uTy.value.set(this.yaw[0], this.yaw[1]);
    u.uTc.value.set(P.turA?.chg || 0, P.turB?.chg || 0);
    if (P.core) u.uChg.value = P.core.chg * (s.shot ? 1 - sstep(3.9, 4.3, s.ch) : 1);
    this.trail(dt);
    if (s.die) {
      u.uBk.value = Math.max(0, s.die - 1.9) * 0.42;
      u.uPd.value.fill(Math.min(1, 0.4 + s.die * 0.4));
      this.ray.visible = false;
    } else this.aimRay();
  }
  // 瞄準線與光柱
  aimRay() {
    const s = this.s,
      R = this.ray,
      F = foes,
      t = s!.ch;
    R.visible = t > 0.4;
    if (!R.visible) return;
    const A = this.vy.copy(this.muzzle(F.vt)),
      d = this.vz.copy(s!.aim).sub(A),
      L = d.length() || 1;
    d.divideScalar(L);
    const hot = s!.shot ? 1 - sstep(3.95, 4.3, t) : 0,
      u = R.material.uniforms;
    u.uF.value = s!.shot ? 1 : 0;
    u.uA.value = s!.shot ? hot : 0.22 + 0.5 * sstep(1, 3.3, t) * (t > 2.8 ? 0.5 + 0.5 * Math.sin(t * 50) : 1);
    F.out(A, R.position);
    R.quaternion.copy(F.Q).multiply(this.vq.setFromUnitVectors(this.vx.set(0, 0, 1), d));
    const w = F.a * s!.near * (s!.shot ? 0.036 * (0.4 + 0.6 * hot) : 0.0025);
    R.scale.set(w, w, F.a * L * (s!.shot ? 1.3 : 1.1));
  }
  // 壞掉的零件持續冒煙起火
  trail(dt: number) {
    const s = this.s,
      a = foes.a * s!.size,
      pd = this.u.uPd.value;
    for (const [e, j] of Sim.PARTS) {
      if (s!.part[e] || (!pd[j] && !s!.die) || Math.random() > dt * 26 * (TUNE.parts as any)) continue;
      const [x, y, z] = FLAG.parts[j].aim,
        w = this.spot(x, y, z),
        d = rvec(0.12 * a).addScaledVector(this.vx.copy(w).normalize(), 0.12 * a);
      parts.emit(K.SMOKE, w.x, w.y, w.z, d.x, d.y, d.z, rnd(0.7, 1.6), rnd(0.05, 0.1) * a, 0.06, 0.055, 0.05);
      if (Math.random() < 0.6)
        parts.emit(K.FIRE, w.x, w.y, w.z, d.x, d.y, d.z, rnd(0.25, 0.6), rnd(0.04, 0.07) * a, 2.6, 1.1, 0.3);
    }
  }
})();
