/* ───────────── 開場引導 ─────────────
   邊玩邊學，一分多鐘學會開火、移動、轉視角、鎖定、擊落、飛往下一顆。做到了才前進，隨時可略過，設定裡可重看。
   - 畫面先清空，學到哪顆鍵才讓它出現（body 的 learn 與 l-步驟，樣式在 guide.css），學完一次全部亮起來。
   - 一次只說一句。該按哪裡由 #cue 直接圈在那顆鍵上，或用一個假的拇指示範怎麼推、怎麼拖；玩家一動手它就退開。
   - 敵機是練習用的兩架（foes.drill）：會飛、會被打，鎖定前不開火，也不算進正式的波次。
   加一步：STEPS 加一列。got() 每幀回傳做到幾成（0–1），到 1 就過關。 */
import { $, clamp } from './core';
import { game } from './state';
import { bus } from './bus';
import { camera } from './render';
import { store } from './store';
import { rig, univ } from './universe';
import { flight } from './flight';
import { foes } from './foes';
import { fort } from './fort';
import { tap } from './haptics';
import { hud } from './hud';
import { hitAt, input } from './input';
import { wave } from './keys';
import { latch } from './latch';
import { map } from './map';
import { hand } from './touch';
import { FAN, LOW, chime, sessionSet, sessionTake, ui } from './ui';

/** 三種操作方式各自的說法：手機（有搖桿）、滑鼠、沒有搖桿的平板。沒寫的就跳過那一步 */
interface Say {
  m: string;
  k: string;
  p?: string;
}
interface Step {
  id: string;
  name: string;
  say: Say | (() => Say);
  /** 圈在哪顆鍵上；how：hold 按住、tap 點一下、push 推、drag 拖曳畫面 */
  at?: string;
  how?: 'hold' | 'tap' | 'push' | 'drag';
  /** 練習用的敵機在不在場 */
  foe?: boolean;
  /** 不必在一顆完好的星球旁 */
  free?: boolean;
  begin?(): void;
  got(rd: number): number;
}
/** 這一步累積到多少 */
let sum = 0,
  was: any = null,
  kills = 0,
  there = false,
  far = 0;
