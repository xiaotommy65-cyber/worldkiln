/* ───────────── 核心崩解與重建 ─────────────
   預先把球殼切成不規則碎塊（外殼＋斷面＋內側），一次 draw call，由頂點著色器依時間 uT 推開；
   重建時把 uT 倒帶，碎塊就會飛回原位。 */
import { emit } from './bus';
import * as THREE from './three';
import * as Sim from '../sim/index';
import { $, CALM, V3, lerp, rnd, rvec } from './core';
import { game } from './state';
import { NOISE } from './glsl';
import { GLOW, camera, orbit, scene } from './render';
import { U, atmo, body, clouds, globe, ring, ringU, scars, surf } from './planet';
import { K, fx, parts, phys, rocks } from './fx';
import { swarm } from './swarm';
import { store } from './store';
import { rig, univ } from './universe';
import { missiles, shell } from './weapons';
import { fort } from './fort';
import { moon } from './moon';
import { sfx } from './sound';
import { input } from './input';
import { hud } from './hud';
import { shutter } from './shutter';
import { fitD } from './loop';
import RUIN_FRAG from '../shaders/ruin.frag';
import RUIN_VERT from '../shaders/ruin.vert';

function shatter(cells: number, detail: any, rad: number, rin: number[]) {
  const src = new THREE.IcosahedronGeometry(1, detail).attributes.position,
    seeds: any[] = [],
    pos: number[] = [],
    aC: number[] = [],
    aR: any = [],
    aL: any = [],
    v = [0, 1, 2].map(() => new V3()),
    m = new V3();
  for (let i = 0; i < cells; i++) {
    const y = 1 - (2 * (i + 0.5)) / cells,
      r = Math.sqrt(1 - y * y),
      a = i * 2.39996;
    const s = new V3(Math.cos(a) * r, y, Math.sin(a) * r).add(rvec(rnd(0, 1.1 / Math.sqrt(cells)))).normalize();
    seeds.push({
      s,
      r: [Math.random(), Math.random(), Math.random(), Math.random()],
      d: rnd(...(rin as [number, number])),
    });
  }
  const edges = new Map(),
    key = (p: any) => `${Math.round(p.x * 9e3)},${Math.round(p.y * 9e3)},${Math.round(p.z * 9e3)}`;
  const put = (p: any, k: number, l: number, S: any) => {
    pos.push(p.x * k * rad, p.y * k * rad, p.z * k * rad);
    aC.push(S.s.x * rad, S.s.y * rad, S.s.z * rad);
    aR.push(...S.r);
    aL.push(l);
  };
  for (let i = 0; i < src.count; i += 3) {
    v.forEach((p, k) => p.fromBufferAttribute(src, i + k).normalize());
    m.copy(v[0]).add(v[1]).add(v[2]).normalize();
    m.x += 0.06 * Math.sin(m.y * 17 + m.z * 9);
    m.y += 0.06 * Math.sin(m.z * 15 + m.x * 11);
    m.z += 0.06 * Math.sin(m.x * 19 + m.y * 7);
    let b = 0,
      bd = -9;
    seeds.forEach((s, k) => {
      const d = s.s.dot(m);
      if (d > bd) {
        bd = d;
        b = k;
      }
    });
    const S = seeds[b];
    put(v[0], 1, 0, S);
    put(v[1], 1, 0, S);
    put(v[2], 1, 0, S);
    put(v[0], S.d, 1, S);
    put(v[2], S.d, 1, S);
    put(v[1], S.d, 1, S);
    for (let k = 0; k < 3; k++) {
      const p = v[k],
        q = v[(k + 1) % 3],
        a = key(p),
        c = key(q),
        id = a < c ? a + '|' + c : c + '|' + a,
        o = edges.get(id);
      if (!o) edges.set(id, { b, p: p.clone(), q: q.clone() });
      else {
        edges.delete(id);
        if (o.b !== b)
          for (const [P, Q2, T] of [
            [p, q, S],
            [o.p, o.q, seeds[o.b]],
          ]) {
            put(P, 1, 0, T);
            put(P, T.d, 1, T);
            put(Q2, 1, 0, T);
            put(Q2, 1, 0, T);
            put(P, T.d, 1, T);
            put(Q2, T.d, 1, T);
          }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  [
    ['position', pos, 3],
    ['aC', aC, 3],
    ['aR', aR, 4],
    ['aL', aL, 1],
  ].forEach(([n, a, k]) => g.setAttribute(n as any, new THREE.Float32BufferAttribute(a as any, k as any)));
  g.userData.seeds = seeds;
  return g;
}
const chunkMat = (core: number) =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...U, uT: ruinT, uCore: { value: core } },
    vertexShader: RUIN_VERT,
    fragmentShader: RUIN_FRAG,
  });
