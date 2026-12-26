/* ───────────── 毀滅重播 ─────────────
   不是錄影回放，而是把同一場爆炸重新演一次：照 witness 記下的命中點再打一發，用電影鏡頭從頭看到尾。
   所以平常沒有任何負擔，重播時也能換角度、放慢，畫質和遊戲一樣。
   - 演出期間遊戲整個停住（advance 不走），碎片、碎石、特效先收到一旁，結束時原樣放回去；傷害、存檔、統計都不碰。
   - 鏡頭借攝影無人機（drone.ts）的 frame() 來畫；時間與鏡頭表在 src/sim/replay.ts 與 src/data/shots.ts 的 FILM。
   - 存影片時同一套再演一次，但每格固定走 1/fps 秒，畫好一格編一格（encode.ts），裝置慢也不會掉幀。 */
import * as THREE from './three';
import * as Sim from '../sim/index';
import type { HitSpec } from '../data/hits';
import { Pool } from './pool';
import { FILM } from '../data/shots';
import { Director } from '../sim/replay';
import { $, CALM, GFX, QUALITY, V3, clamp, sstep } from './core';
import { game } from './state';
import { SUN, camera, post, renderer, scene } from './render';
import { U, body, ring, ringU, scars, world } from './planet';
import { fx, parts, phys, rocks, toWorld, wells } from './fx';
import { rig, univ } from './universe';
import { arc, beam, ship } from './ship';
import { WEAPONS, missiles, pinch } from './weapons';
import { entities, port, range } from './range';
import { strike } from './wire';
import { foes } from './foes';
import { fort } from './fort';
import { exodus } from './exodus';
import { Bell, ruin, ruinT, whole } from './ruin';
import { swarm } from './swarm';
import { plasma } from './plasma';
import { pillar } from './pillar';
import { rift } from './rift';
import { arcweb } from './arcweb';
import { ink } from './ink';
import { cockpit } from './cockpit';
import { heading, sfx } from './sound';
import { music } from './music';
import { store } from './store';
import { fmt, hud } from './hud';
import { map } from './map';
import { chime, ui } from './ui';
import { advance, fit, perf, resize } from './loop';
import { drone } from './drone';
import { witness } from './witness';
import { Recorder, pick, type Cue } from './encode';

/** 按一下就出手、幾秒內會命中的武器：重播時真的再打一次。其他的只重演命中那一下 */
const AGAIN = ['missile', 'asteroid', 'antimatter', 'rod', 'cutter', 'quake', 'flare'];
const Y = new V3(0, 1, 0);
const _a = new V3(),
  _b = new V3(),
  _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion();
const HTML = `<i class="bar"></i><i class="bar low"></i><div id="fend"><b></b><span></span></div><p id="fsay" role="status"></p><i id="fbar"></i>
<div id="fgo"><button data-f="back">回到遊戲</button><button data-f="again">再看一次</button><button data-f="save">存成影片</button></div>
<div id="fok"><button data-f="back">回到遊戲</button><button data-f="share">分享</button><button data-f="file">再存一次</button></div>
<button id="fx" data-f="skip">跳過 <kbd>Esc</kbd></button>`;