const turned = () => {
  const a = was ? was.angleTo(camera.quaternion) : 0;
  was = camera.quaternion.clone();
  return a;
};
/** 練習機不在了就再派兩架 */
const spar = () => {
  if (foes.crew().length || !foes.allow()) return;
  foes.deploy({ jet: 2 }, 'militia');
};
const STEPS: Step[] = [
  {
    id: 'fire',
    name: '開火',
    say: {
      m: '按住右下的鍵，燒開地表',
      k: '在星球上<b>按住左鍵</b>，燒開地表',
      p: '用一根手指<b>按住星球</b>，燒開地表',
    },
    at: '#bFire',
    how: 'hold',
    begin() {
      if (game.weapon) hud.arm(0, true);
    },
    // 真的對著星球按才算，按在太空不算
    got: rd => (sum += input.down && hitAt(input.x, input.y) ? rd / 1.6 : 0),
  },
  {
    id: 'move',
    name: '移動',
    say: { m: '左手推搖桿，繞著星球飛', k: '按 <b>A</b> 或 <b>D</b>，繞著星球飛' },
    at: '#stick',
    how: 'push',
    got(rd) {
      const k = input.keys,
        v = Math.max(Math.hypot(flight.mv.x, flight.mv.y), k.a || k.d || k.arrowleft || k.arrowright ? 1 : 0);
      return (sum += (v > 0.2 ? v : 0) * (rd / 1.3));
    },
  },
  {
    id: 'look',
    name: '轉視角',
    say: { m: '在空白的地方拖曳', k: '<b>按住右鍵</b>拖曳', p: '<b>兩根手指</b>一起拖曳' },
    how: 'drag',
    begin() {
      was = null;
    },
    got() {
      const a = turned();
      if (input.look || hand.mode === 'look') sum += a / 0.45;
      return sum;
    },
  },
  {
    id: 'lock',
    name: '鎖定',
    say: { m: '敵機來了。點「鎖定」，鏡頭會咬住它', k: '敵機來了。按 <b>L</b>，鏡頭會咬住它' },
    at: '#pLock',
    how: 'tap',
    foe: true,
    begin: () => (kills = 0),
    // 沒鎖定就把兩批都打光的人，已經不需要這一步了
    got() {
      spar();
      return latch.o || kills > 3 ? 1 : 0;
    },
  },
  {
    id: 'kill',
    name: '擊落',
    say: {
      m: '按住開火。打掉一架會自動換下一架',
      k: '<b>按住左鍵</b>。打掉一架會自動換下一架',
      p: '用手指<b>按住敵機</b>',
    },
    at: '#bFire',
    how: 'hold',
    foe: true,
    begin: () => (kills = 0),
    // 打不中也不卡住：半分多鐘後就往下走
    got(rd) {
      if (kills < 2) spar();
      return (sum += rd / 35) >= 1 ? 1 : kills / 2;
    },
  },
  {
    id: 'fly',
    name: '飛往下一顆',
    say: () =>
      flight.goal
        ? { m: '途中拖曳，可以轉頭看風景', k: '<b>按住右鍵</b>拖曳，可以轉頭看風景' }
        : { m: '點「飛往」，自動飛過去', k: '<b>按住 Shift</b>，直飛過去', p: '點橘色的<b>躍遷</b>鍵' },
    at: '#pFar',
    how: 'tap',
    free: true,
    begin() {
      there = false;
      far = 0;
    },
    got() {
      if (there && univ.focus) return 1; // 等地表畫好，新的星球出現在眼前才算到
      const t = flight.goal ? flight.eta() : 0;
      far = Math.max(far, t);
      return t ? clamp(1 - t / far, 0, 0.98) : 0;
    },
  },
  {
    id: 'end',
    name: '接下來隨你',
    say: {
      m: '把星球打到 0%，它就會崩解。<br>滑動右下的轉輪換武器',
      k: '把星球打到 0%，它就會崩解。按 <b>B</b> 挑武器',
      p: '把星球打到 0%，它就會崩解',
    },
    free: true,
    begin: () => document.body.classList.remove('learn'),
    got: rd => (sum += rd / 7),
  },
];
/** 眼前沒有能練習的星球（重看時才會遇到） */
const AWAY: Say = {
  m: '這裡不適合練習。點「躍遷」，換一顆星球',
  k: '這裡不適合練習。按 <b>J</b>，換一顆星球',
};
const css = document.body.classList,
  coarse = matchMedia('(pointer:coarse)'),
  touchy = () => input.touch || coarse.matches;
