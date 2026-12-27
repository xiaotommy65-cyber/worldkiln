// 改了哪些檔案 → 要跑哪些分段。給 npm run check 用；也可以直接問：node tests/affected.mjs src/js/moon.ts …
// 加新檔案就在下面補一筆。沒登記的檔案不猜，一律跑全部（tests/sim.mjs 會提醒漏登記的）。
// 只寫「這個檔案壞掉時最可能抓到的分段」；上線前仍要跑一次 npm run check -- --all。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const ALL = '*';
const NONE = '';
const LOOK = 'render core exotic'; // 改到外觀一定要跑的三段
const js = {
  // 底層：誰都會用到，壞了到處都壞
  'core state space three main wire bus glsl range pool spring': ALL,
  render: LOOK + ' lean photo',
  wear: LOOK + ' wear lean photo universe',
  'planet scars': LOOK + ' weapons collapse lean mend',
  crew: 'save weapons collapse mend',
  gpu: 'core render lean mend',
  camwork: 'camera collapse replay universe wards flight course pulse',
  loop: 'camera core render photo flight tuner',
  fx: 'weapons feel lean render',
  // 宇宙與導航
  universe: 'camera universe seed course exotic wards lean save flight pulse',
  'course nav': 'course wards pulse universe fit',
  'map trace': 'universe course phone touch fit',
  belt: 'exotic space lean',
  drift: 'exotic space lean flight',
  comet: 'exotic lean photo course',
  tracks: 'wards lean render',
  // 機體
  'ship solid facet hull bones': 'camera ship mecha rack lean render models',
  'mecha armor armor-legs': 'mecha rack motion render lean',
  'motion moves': 'motion mecha rack foes lance',
  cockpit: 'helm flight mecha view lean',
  helm: 'helm flight lean fit',
  suit: 'helm menu',
  hush: 'hush fit helm guide phone',
  flight: 'flight pulse latch thumbs view gyro',
  latch: 'guide latch thumbs gyro',
  // 武器與敵人
  'shot dof': 'cine lance render lean',
  bones: 'mecha ship cine',
  weapons: 'weapons arsenal rack lean foes',
  arms: 'weapons arsenal rack foes lean',
  city: 'city render core save',
  crowd: 'weapons arsenal lean',
  swarm: 'collapse lean replay',
  'replay encode witness': 'replay camera',
  rack: 'rack arsenal weapons',
  'pike pike-spec lance-model lance plasma pillar vfx': 'lance rack mecha replay lean',
  'grapple tether': 'grapple weapons rack foes moon lean',
  rift: 'rift weapons rack foes moon lean',
  metal: 'fist files',
  'arcweb spark': 'arc weapons arsenal foes moon fort lean',
  fist: 'fist rack mecha foes moon fort lean',
  ink: 'collapse replay render',
  'sway hits': 'grip feel flight foes thumbs latch lean',
  blade: 'foes mecha lance',
  foes: 'foes fort latch lean moon',
  'flagship fort': 'fort foes lean',
  moon: 'moon universe lean save',
  react: 'react feel collapse',
  omens: 'react render',
  exodus: 'exodus react',
  'damage ruin shutter': 'camera collapse weapons arsenal foes save replay',
  // 聲音
  sound: 'files collapse music feel models',
  'music stream': 'music models files',
  'feel radio haptics': 'feel react fingers',
  // 操作與介面
  input: 'view flight latch weapons space thumbs fingers rack fit',
  target: 'space weapons lance grapple rift fist arc lean',
  touch: 'touch thumbs fingers phone latch',
  gyro: 'gyro photo',
  'keys forge': 'touch phone thumbs fingers lance menu',
  'hud gauge notices': 'hush guide touch phone menu weapons course fit',
  'ui bay kit armory back': 'menu touch phone arsenal course fit',
  patches: 'menu',
  guide: 'guide menu',
  lab: 'tuner menu',
  studio: 'lance menu',
  'tuner late': 'tuner photo menu mend',
  drone: 'photo gyro replay fit',
  'ground earth uproot': 'ground',
  // 存檔與素材
  store: 'save backup mend universe course menu',
  tally: 'save menu exodus foes',
  backup: 'backup save',
  'assets models gltf wkm files': 'models files pwa',
};
const sim = {
  'index math vec range bus units': ALL,
  arms: 'weapons arsenal rack foes',
  shots: 'weapons arsenal rack foes',
  'crater carve damage pack': 'weapons collapse arsenal save render',
  'planet-type events check': 'react seed collapse',
  foes: 'foes fort latch space',
  mark: 'space weapons grapple rift fist arc',
  fort: 'fort foes',
  erode: 'wear render',
  galaxy: 'seed universe exotic wards course',
  city: 'city render',
  size: 'seed universe weapons flight collapse wards save',
  landmark: 'seed exotic universe',
  light: 'render core helm foes',
  'glide pilot': 'flight pulse latch foes',
  gyro: 'gyro',
  drone: 'photo',
  link: 'photo',
  melee: 'foes lance mecha',
  grapple: 'grapple foes fort moon',
  'ground stride sprout day uproot': 'ground',
  rift: 'rift foes fort moon',
  fist: 'fist foes fort moon',
  arcweb: 'arc foes fort moon',
  mods: 'arsenal weapons',
  'moon moonskin': 'moon universe save',
  nav: 'course wards',
  comet: 'exotic course seed',
  nebula: 'exotic seed universe',
  'replay mp4': 'replay',
  radio: 'feel',
  'ruin crack': 'collapse replay',
  bend: 'exotic render',
  save: 'save backup mend',
  voyage: 'camera universe course wards',
  wards: 'wards seed course',
};
const data = {
  arms: 'weapons arsenal rack foes grapple rift',
  hits: 'weapons arsenal collapse grapple rift',
  mods: 'arsenal weapons',
  events: 'react',
  sizes: 'seed universe weapons wards save',
  planets: 'react seed render exotic',
  cities: 'city render',
  landmarks: 'seed exotic universe',
  nebulae: 'seed exotic universe',
  factions: 'foes fort',
  foes: 'foes fort latch',
  flagship: 'fort',
  models: 'models',
  tracks: 'music models',
  radio: 'feel',
  shots: 'photo replay camera',
  vfx: 'lance rack replay',
  cine: 'cine lance',
  ground: 'ground',
};
const shaders = {
  'lib-air lib-noise lib-ramp lib-sky lib-grain': LOOK + ' photo wards',
  'swarm': LOOK + ' collapse lean',
  dof: 'cine render',
  'comet lib-nebula lib-heaven': LOOK + ' photo',
  'lib-metal ship prop': LOOK + ' ship mecha models lean',
  'lib-worldlight': LOOK + ' ship mecha foes helm lean',
  'lib-plasma plasma': LOOK + ' lance lean',
  foe: LOOK + ' foes fort models',
  'clouds-real lib-volume lib-blast-clouds lib-ember halo blow': LOOK + ' photo',
  city: LOOK + ' city',
  'moon': LOOK + ' moon',
  'tracks far-planet': LOOK + ' wards',
  exodus: LOOK + ' exodus',
  'ground ground-field ground-grain ground-height ground-shade ground-sky ground-prop ground-dust ground-held ground-mat ground-cloud ground-imp lib-ground': 'ground',
  ruin: LOOK + ' collapse',
  cockpit: LOOK + ' flight helm',
  helm: 'helm',
  'accretion air-bake atmosphere bake blackhole clouds detail dwarf gate limb magnetar meter particle planet post-final puff pulsar ring sky-bake sky-detail sky stars sun-glow sun upscale': LOOK,
};
const table = new Map();
const add = (o, name) => { for (const [k, v] of Object.entries(o)) for (const f of k.split(' ')) for (const p of name(f)) table.set(p, v); };
add(js, f => [`src/js/${f}.ts`]);
add(sim, f => [`src/sim/${f}.ts`]);
add(data, f => [`src/data/${f}.ts`]);
add(shaders, f => ['frag', 'vert', 'glsl'].map(e => `src/shaders/${f}.${e}`));
// 其餘檔案：由上往下，先符合的算數
const RULES = [
  [/^src\/.*\.d\.ts$|^src\/sim\/tsconfig\.json$|^tsconfig\.json$/, NONE], // 只影響型別檢查
  [/^src\/[\w-]*phone[\w-]*\.css$/, 'hush phone touch thumbs menu fit'],
  [/^src\/guide\.css$/, 'guide feel'],
  [/^src\/.*\.css$/, 'hush touch phone menu weapons photo fit'],
  [/^src\/index\.html$/, 'touch phone menu weapons photo pwa files fit'],
  [/^src\/pwa\//, 'pwa'],
  [/^src\/scan\//, 'ground'],
  [/^src\/vfx\//, LOOK + ' lance rack replay pwa'],
  [/^src\/fonts\//, 'pwa files menu'],
  [/^sfx\//, 'files pwa'],
  [/^(models|music)\//, 'models pwa'],
  [/^tests\/universe\.json$/, 'seed'],
  [/^tests\/relief\.json$/, 'wear'],
  [/^tests\/glb\.mjs$|^tools\/model\.mjs$/, 'models'],
  [/^tests\/(affected|sim|run)\.mjs$/, NONE],
  [/^tools\/(build|slim-three)\.mjs$|^package(-lock)?\.json$|^tests\/(harness|bakes)\.mjs$/, ALL],
  [/^tools\/|\.md$|^\.|^start\./, NONE],
];

/** 一個檔案對應的分段名稱；沒登記回傳 null */
export function partsOf(file) {
  const v = table.get(file) ?? RULES.find(([re]) => re.test(file))?.[1];
  return v === undefined ? null : v.split(' ').filter(Boolean);
}
/** 一批檔案要跑的分段，照 all 的順序。verify.mjs 自己的改動由呼叫的人比對內容，這裡不管 */
export function affected(files, all) {
  const want = new Set(), unknown = [];
  for (const f of files) {
    if (f === 'tests/verify.mjs') continue;
    const p = partsOf(f);
    if (!p) unknown.push(f);
    for (const n of p || [ALL]) n === ALL ? all.forEach(x => want.add(x)) : want.add(n);
  }
  return { parts: all.filter(n => want.has(n)), unknown };
}
/** 對照表自己有沒有寫錯：每個原始檔都有登記、沒有多餘的檔案與打錯的分段。回傳問題清單 */
export function audit(all) {
  const bad = [], real = fs.readdirSync(path.join(ROOT, 'src'), { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => path.relative(ROOT, path.join(e.parentPath, e.name)).replaceAll('\\', '/')), have = new Set(real);
  for (const f of real) if (!partsOf(f)) bad.push(f + ' 沒登記');
  for (const f of table.keys()) if (f.startsWith('src/shaders/') ? !['frag', 'vert', 'glsl'].some(e => have.has(f.replace(/\w+$/, e))) : !have.has(f)) bad.push(f + ' 已經不在了');
  for (const v of [...table.values(), ...RULES.map(r => r[1])]) for (const n of v.split(' ')) if (n && n !== ALL && !all.includes(n)) bad.push('沒有這個分段：' + n);
  return [...new Set(bad)];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) for (const f of process.argv.slice(2)) console.log(f, '→', partsOf(f)?.join(' ') ?? '沒登記，跑全部');