export const replay = {
  on: false,
  el: null as HTMLElement | null,
  dir: null as unknown as Director,
  keep: null as null | ReturnType<typeof stash>,
  /** 演出中的靶場還開著嗎：關掉之後飛到一半的武器會自己收拾 */
  live: false,
  n: new V3(), // 命中點（星球座標）
  w: new V3(), // 同一點（渲染座標）
  arm: '',
  t: 0, // 故事時間
  fired: false,
  later: [] as [number, () => void][],
  bell: new Bell(),
  rec: null as Recorder | null,
  cues: [] as Cue[],
  wait: false, // 這一格不用畫進影片
  out: null as null | { c: HTMLCanvasElement; g: CanvasRenderingContext2D; wide: boolean; mark: HTMLCanvasElement },
  size0: null as null | { x: number; y: number; r: number },
  file: null as null | { name: string; blob: Blob; frames: number; codec: string; sound: string },
  say_: 0,

  can: () => game.mode === 'dead' && !!univ.focus && ['orbit', 'flight'].includes(rig.mode),
  /** 影片的寬高比；螢幕上看時是 0，照視窗 */
  get aspect() {
    return this.rec ? this.rec.c.width / this.rec.c.height : 0;
  },

  /* ── 開始、結束 ── */
  open() {
    if (this.on || drone.on || ui.on || ui.title || map.on) return;
    if (!this.can()) return;
    this.build();
    $('#reel').hidden = true;
    const was = { time: game.time, fpv: cockpit.on };
    cockpit.on = false;
    cockpit.k = 0;
    if (!game.time) hud.time(1); // 暫停中聲音是關的
    advance(1e-4); // 從第一人稱出來時，先把機體放回外面看得到的位置
    this.keep = stash(was);
    this.on = drone.on = true;
    drone.film = this;
    drone.un = univ.focus!.R;
    drone.awake();
    document.body.classList.add('shoot');
    this.el!.hidden = false;
    this.start();
  },
  /** 從頭開始演 */
  start(quiet = false) {
    const W = witness,
      mine = W.planet === univ.focus,
      p = univ.focus!;
    this.sweep();
    if (mine) world.rotation.y = W.rot;
    world.updateMatrixWorld(true);
    world.getWorldQuaternion(_q).invert();
    U.uSun.value.copy(SUN).applyQuaternion(_q);
    // 從當時的方向看；命中點在背面的話，往它那邊繞過去
    const eye = _a.copy(mine ? W.eye : this.keep!.cam.p).normalize();
    this.n.copy(mine ? W.n : _b.copy(eye).applyQuaternion(_q)).normalize();
    this.w.copy(toWorld(this.n));
    for (let i = 0; i < 20 && eye.dot(this.w) < 0.6; i++) eye.addScaledVector(this.w, 0.2).normalize();
    eye.y = clamp(eye.y, -0.8, 0.8);
    camera.position.copy(eye).setLength(fit());
    camera.up.copy(Y);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld(true);
    // 機體擺在鏡頭前同一個相對位置
    ship.g.position.copy(this.keep!.ship.rel).applyQuaternion(camera.quaternion).add(camera.position);
    ship.g.quaternion.copy(camera.quaternion).multiply(this.keep!.ship.turn);
    ship.g.updateMatrixWorld(true);
    whole(true);
    ring.visible = p.ring;
    ringU.uFade.value = 1;
    ring.scale.setScalar(1);
    body.scale.setScalar(1);
    U.uCrit.value = 0;
    U.uHeal.value = 2;
    U.uFrac.value = 0.85;
    this.arm = mine ? W.arm : '';
    this.t = this.keep!.time;
    this.fired = false;
    this.live = true;
    this.dir = new Director(this.arm === 'laser' || !!(mine && W.h));
    if (this.dir.act === 'brink' && !quiet) this.alarm();
    this.mode('');
    $('#fend').classList.remove('on');
    $('#fend b').textContent = p.name;
    $('#fend span').textContent = LOST(p);
  },
  /** 收掉演出中的東西：飛到一半的武器、碎片、餘光 */
  sweep() {
    this.live = false;
    ink.stop();
    plasma.clear();
    this.later.length = 0;
    missiles.list.length = 0;
    missiles.update(0);
    for (let i = entities.length - 1; i >= 0; i--) entities[i](99, 0);
    entities.length = wells.length = 0;
    parts.n = 0;
    rocks.clear();
    swarm.clear();
    beam.visible = false;
    U.uLB.value[0].set(0, 0, 0);
    for (const o of [...fx.waves, ...fx.lights]) o.t = 9;
    fx.shake = fx.stop = fx.rest = fx.ca = fx.pull = fx.far = fx.nova = 0;
    fx.flash.set(0, 0, 0);
    pinch.w = 0;
    post.comp.uniforms.uPinch.value.w = 0;
    post.comp.uniforms.uDim.value = 1;
    for (const v of [...sfx.live]) v.stop(0.15);
  },
  /** 結束，遊戲接著剛才繼續 */
  end() {
    if (!this.on) return;
    if (this.rec) this.stopRec();
    this.sweep();
    scars.drain();
    this.on = drone.on = false;
    drone.film = null;
    unstash(this.keep!);
    this.keep = null;
    document.body.classList.remove('shoot');
    this.el!.hidden = true;
    drone.lock?.release?.().catch(() => {});
    drone.lock = null;
    chime.play(1.1, 0.06);
  },

  /* ── 介面 ── */
  build() {
    if (this.el) return;
    const el = (this.el = document.createElement('section'));
    el.id = 'film';
    el.setAttribute('aria-label', '毀滅重播');
    el.innerHTML = HTML;
    document.body.append(el);
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('click', e => {
      const c = (e.target as HTMLElement).closest('button')?.dataset.f;
      if (c === 'skip') this.skip();
      else if (c === 'back') this.end();
      else if (c === 'again') this.start();
      else if (c === 'save') this.record();
      else if (c === 'file') this.save();
      else if (c === 'share') this.share();
    });
    // 重播中鍵盤全部歸這裡，遊戲收不到
    addEventListener(
      'keydown',
      e => {
        if (!this.on) return;
        e.stopImmediatePropagation();
        if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === 'Escape') this.skip();
      },
      true,
    );
  },
  /** '' 演出中、end 演完、rec 存影片中、done 影片好了 */
  mode(m: string) {
    this.el!.dataset.mode = m;
    $('#fx').firstChild.data = m === 'rec' ? '取消 ' : '跳過 ';
    if (m !== 'rec') this.say('');
  },
  say(s: string, sec = 0) {
    clearTimeout(this.say_);
    $('#fsay').textContent = s;
    if (sec) this.say_ = window.setTimeout(() => this.say(''), sec * 1000);
  },
  /** 存影片時是取消，其他時候直接回遊戲 */
  skip() {
    if (!this.rec) return this.end();
    this.stopRec();
    this.start(true);
    this.finale();
    this.say('已取消', 2);
  },
  /** 直接跳到片尾 */
  finale() {
    whole(false);
    swarm.nova();
    ruin.drift((this.dir.gone = 6), 0);
    this.dir.act = 'blast';
    this.dir.p = FILM.blast.time;
    this.fired = true;
    this.mode('end');
  },

  /* ── 演出 ── */
  /** 無人機每幀叫一次。回傳 0：遊戲本身不走 */
  tick(rd: number) {
    const R = this.rec;
    this.wait = false;
    perf.relax(); // 存影片時比較慢是正常的，不要因此降解析度
    if (R) {
      if (R.error) {
        this.wait = true;
        this.retry();
        return 0;
      }
      if (R.full || this.dir.done) {
        this.wait = true;
        return 0;
      }
      rd = 1 / R.fps;
      if (post.rt.width !== R.c.width || renderer.domElement.width !== R.c.width) this.canvas(R.c.width, R.c.height);
    } else music.update(rd);
    this.play(rd);
    return 0;
  },
  play(rd: number) {
    const D = this.dir,
      act = D.act,
      over = D.done,
      dt = D.step(rd);
    plasma.clear(rd);
    this.t += dt;
    U.uTime.value = this.t;
    U.uCloudRot.value -= dt * 0.0016;
    if (act === 'strike') this.shoot(rd);
    if (act !== D.act) D.act === 'brink' ? this.alarm() : this.bang();
    if (D.act === 'brink') {
      this.bell.update(FILM.brink - D.p);
      ruin.tremble(D.x, D.p, rd);
    }
    if (D.act === 'blast') {
      ruin.drift(D.gone, dt);
      const B = FILM.blast;
      if (D.p >= B.hold && D.p - rd < B.hold) sfx.play('dash', { rate: 0.62, gain: 0.7 }); // 慢動作放開的那一下
      if (D.p >= B.title) $('#fend').classList.add('on');
    }
    for (let i = this.later.length - 1; i >= 0; i--) if ((this.later[i][0] -= dt) <= 0) this.later.splice(i, 1)[0][1]();
    for (let i = entities.length - 1; i >= 0; i--) if (entities[i](dt, rd) === false) entities.splice(i, 1);
    missiles.update(dt);
    pinch.update(rd);
    rocks.update(dt);
    parts.update(dt);
    swarm.update(dt);
    scars.cool(dt);
    fx.stop = 0;
    fx.update(dt, rd);
    this.aim();
    sfx.listen({ position: ear(), quaternion: drone.q }, !!store.s.space);
    if (over || !D.done) return;
    if (this.rec) this.wrap();
    else this.mode('end');
  },
  /** 再打一次最後一擊 */
  shoot(rd: number) {
    const D = this.dir;
    if (this.arm === 'laser') return this.burn(rd);
    if (this.fired || D.p < FILM.strike.wait) return;
    this.fired = true;
    const w = AGAIN.includes(this.arm) && WEAPONS.find(w => w.id === this.arm);
    if (w) range.by(w.id, () => w.fire!(this.n.clone()));
    else {
      port.hit(this.n, this.w, witness.h!);
      if (this.arm === 'lance') pillar(this.n, 3);
      if (this.arm === 'rift') rift.again(this.n);
      if (this.arm === 'arc') arcweb.again(this.n);
    }
  },
  burn(rd: number) {
    const D = this.dir,
      k = sstep(FILM.strike.wait, FILM.strike.wait + 0.15, D.p),
      B = beam.material.uniforms,
      A = ship.bow();
    if (!k) return;
    if (!this.fired) {
      this.fired = true;
      const s = sfx.play('laser', { loop: true, gain: 0.62, rate: 1.5 });
      this.later.push([1.6, () => s.stop(0.2)]);
    }
    beam.visible = D.p < 1.95;
    B.A.value.copy(A);
    B.B.value.copy(this.w);
    B.M.value.copy(arc(A, this.w));
    B.cA.value.set(1, 1, 1.15);
    B.cB.value.set(1, 0.62, 0.3);
    B.uP.value = k * (2.1 + 0.2 * Math.sin(D.p * 70));
    B.uW.value = 0.045 / Math.max(0.4, drone.at.distanceTo(univ.focus!.pos) / univ.focus!.R - 1);
    if (Math.random() < rd * 26) port.hit(this.n, this.w, SPARK);
    if (D.p > 1.4) D.hit();
  },
  alarm() {
    this.bell.ring(this.arm);
  },
  bang() {
    beam.visible = false;
    ruin.burst();
  },
  /** 導演要的鏡頭 → 無人機的位置與方向 */
  aim() {
    const asp = this.aspect || innerWidth / innerHeight,
      tall = asp < 1,
      { anchor, p, at: star = [0, 0], hit, mm } = this.dir.view(tall),
      f = univ.focus!,
      at = _a,
      to = new V3().copy(this.w).multiplyScalar(hit),
      up = new V3().copy(Y);
    if (anchor === 'ship') {
      // 已知機體、星球各要在畫面哪裡，反推鏡頭的位置與方向；來回修三次就準了
      const ty = Math.tan((Sim.lensFov(mm, asp) * Math.PI) / 360),
        tx = ty * asp,
        vy = tall ? ty : Math.min(ty, tx / Sim.WIDE),
        S = ship.g.position,
        f = new V3().subVectors(to, S).normalize(),
        r = new V3(),
        off = (x: number, y: number) =>
          _b
            .copy(r)
            .multiplyScalar(x * tx)
            .addScaledVector(up, y * vy);
      up.applyQuaternion(camera.quaternion);
      for (let i = 0; i < 4; i++) {
        r.crossVectors(f, up).normalize();
        up.crossVectors(r, f);
        at.copy(S).addScaledVector(off(p[0], p[1]).add(f), -p[2] * ship.rs);
        const g = new V3().subVectors(to, at),
          d = g.dot(f);
        f.copy(g.addScaledVector(off(star[0], star[1]), -d)).normalize();
      }
      to.copy(at).add(f);
    } else if (anchor === 'ground') {
      // 貼著地面往命中點看，地平線與太空留在畫面上半
      const back = _b.copy(camera.position).addScaledVector(this.w, -camera.position.dot(this.w)),
        side = new V3();
      if (back.lengthSq() < 0.02) back.crossVectors(this.w, Y).cross(this.w);
      back.normalize();
      side.crossVectors(this.w, back);
      at.copy(this.w)
        .addScaledVector(back, p[2])
        .addScaledVector(side, p[0])
        .setLength(1 + p[1]);
      up.copy(this.w);
      to.multiplyScalar(1.02);
    } else {
      const c = _b.copy(camera.position).normalize();
      at.copy(c).applyAxisAngle(Y, p[0]);
      at.y += p[1];
      at.setLength(p[2] * (tall ? 1.1 : 1.22)); // 橫的上下有黑邊，要再退一點
    }
    ship.hull.visible = ship.flame.visible = anchor === 'ship'; // 另外兩種機位離機體太近，只會拍到半台
    drone.q.setFromRotationMatrix(_m.lookAt(at, to, up));
    const s = fx.shake * fx.shake * (CALM ? 0.2 : 1) * 0.006,
      t = this.dir.t * 38;
    drone.q.multiply(
      _q
        .set(
          s * (Math.sin(t * 1.3 + 2) + Math.sin(t * 2.9) * 0.6),
          s * (Math.sin(t * 1.1) + Math.sin(t * 2.3) * 0.6),
          0,
          1,
        )
        .normalize(),
    );
    drone.mm = mm;
    drone.at.copy(at).multiplyScalar(f.R).add(f.pos);
    post.comp.uniforms.uTime.value = this.dir.t % 10;
  },

  /* ── 存成影片 ── */
  /** 影片的長邊、短邊、每秒幾格。兩邊都取 16 的倍數：有些手機的編碼晶片只吃這種尺寸 */
  spec: () => [...(GFX === QUALITY.low ? [1280, 720] : [1920, 1088]), GFX === QUALITY.high ? 60 : 30],
  async record() {
    const tall = innerWidth < innerHeight,
      [a, b, fps] = this.spec(),
      [W, H] = tall ? [b, a] : [a, b];
    this.mode('rec');
    this.bar(0);
    this.say('準備中…');
    const c = await pick(W, H, fps);
    if (!this.on || this.el!.dataset.mode !== 'rec') return;
    if (!c) {
      this.mode('end');
      return this.say('這個瀏覽器做不了影片，請改用新版的 Chrome', 6);
    }
    const s = renderer.getSize(new THREE.Vector2());
    this.size0 = { x: s.x, y: s.y, r: renderer.getPixelRatio() };
    const cv = document.createElement('canvas'),
      mark = document.createElement('canvas');
    cv.width = mark.width = W;
    cv.height = mark.height = H;
    this.title(mark.getContext('2d')!, W, H);
    this.out = { c: cv, g: cv.getContext('2d', { alpha: false })!, wide: !tall, mark };
    this.cues = [];
    this.rec = new Recorder(c, fps);
    // 一格一格算，慢也不必少畫碎屑
    swarm.free = true;
    swarm.cut = swarm.ease = 1;
    document.body.classList.add('filming');
    this.canvas(W, H);
    // 音效不播，改記成時間表，最後一次混好
    sfx.play = (name, o = {}) => {
      const q: Cue = {
        ...{ gain: 1, rate: 1, offset: 0, dur: 0, loop: false },
        ...o,
        name,
        t: this.dir.t,
        end: 1e9,
        pan: o.at ? heading({ position: ear(), quaternion: drone.q }, o.at)[0] * 0.6 : o.pan || 0,
      };
      this.cues.push(q);
      return { rate: q.rate, stop: () => (q.end = this.dir.t), move() {}, set() {}, vol() {} };
    };
    sfx.duck = () => {};
    this.start();
    this.mode('rec');
  },
  /** 片尾：星球名字、人口，加上和照片一樣的浮水印 */
  title(g: CanvasRenderingContext2D, W: number, H: number) {
    const p = univ.focus!,
      u = Math.min(W, H * 1.6) / 60,
      F = (s: string) => getComputedStyle(document.documentElement).getPropertyValue(s) || 'sans-serif',
      y = W > H ? H - (H - W / Sim.WIDE) / 2 - u * 3.4 : H - u * 9;
    drone.stamp(g, W, H);
    g.font = `${u * 3.4}px ${F('--head')}`;
    g.fillText(p.name, u * 1.7, y);
    g.font = `${u * 1.3}px ${F('--txt')}`;
    g.fillText(LOST(p), u * 1.7, y + u * 2);
  },
  canvas(W: number, H: number) {
    renderer.setDrawingBufferSize(W, H, 1);
    post.size(W, H, W, H);
  },
  bar(k: number) {
    $('#fbar').style.setProperty('--k', k.toFixed(3));
  },
  /** 畫好一格：疊上黑邊與字幕，交給編碼器 */
  shot() {
    const R = this.rec,
      o = this.out;
    if (!R || !o || this.wait) return;
    const { width: W, height: H } = o.c,
      g = o.g,
      D = this.dir,
      k = D.act === 'blast' ? sstep(FILM.blast.title, FILM.blast.title + 0.8, D.p) : 0;
    g.drawImage(renderer.domElement, 0, 0, W, H);
    if (o.wide) {
      const h = Math.round((H - W / Sim.WIDE) / 2);
      g.fillStyle = '#000';
      g.fillRect(0, 0, W, h);
      g.fillRect(0, H - h, W, h);
    }
    if (k) {
      g.globalAlpha = k;
      g.drawImage(o.mark, 0, 0);
      g.globalAlpha = 1;
    }
    R.add(o.c);
    const x = Math.min(1, D.t / D.length);
    this.bar(x);
    this.say(`正在做影片 ${Math.round(x * 100)}%`);
  },
  /** 全部畫完：等編碼器收尾、混音、裝檔 */
  async wrap() {
    const R = this.rec!;
    await new Promise(r => setTimeout(r)); // 最後一格還沒畫
    this.say('正在加上聲音…');
    try {
      const f = await R.finish(this.cues);
      if (this.rec !== R) return; // 中途取消了
      const t = new Date(),
        z = (n: number) => String(n).padStart(2, '0');
      this.file = {
        ...f,
        name: `worldkiln-${t.getFullYear()}${z(t.getMonth() + 1)}${z(t.getDate())}-${z(t.getHours())}${z(t.getMinutes())}${z(t.getSeconds())}.mp4`,
      };
      this.stopRec();
      $('#fok [data-f=share]').hidden = !navigator.canShare?.({ files: [this.pack()] });
      this.mode('done');
      this.save();
      if (!f.sound) this.say('影片存好了，但這個瀏覽器加不了聲音', 6);
    } catch {
      if (this.rec === R) this.retry();
    }
  },
  /** 編碼器中途出錯：換下一種格式再來；都不行就說清楚 */
  retry() {
    this.stopRec();
    this.record();
  },
  stopRec() {
    this.rec?.stop();
    this.rec = this.out = null;
    swarm.free = false;
    delete (sfx as any).play;
    delete (sfx as any).duck;
    document.body.classList.remove('filming');
    const s = this.size0;
    if (s) renderer.setDrawingBufferSize(s.x, s.y, s.r);
    this.size0 = null;
    resize();
  },
  pack() {
    const f = this.file!;
    return new File([f.blob], f.name, { type: 'video/mp4' });
  },
  save() {
    const f = this.file!,
      a = document.createElement('a');
    a.href = URL.createObjectURL(f.blob);
    a.download = f.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    this.say('影片已存到下載資料夾', 5);
  },
  share() {
    navigator.share({ files: [this.pack()] }).catch(() => {});
  },
};
const LOST = (p: Sim.Planet) => `${fmt(p.pop)}人，無一倖存`;
/** 耳朵的位置（渲染座標） */
const ear = () => new V3().copy(drone.at).sub(univ.focus!.pos).divideScalar(univ.focus!.R);
/** 雷射燒在地上的一下 */
const SPARK = {
  st: { r: 0.02 },
  base: 0,
  waves: [],
  light: { h: 0.15, c: [6, 3, 0.9], d: 0.3, f: 14 },
  fx: { sparks: 14, fire: 2, smoke: 1, v: 1, s: 0.7, glow: 0.12 },
  punch: [0.08, 0, 0],
} as unknown as HitSpec;