export const guide = {
  /** 第幾步；-1＝沒在教 */
  i: -1,
  steps: STEPS,
  rest: 0, // 過關後停一拍，再說下一句
  gun: 0,
  away: false,
  bar: null as HTMLElement | null,
  text: '',
  cueT: 0,
  /** 練習機該不該在場 */
  get foe() {
    return this.i >= 0 && !!this.steps[this.i].foe && !this.away;
  },
  /** 進遊戲時問一次：只有真的第一次玩才自動開始 */
  meet() {
    const s = store.s;
    if (sessionTake('known')) s.guide = 1;
    if (!s.guide && !s.dead && !s.warps && !s.down) this.begin();
  },
  /** 清掉進度重來的人已經會玩了，重新載入後不必再教 */
  keep() {
    if (store.s.guide) sessionSet('known');
  },
  begin() {
    this.quit();
    this.gun = game.weapon;
    foes.drill = true;
    css.add('learn');
    $('#gs').innerHTML = STEPS.slice(0, -1)
      .filter(s => this.say(s))
      .map(s => `<i data-s="${s.id}"></i>`)
      .join('');
    this.go(0);
  },
  /** 用現在的操作方式怎麼說；空的代表這種裝置用不到這一步 */
  say(s: Step): string {
    const t = typeof s.say === 'function' ? s.say() : s.say;
    return (touchy() ? (FAN.matches ? t.m : t.p) : t.k) || '';
  },
  go(i: number) {
    while (STEPS[i] && !this.say(STEPS[i])) i++;
    const s = STEPS[i];
    if (!s) return this.done();
    this.i = i;
    this.rest = sum = 0;
    this.away = false;
    s.begin?.();
    css.remove('l-away');
    css.add('l-' + s.id);
    css.toggle('l-end', s.id === 'end');
    this.bar = document.querySelector(`#gs [data-s=${s.id}]`);
    if (foes.drill) foes.turns = s.id === 'kill' ? 1 : 0;
    const e = $('#guide');
    e.classList.remove('ok');
    e.hidden = false;
    this.text = '';
    this.show(s.name, this.say(s));
    this.cueT = 0;
  },
  /** 換一句話。同一句不重放動畫 */
  show(name: string, say: string) {
    if (this.text === say) return;
    this.text = say;
    $('#gn').textContent = name;
    $('#gt').innerHTML = say;
    // 重放淡入：用 animate 才不必逼瀏覽器當場重排
    for (const q of ['#gn', '#gt']) $(q).animate([{ opacity: 0 }, { opacity: 1 }], q === '#gn' ? 260 : 420);
  },
  /** 收起畫面，不記成看過 */
  quit() {
    this.i = -1;
    foes.drill = false;
    foes.turns = 3;
    css.remove('learn', 'l-away', ...STEPS.map(s => 'l-' + s.id));
    $('#guide').hidden = $('#cue').hidden = true;
  },
  /** 學完或略過 */
  done() {
    const on = this.i >= 0;
    this.quit();
    store.s.guide = 1;
    store.mark = '';
    if (on && this.gun && !game.weapon) hud.arm(this.gun, true); // 換回重看之前手上那把
    ui.pop(); // 途中拿到的成就，現在才一則一則給
  },
  /** 做到了：圈一下、響一聲，停一拍再往下 */
  pass(s: Step) {
    this.rest = s.id === 'end' ? 0.01 : 0.75;
    if (s.id === 'end') return;
    $('#guide').classList.add('ok');
    $('#cue').hidden = true;
    chime.cue('ui_confirm', 0.7, 1.1);
    tap(20);
    const b = s.at && $(s.at);
    if (b?.matches('.pk')) wave(b, '#f1f5f4');
  },
  tick(rd: number) {
    const s = STEPS[this.i];
    if (!s || ui.on || map.on || ui.title) return;
    if (this.rest > 0) {
      if ((this.rest -= rd) <= 0) this.go(this.i + 1);
      return;
    }
    // 重看時可能在殘骸、駐軍星球或深空：先請他換個地方，到了自己接著教
    const near = univ.focus && game.mode === 'play' && !(fort.held(univ.focus) && foes.on),
      busy = ['warp', 'dock'].includes(rig.mode),
      away = !s.free && !near && !busy;
    if (away !== this.away) {
      this.away = away;
      css.toggle('l-away', away);
      this.text = '';
    }
    this.show(away ? '換個地方' : s.name, away ? (FAN.matches ? AWAY.m : AWAY.k) : this.say(s));
    this.cue(s, rd);
    if (away || (busy && !s.free)) return;
    const k = clamp(s.got(rd), 0, 1);
    if (this.bar) this.bar.style.setProperty('--k', k.toFixed(3));
    if (k >= 1) this.pass(s);
  },
  /** 圈住該按的鍵。位置每半秒量一次就夠，手一動就退開 */
  cue(s: Step, rd: number) {
    const c = $('#cue');
    if ((this.cueT -= rd) > 0) return;
    this.cueT = 0.25;
    const using =
        s.how === 'hold'
          ? input.down
          : s.how === 'push'
            ? !!(flight.mv.x || flight.mv.y)
            : s.how === 'drag'
              ? hand.mode === 'look'
              : !!flight.goal,
      touch = touchy(),
      at = this.away ? '#bJump' : touch && !FAN.matches && s.id === 'fly' ? '#bJump' : s.at,
      how = this.away ? 'tap' : s.how;
    let x = innerWidth * (LOW.matches ? 0.64 : 0.5), // 橫向的左半邊是搖桿的地盤
      y = innerHeight * 0.52,
      d = 64;
    if (at) {
      const r = $(at).getBoundingClientRect();
      x = r.left + r.width / 2;
      y = r.top + r.height / 2;
      d = Math.min(r.width, 124);
    }
    const on = !!how && touch && !using && d > 0 && rig.mode !== 'warp';
    c.hidden = !on;
    if (!on) return;
    c.dataset.how = how;
    c.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    c.style.setProperty('--d', d.toFixed(0) + 'px');
  },
};
bus.on('foe.down', () => kills++);
bus.on('auto.end', e => (there ||= !e.belt));
bus.on('warp.end', () => (there = true));