export const ruinT = { value: 0 };
const crust = new THREE.Mesh(shatter(92, 21, 1, [0.5, 0.76]), chunkMat(0)),
  cores = new THREE.Mesh(shatter(26, 9, 0.43, [0.02, 0.2]), chunkMat(1));
export const ember = new THREE.Mesh(
  new THREE.PlaneGeometry(2, 2),
  new THREE.ShaderMaterial({
    ...GLOW,
    uniforms: { uT: ruinT, uTime: U.uTime },
    vertexShader: `varying vec2 q;void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `precision highp float;varying vec2 q;uniform float uT,uTime;${NOISE}void main(){float r=length(q),n=fbm(vec3(q*2.4,uTime*.25),5),e=.28+exp(-uT*.5);float g=exp(-r*r*(16.+uT*1.5))*1.5+exp(-r*3.8)*smoothstep(1.,.3,r)*(.25+n*.9)*.8;gl_FragColor=vec4(vec3(1.7,.72,.24)*g*e,1.);}`,
  }),
);
export const novaRing = new THREE.Mesh(
  new THREE.PlaneGeometry(2, 2),
  new THREE.ShaderMaterial({
    ...GLOW,
    side: THREE.DoubleSide,
    uniforms: { uT: ruinT },
    vertexShader: ember.material.vertexShader,
    fragmentShader: `precision highp float;varying vec2 q;uniform float uT;${NOISE}void main(){float r=length(q),R=1.-exp(-uT*1.1),w=.012+.05*R,x=(r-R*.93)/w;float a=(exp(-x*x)*1.8+(x<0.?exp(x*.22)*.35:0.))*exp(-uT*1.05)*(.5+vn(vec3(normalize(q)*7.,uT)));gl_FragColor=vec4(vec3(1.4,.9,1.1)*a*smoothstep(1.,.96,r),1.);}`,
  }),
);
novaRing.scale.setScalar(5);
novaRing.rotation.set(-1.25, 0.25, 0);
novaRing.renderOrder = 4;
ember.renderOrder = 4;
[crust, cores].forEach(m => {
  m.frustumCulled = false;
  body.add(m);
});
scene.add(ember, novaRing);
swarm.init(ruinT, body, crust.geometry.userData.seeds);
export const whole = (on: boolean) => {
  globe.visible = clouds.visible = atmo.visible = on;
  crust.visible = cores.visible = ember.visible = novaRing.visible = !on;
  phys.solid = on;
  if (on) swarm.clear();
};
whole(true);
export function collapse() {
  if (game.mode !== 'play') return;
  emit('planet.critical', { planet: game.planet });
  input.down = false;
  missiles.list.length = 0;
  ruin.snd = sfx.play('collapse', { gain: 1.25, prio: true });
  ruin.collapse(ruin.snd?.rate || 1);
  shutter.warn();
}
/* 按「重建星球」或 R：打到一半的要在兩秒半內再按一次，免得誤觸就全部復原。已經炸掉的、幾乎沒傷的直接重建 */
let sure = 0,
  asked: any = null; // 問的是哪一顆
const askOff = () => {
  clearTimeout(sure);
  sure = 0;
  $('#again').classList.remove('sure');
  $('#agt').textContent = '重建星球';
};
export function askRebuild() {
  if ((sure && asked === game.planet) || game.mode !== 'play' || game.integrity >= 90) {
    askOff();
    return rebuild();
  }
  clearTimeout(sure);
  asked = game.planet;
  $('#again').classList.add('sure');
  $('#agt').textContent = '再按一次';
  hud.tip('再按一次就重建，打出來的傷會全部復原', true);
  sure = window.setTimeout(askOff, 2500);
}
export function rebuild() {
  // 只重建眼前這顆；換星球改用躍遷
  if (!['play', 'critical', 'dead'].includes(game.mode) || rig.mode === 'warp') return;
  if (univ.focus) fort.reset(univ.focus);
  missiles.list.length = 0;
  shutter.cancel();
  ruin.snd?.stop(0.3);
  ruin.snd = null;
  input.down = false;
  hud.end(false);
  if (!game.time) hud.time(hud.lastT);
  ruin.rebuild();
  // 撞擊倒著放：碎石由遠而近收回來，最重的那一下剛好落在星球復原時
  if (game.mode === 'reform')
    sfx.play('asteroid', { back: true, offset: 2.3, rate: 1.4, gain: 0.8, prio: true, exact: true });
  else sfx.play('missile', { back: true, offset: 0.4, rate: 1.4, gain: 0.8, prio: true, exact: true });
}
// 時間與狀態在 src/sim/ruin.ts，這裡是爆炸、碎塊與鏡頭
export const ruin = new (class extends Sim.Ruin {
  snd: any = null;
  constructor() {
    super(game, {
      get calm() {
        return CALM;
      },
      slam() {
        shutter.slam();
        document.body.classList.add('over');
      },
      nova() {
        ruin.nova();
        shutter.open();
      },
      tell: () => hud.end(rig.mode === 'orbit'),
      fresh: full => ruin.fresh(full),
    });
  }
  update(dt: number, rd: number) {
    const was = game.mode;
    this.step(dt, game.time ? rd : 0);
    const { t, x } = this;
    if (was === 'critical') {
      if (game.mode !== was) return;
      this.tremble(x, t, rd);
    } else if (was === 'dead') {
      this.drift(this.gone, dt);
      ember.quaternion.copy(camera.quaternion);
      if (t < 2.6 && rig.mode === 'orbit') {
        const l = camera.position.length(),
          g = Math.min(orbit.maxDistance, fitD * 1.5);
        if (l < g) camera.position.setLength(l + (g - l) * (1 - Math.exp(-rd * 1.5)));
      }
    } else if (was === 'reform') {
      ruinT.value = this.gone;
      ember.quaternion.copy(camera.quaternion);
      const l = camera.position.length();
      if (rig.mode === 'orbit') camera.position.setLength(l + (fitD - l) * (1 - Math.exp(-rd * 4)));
    } else if (was === 'heal' && game.mode === was) {
      U.uHeal.value = lerp(1.06, -1.06, x);
      U.uCrit.value *= Math.exp(-rd * 8);
      body.scale.setScalar(lerp(body.scale.x, 1, 1 - Math.exp(-rd * 8)));
    }
  }
  /* 下面三個只有畫面，重播（replay.ts）也用同一套 */
  /** 崩解前的顫抖：x 做到幾成、t 第幾秒 */
  tremble(x: number, t: number, rd: number) {
    U.uCrit.value = x * x * 1.15;
    fx.shake = Math.max(fx.shake, 0.35 + 0.75 * x);
    body.scale.setScalar(1 - 0.055 * x * x + 0.006 * Math.sin(t * 61) * x);
    for (let k = rd * (60 + 500 * x); k > 0; k--)
      if (Math.random() < k) {
        const w = rvec(),
          v = w.clone().multiplyScalar(rnd(0.6, 2.2)).add(rvec(0.2));
        parts.emit(
          Math.random() < 0.8 ? K.SPARK : K.FIRE,
          w.x,
          w.y,
          w.z,
          v.x,
          v.y,
          v.z,
          rnd(0.4, 1),
          rnd(0.005, 0.012),
          4,
          2.2,
          0.8,
        );
      }
  }
  /** 碎塊飛了 T 秒 */
  drift(T: number, dt: number) {
    ruinT.value = T;
    if (ring.visible) {
      ringU.uFade.value = Math.max(0, 1 - T * 0.4);
      ring.scale.setScalar(1 + T * 0.16);
    }
    if (Math.random() < dt * 26) {
      const w = rvec(rnd(0.1, 0.5)),
        v = rvec(rnd(0.05, 0.4));
      parts.emit(K.MOTE, w.x, w.y, w.z, v.x, v.y, v.z, rnd(1, 3), rnd(0.004, 0.009), 4, 1.8, 0.6);
    }
  }
  nova() {
    emit('planet.dead', { planet: game.planet });
    this.burst();
  }
  /** 炸開的那一瞬間 */
  burst() {
    ruinT.value = 0;
    U.uCrit.value = 0;
    body.scale.setScalar(1);
    scars.flush();
    whole(false);
    fx.punch(1.7, 0.16, 2, [1, 0.96, 0.9]);
    fx.nova = 1;
    swarm.nova();
    const O = new V3();
    shell(O, 3.4, 2.6, [1.1, 0.7, 0.4], [1.1, 0.42, 0.55]);
    shell(O, 2.2, 1.7, [1.5, 1.1, 0.7], [1.1, 0.6, 0.3]);
    for (let i = 0; i < 1500; i++) {
      const w = rvec(rnd(0.55, 1.05)),
        s = w.length(),
        v = w.clone().multiplyScalar(rnd(0.35, 2.8) / s),
        q = Math.random(),
        k = q < 0.66 ? K.SPARK : q < 0.8 ? K.FIRE : q < 0.9 ? K.SMOKE : K.MOTE,
        z = k === K.FIRE ? rnd(0.05, 0.12) : k === K.SMOKE ? rnd(0.08, 0.18) : rnd(0.004, 0.012);
      k === K.SMOKE
        ? parts.emit(k, w.x, w.y, w.z, v.x * 0.4, v.y * 0.4, v.z * 0.4, rnd(2, 5), z, 0.05, 0.036, 0.032)
        : parts.emit(k, w.x, w.y, w.z, v.x, v.y, v.z, rnd(1, 3.6), z, 3.4, 1.7, 0.6);
    }
    for (let i = 0; i < 230; i++) {
      const w = rvec(rnd(0.5, 1)),
        v = w.clone().normalize().multiplyScalar(rnd(0.12, 1.1)).add(rvec(0.12));
      rocks.emit(w, v, Math.pow(Math.random(), 2.4) * 0.034 + 0.004, rnd(0.6, 1.3));
    }
  }
  fresh(full: boolean) {
    const p = game.planet;
    scars.clear();
    Object.assign(p.st, {
      integrity: 100,
      alive: p.pop,
      dead: false,
      snap: null,
      bores: [],
      frost: [],
      run: null,
      moon: 0,
    });
    moon.reset();
    emit('planet.reborn', { planet: p });
    store.put(p);
    surf.load(p.st);
    game.total = game.alive = game.shown = p.pop;
    ring.visible = p.ring;
    whole(true);
    U.uHeal.value = 2;
    U.uFrac.value = 0;
    U.uCrit.value = 0;
    body.scale.setScalar(1);
    ringU.uFade.value = 1;
    ring.scale.setScalar(1);
    rocks.clear();
    parts.n = 0;
    fx.shake = 0;
    if (full) fx.punch(0.3, 0, 0.75, [0.6, 1, 0.85]);
  }
})();