/* 演出用的靶場：打得到地面，但不扣血、不記統計、不改存檔。傷痕只補上熱度，坑本來就在 */
const stage: Partial<Record<keyof typeof port, PropertyDescriptor>> = {
  ok: { get: () => replay.live },
  free: { get: () => replay.live },
  planet: { get: () => true },
  flying: { get: () => false },
  stamp: { value: (n: Sim.P3, o: Sim.Crater) => scars.stamp(n, { ...o, depth: 0 }) },
  blast: { value: (n: Sim.P3, o: Sim.Crater) => scars.blast(n, { ...o, depth: 0 }, () => {}) },
  damage: { value: () => {} },
  bore: { value: (n: Sim.P3, r: number) => ({ n, r, d: 0, h: 1 }) },
  freeze: { value: (_: Sim.P3, r: number) => ({ r: 0.02, max: r }) },
  iced: { value: () => false },
  emit: { value: () => {} },
  later: { value: (t: number, f: () => void) => replay.later.push([t, f]) },
  dig: { value: () => {} },
  shatter: { value: () => {} },
  hit: {
    value(...a: Parameters<typeof strike>) {
      strike(...a);
      replay.dir.hit();
    },
  },
};

/** 把遊戲現在的樣子收起來 */
function stash(was: { time: number; fpv: boolean }) {
  const inv = _q.copy(camera.quaternion).invert(),
    s = ship.g,
    hid = [
      ...scene.children.filter(o => [foes, fort, exodus].some(m => Object.values(m as object).includes(o))),
      ...Pool.out, // 上一次爆炸還沒散的殘雲
    ].filter(o => o.visible),
    n = parts.n * 4,
    k = {
      ...was,
      time0: was.time,
      time: game.t,
      cam: { p: camera.position.clone(), q: camera.quaternion.clone(), up: camera.up.clone() },
      ship: {
        p: s.position.clone(),
        q: s.quaternion.clone(),
        rel: s.position.clone().sub(camera.position).applyQuaternion(inv),
        turn: inv.clone().multiply(s.quaternion),
        ch: ship.ch,
      },
      rot: world.rotation.clone(),
      ruin: ruinT.value,
      u: { crit: U.uCrit.value, frac: U.uFrac.value, heal: U.uHeal.value, cloud: U.uCloudRot.value },
      ring: { on: ring.visible, fade: ringU.uFade.value, s: ring.scale.x },
      body: body.scale.x,
      solid: phys.solid,
      parts: { n: parts.n, d: [parts.A, parts.B, parts.C].map(a => a.slice(0, n)), l: parts.L.slice(0, parts.n) },
      rocks: rocks.list.splice(0),
      entities: entities.splice(0),
      wells: wells.splice(0),
      swarm: swarm.keep(),
      foes: foes.list.splice(0),
      port: Object.getOwnPropertyDescriptors(port),
      hid,
    };
  for (const o of hid) o.visible = false;
  for (const [key, d] of Object.entries(stage))
    Object.defineProperty(port, key, { configurable: true, enumerable: true, ...d });
  return k;
}
/** 原樣放回去 */
function unstash(k: ReturnType<typeof stash>) {
  Object.defineProperties(port, k.port);
  camera.position.copy(k.cam.p);
  camera.quaternion.copy(k.cam.q);
  camera.up.copy(k.cam.up);
  camera.updateMatrixWorld(true);
  ship.hull.visible = ship.flame.visible = true;
  ship.g.position.copy(k.ship.p);
  ship.g.quaternion.copy(k.ship.q);
  ship.ch = k.ship.ch;
  ship.g.updateMatrixWorld(true);
  world.rotation.copy(k.rot);
  world.updateMatrixWorld(true);
  whole(false);
  k.swarm();
  phys.solid = k.solid;
  ruinT.value = k.ruin;
  U.uCrit.value = k.u.crit;
  U.uFrac.value = k.u.frac;
  U.uHeal.value = k.u.heal;
  U.uCloudRot.value = k.u.cloud;
  U.uTime.value = k.time;
  ring.visible = k.ring.on;
  ringU.uFade.value = k.ring.fade;
  ring.scale.setScalar(k.ring.s);
  body.scale.setScalar(k.body);
  parts.n = k.parts.n;
  [parts.A, parts.B, parts.C].forEach((a, i) => a.set(k.parts.d[i]));
  parts.L.set(k.parts.l);
  rocks.list.push(...k.rocks);
  entities.push(...k.entities);
  wells.push(...k.wells);
  foes.list.push(...k.foes);
  for (const o of k.hid) o.visible = true;
  cockpit.on = k.fpv;
  if (!k.time0) hud.time(0);
  else game.time = k.time0;
}
