/* ───────────── 調整面板與效能測試 ───────────── */
import * as THREE from './three';
import { $, GFX, KNOBS, TAU, TUNE, V3, lerp, saveTune, tuneDiff } from './core';
import { game } from './state';
import { camera, canvas, post, renderer } from './render';
import { toLocal } from './fx';
import { rig, stars, univ } from './universe';
import { belt } from './belt';
import { WEAPONS } from './weapons';
import { mid, pick } from './input';
import { hud } from './hud';
import { pace, scale } from './loop';
import { gpu } from './gpu';
import { lab, probe } from './lab';

export const tuner = {
  init() {
    const box = $('#tk');
    let g = '';
    for (const [grp, id, name, , lo, hi] of KNOBS) {
      if (grp !== g) {
        g = grp as any;
        box.insertAdjacentHTML('beforeend', `<h3>${grp}</h3>`);
      }
      box.insertAdjacentHTML(
        'beforeend',
        `<label data-k="${id}"><span>${name}</span><output></output><input id="t-${id}" type="range" min="${lo}" max="${hi}" step=".05"></label>`,
      );
      $('#t-' + id).addEventListener('input', (e: any) => {
        TUNE[id] = +e.target.value;
        this.save();
      });
    }
    $('#tune').addEventListener('keydown', (e: any) => {
      const k = e.key.toLowerCase();
      if (k === 'escape' || k === 'p') this.open(false);
      e.stopPropagation();
    });
    $('#tx').onclick = () => this.open(false);
    $('#tcopy').onclick = () => this.copy('星窯設定 ' + JSON.stringify(tuneDiff()), '設定');
    $('#treset').onclick = () => {
      for (const k of KNOBS) TUNE[k[1]] = k[3];
      this.save();
      this.say('已還原成預設值');
    };
    $('#tbench').onclick = () => bench.run();
    this.show();
  },
  open(on = $('#tune').hidden) {
    $('#tune').hidden = !on;
    if (!on) canvas.focus?.();
  },
  save() {
    saveTune();
    this.show();
  },
  show() {
    for (const k of KNOBS) {
      const l = $(`[data-k="${k[1]}"]`);
      l.className = TUNE[k[1]] !== k[3] ? 'mod' : '';
      l.querySelector('output').textContent = (TUNE[k[1]] as any).toFixed(2) + '×';
      l.querySelector('input').value = TUNE[k[1]];
    }
    $('#bTune').setAttribute('aria-pressed', Object.keys(tuneDiff()).length > 0);
  },
  say(s: string) {
    $('#tmsg').textContent = s;
  },
  copy(s: string, what: string) {
    const o = $('#tout');
    o.hidden = false;
    o.value = s;
    const no = () => {
      o.focus();
      o.select();
      this.say(`瀏覽器不允許自動複製，請手動複製下面的${what}`);
    };
    try {
      navigator.clipboard.writeText(s).then(() => this.say(`${what}已複製，可以直接貼給 Claude`), no);
    } catch {
      no();
    }
  },
};
// 固定流程：靜止 5 秒 → 介面 2 秒（3D 停著不畫，只看瀏覽器自己要花多少）→ 顯示卡實測 → 快速縮放 4 秒 → 轟炸 9 秒，最後特效還在時實測 → 躍遷到下一顆行星 → 抵達後 2 秒 → 低空 5 秒 → 小行星帶 5 秒 → 換到隔壁恆星系 → 飛回來。低空之後也實測一次。
// 記錄每一幀的實際間隔、繪圖指令數，以及換星系前後的著色器、模型與貼圖數量
export const bench = {
  report: undefined as any,
  prep: 0,
  /** 上一幀停下來等顯示卡的時間，見 gpu.watch */
  wait: '',
  was: '',
  play: 0,
  mem: undefined as any,
  z0: undefined as any,
  home: undefined as any,
  s0: undefined as any,
  cpu: undefined as any,
  n: undefined as any,
  all: undefined as any,
  t: undefined as any,
  ph: undefined as any,
  f: undefined as any,
  on: false,
  /** 這段時間 3D 不畫，畫面停在上一張 */
  bare: false,
  /** 設定裡的「測試這台裝置」：著色器備好、畫面穩定後自動開始 */
  async auto(warm: Promise<unknown>) {
    await lab.open();
    warm.catch(() => {});
    // 著色器還在編的時候量，數字會偏慢。第一次開可能要編一兩分鐘，之後瀏覽器會記住
    const t0 = performance.now();
    for (let i = 0; i < 240 && !gpu.full; i++) {
      lab.say(
        `正在準備著色器（${renderer.info.programs!.length} 支，${Math.round(i / 2)} 秒）。第一次會比較久，請不要切到別的程式。`,
      );
      await new Promise(r => setTimeout(r, 500));
    }
    this.prep = (performance.now() - t0) / 1000;
    await new Promise(r => setTimeout(r, 2000));
    this.run();
    if (!this.on) lab.done('', $('#tmsg').textContent!);
  },
  run() {
    if (this.on) return;
    if (rig.mode !== 'orbit' || game.mode !== 'play' || game.integrity < 60)
      return tuner.say('請先環繞一顆完整度 60% 以上的星球');
    hud.time(1);
    gpu.time(true);
    gpu.watch(true);
    this.wait = this.was = '';
    this.on = true;
    this.f = [];
    this.ph = '靜止';
    this.t = this.all = this.n = this.cpu = 0;
    this.s0 = scale;
    this.home = univ.star;
    this.z0 = camera.position.length();
    this.mem = this.stock();
    this.play = 0;
    probe.out = [];
    renderer.info.autoReset = false; // 整幀一起數，平常每畫一趟就歸零
    renderer.info.reset();
    $('#tbench').disabled = true;
    tuner.say('測試中，請不要操作或切換分頁…');
  },
  js(F: any[], p: string) {
    const a = F.filter(f => f[0] === p);
    return a.reduce((n, f) => n + f[2], 0) / a.length;
  },
  stock() {
    const { memory: m, programs: p } = renderer.info;
    return { geo: m.geometries, tex: m.textures, prog: p!.length };
  },
  next(p: string) {
    this.ph = p;
    this.t = 0;
  },
  tick(ms: number, cpu: number) {
    if (!this.on) return;
    const c = this.cpu;
    this.cpu = cpu;
    lab.tick(this.all, this.ph);
    if (document.hidden) return this.end('分頁被切到背景，測試已取消');
    // 第一幀的時間從按下按鈕之前算起，報告也不收它；慢機器可能一幀就好幾秒，算進去「靜止」會整段消失
    if (this.f.length) this.t += ms / 1000;
    this.all += ms / 1000;
    const W = this.wait;
    this.wait = gpu.waits();
    // 實測的最後一次會算進下一幀，那不是卡頓，記在實測頭上
    const ph = this.was.endsWith('實測') ? this.was : this.ph;
    this.was = this.ph;
    this.f.push([ph, ms, c, this.all, renderer.info.render.calls, renderer.info.programs!.length, W]);
    renderer.info.reset();
    if (!this.ph.endsWith('實測')) this.play += ms / 1000; // 慢的機器光是實測就要好幾分鐘，不算進時限
    if (this.play > 240) return this.end('測試超時，已取消');
    if (this.ph === '靜止') {
      if (this.t > 5) {
        this.bare = true;
        this.next('介面');
      }
    } else if (this.ph === '介面') {
      if (this.t > 2) {
        this.bare = false;
        probe.start('軌道');
        this.next('實測');
      }
    } else if (this.ph.endsWith('實測')) {
      if (!probe.step()) return;
      if (this.ph === '實測') return this.next('縮放');
      if (this.ph === '轟炸實測') {
        const L = univ.planets;
        univ.aim(L[(L.indexOf(univ.focus) + 1) % L.length]);
        univ.jump();
        return this.next('躍遷');
      }
      this.belt();
    } else if (this.ph === '縮放') {
      // 一秒一趟，從遠處衝到貼近再拉開
      camera.position.setLength(lerp(1.35, 5.5, 0.5 + 0.5 * Math.cos(this.t * TAU)));
      if (this.t > 4) {
        camera.position.setLength(this.z0);
        this.next('轟炸');
      }
    } else if (this.ph === '轟炸') {
      if (this.t > this.n * 0.8 && this.n < 11) {
        const w = [1, 2, 1, 3, 2, 4, 1, 2, 3, 1, 2][this.n],
          a = this.n * 2.4,
          [x, y] = mid(),
          h = pick(x + Math.cos(a) * innerHeight * 0.2, y + Math.sin(a) * innerHeight * 0.2);
        this.n++;
        if (h && game.mode === 'play') WEAPONS[w].fire!(toLocal(h));
      }
      if (this.t > 9) {
        probe.start('轟炸');
        this.next('轟炸實測');
      }
    } else if (this.ph === '躍遷') {
      if (rig.mode === 'orbit') this.next('抵達');
    } else if (this.ph === '抵達') {
      if (this.t > 2) {
        this.skim();
        this.next('低空');
      }
    } else if (this.ph === '低空') {
      if (this.t > 5) {
        probe.start('低空');
        this.next('低空實測');
      }
    } else if (this.ph === '小行星帶') {
      if (this.t > 5) this.away();
    } else if (rig.mode === 'orbit' && this.t > 1) {
      if (this.ph === '回程') return this.end();
      univ.aim(this.home);
      univ.jump();
      this.next('回程');
    }
  },
  belt() {
    const b = belt.def;
    if (!b) return this.away();
    this.drift(b);
    this.next('小行星帶');
  },
  // 飛進小行星帶最密的地方，順著帶子往前
  drift(b: any) {
    if (univ.focus) univ.undock();
    univ.dropFocus();
    const a = belt.ang + 0.6;
    rig.pos.set(Math.cos(a) * b.R, 0.1 * b.h, -Math.sin(a) * b.R);
    camera.position.set(0, 0, 0);
    camera.up.set(0, 1, 0);
    camera.lookAt(new V3(Math.sin(a), 0.04, Math.cos(a)));
    rig.thr = 0.35;
  },
  away() {
    univ.aim(stars.near(univ.gal, 1)[0].s);
    univ.jump();
    this.next('換星系');
  },
  // 低空：從離地一成多的高度往前飛，這是畫面最重的情況
  skim() {
    univ.undock();
    const P = univ.near?.p;
    if (!P) return;
    const n = camera.position.clone().normalize(),
      t = new V3(0, 1, 0).cross(n).normalize();
    rig.pos.copy(P.pos).addScaledVector(n, P.R * 1.13);
    camera.position.set(0, 0, 0);
    camera.up.copy(n);
    camera.lookAt(t.addScaledVector(n, -0.2));
    camera.up.set(0, 1, 0);
    rig.thr = 0.35;
  },
  end(err?: any) {
    this.on = this.bare = false;
    renderer.info.autoReset = true;
    $('#tbench').disabled = false;
    const G = gpu.time(false);
    gpu.watch(false);
    if (err) {
      lab.done('', err + '。按「結束」回到遊戲後可以再試一次。');
      return tuner.say(err);
    }
    const F = this.f.slice(1).filter((f: any) => !f[0].endsWith('實測')),
      gl = renderer.getContext(),
      x = gl.getExtension('WEBGL_debug_renderer_info'),
      s = renderer.getDrawingBufferSize(new THREE.Vector2()),
      r = post.rt,
      out = [
        '星窯效能報告',
        `顯示卡：${gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)}`,
        `瀏覽器：${navigator.userAgent}`,
        `裝置：${navigator.hardwareConcurrency || '?'} 核心，記憶體 ${(navigator as any).deviceMemory || '?'} GB 以上，螢幕 ${innerWidth}×${innerHeight}（${devicePixelRatio} 倍）`,
        `解析度：內部 ${r.width}×${r.height}，螢幕 ${s.x}×${s.y}，畫質${GFX.name}，倍率 ${this.s0.toFixed(2)} → ${scale.toFixed(2)}`,
        `流暢度：螢幕每秒更新 ${pace.hz} 次，目標 ${Math.round(pace.goal())}（設定「${{ auto: '跟著螢幕', 60: '約 60', 30: '約 30' }[pace.pref]}」${pace.lock ? '，撐不住已自動降低' : ''}）`,
      ];
    for (const p of ['靜止', '介面', '縮放', '轟炸', '躍遷', '抵達', '低空', '小行星帶', '換星系', '回程']) {
      const a = F.filter((f: string[]) => f[0] === p)
        .map((f: any) => f[1])
        .sort((a: number, b: number) => a - b);
      if (a.length)
        out.push(
          `${p}：平均 ${((1000 * a.length) / a.reduce((x: any, y: any) => x + y)).toFixed(0)} FPS，最慢 1% ${a[Math.min(a.length - 1, (a.length * 0.99) | 0)].toFixed(0)} ms，最慢一幀 ${a[a.length - 1].toFixed(0)} ms，超過 50 ms 共 ${a.filter((v: number) => v > 50).length} 次，程式平均 ${this.js(F, p).toFixed(1)} ms`,
        );
    }
    const w = F.filter((f: number[]) => f[1] > 50)
      .sort((a: number[], b: number[]) => b[1] - a[1])
      .slice(0, 6);
    out.push(
      w.length
        ? '最大的卡頓：' +
            w
              .map(
                (f: number[]) =>
                  `${f[0]} ${f[3].toFixed(1)} 秒處 ${f[1].toFixed(0)} ms（程式 ${f[2].toFixed(0)} ms${f[6]}）`,
              )
              .join('；')
        : '沒有超過 50 ms 的卡頓',
    );
    out.push(
      G && Object.keys(G).length
        ? '顯示卡耗時：' +
            Object.entries(G)
              .map(([n, v]: [string, any]) => `${n} 平均 ${(v[0] / v[1]).toFixed(1)} ms（最高 ${v[2].toFixed(1)}）`)
              .join('；')
        : '顯示卡耗時：這個瀏覽器不開放測量',
    );
    out.push(...probe.lines());
    const m = this.mem,
      e = this.stock(),
      t = F.filter((f: string[]) => f[0] === '換星系' || f[0] === '回程');
    out.push(
      `繪圖指令：每幀最多 ${Math.max(...F.map((f: any) => f[4]))} 道，平均 ${(F.reduce((a: any, f: any) => a + f[4], 0) / F.filter((f: any) => f[4]).length).toFixed(0)} 道`,
      `換星系時新增的著色器：${t.length ? t[t.length - 1][5] - t[0][5] : 0} 支`,
      `著色器準備：${gpu.side ? '背景編譯' : '不支援背景編譯，趁空檔一支一支編'}，${gpu.full ? '測試前已全部備好' : '測試時還沒備好'}（等了 ${this.prep.toFixed(0)} 秒）`,
      `模型 ${m.geo} → ${e.geo}，貼圖 ${m.tex} → ${e.tex}`,
    );
    const d = tuneDiff();
    if (Object.keys(d).length) out.push('調整值：' + JSON.stringify(d));
    this.report = out.join('\n');
    if (lab.el) {
      const lim = 1350 / pace.goal(),
        G3 = F.filter((f: any) => f[0] !== '介面'),
        k = Math.round((100 * G3.filter((f: any) => f[1] < lim).length) / G3.length);
      lab.done(
        this.report,
        `${k >= 97 ? '跑得很順' : k >= 85 ? '大致順，偶爾會頓' : '這台有點吃力'}：${k}% 的畫面趕得上每秒 ${Math.round(pace.goal())} 張。按「複製報告」貼給 Claude。`,
      );
      return;
    }
    $('#tune').hidden = false;
    tuner.copy(this.report, '報告');
  },
};
tuner.init();
