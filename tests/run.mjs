// 分段的調度：每段開一個行程跑，慢的先排，畫面上只留一行統計與沒過的項目，完整輸出寫進 .cache/logs/分段.log。
// 跑過的結果依內容記在 .cache/passed.json：遊戲成品、那一段的測試程式、工具都沒變，才算「同一份」，npm run check 會直接沿用。
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { ROOT, DIST } from './harness.mjs';

const CACHE = path.join(ROOT, '.cache'), LOGS = path.join(CACHE, 'logs'), CI = !!process.env.CI;
const json = f => { try { return JSON.parse(fs.readFileSync(path.join(CACHE, f), 'utf8')); } catch { return {}; } };
// 只改自己那幾段：同時有另一個行程在跑也不會互相蓋掉
const patch = (f, o) => { const t = path.join(CACHE, `${f}.${process.pid}`); fs.writeFileSync(t, JSON.stringify({ ...json(f), ...o })); fs.renameSync(t, path.join(CACHE, f)); };
// 量每幀成本的那一段：旁邊有別的瀏覽器在搶處理器就不準，最後單獨跑
const SOLO = ['perf'];
// WK_SLOW=1：所有瀏覽器擠在第 1 個核心（2 就是第 2 個，可以分幾路同時跑），連畫圖都慢好幾倍（Linux）。在雲端容器裡就能找出「慢機器過不了」的檢查，不必等 GitHub 失敗
const SLOW = !!process.env.WK_SLOW;
const LONG = SLOW ? 1800 : CI ? 1200 : 600; // 一段最多幾秒
// 沒跑過的電腦用這些秒數排順序；跑過之後用自己的紀錄
const GUESS = { render: 480, core: 380, replay: 320, tuner: 300, save: 290, flight: 270, lean: 250, files: 250, photo: 240, backup: 220, pwa: 190, exodus: 190, universe: 170, fit: 170, collapse: 160, mend: 150, exotic: 130, touch: 130, wear: 125, foes: 125, helm: 115, fingers: 110, react: 105, wards: 105, course: 100, menu: 90, grip: 80, feel: 80, phone: 80, moon: 75, arc: 70 }; // GitHub 上量到的，用來分組
const secs = (n, t = json('times.json')) => t[n] || GUESS[n] || 60;

/** 同時開幾個瀏覽器：一個約用一個多核心與 1 GB 記憶體，最多三個 */
export const jobs = () => Math.max(1, Math.min(+process.env.WK_JOBS || 3, Math.floor(os.cpus().length * .75), Math.floor(os.totalmem() / 2.5e9)));

const files = d => (fs.existsSync(d) ? fs.readdirSync(d, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => path.join(e.parentPath, e.name)).sort() : []);
/** 每一段的內容雜湊。text 是 verify.mjs 全文、parts 是各段的函式：改了某一段的測試，只有那一段要重跑 */
export function keys(text, parts) {
  const h = crypto.createHash('sha256');
  for (const f of [...files(DIST), ...['sfx', 'models', 'music'].flatMap(d => files(path.join(ROOT, d))), ...['tests/harness.mjs', 'tests/bakes.mjs', 'tests/glb.mjs', 'tests/universe.json', 'tools/build.mjs', 'tools/slim-three.mjs', 'tools/model.mjs', 'package-lock.json'].map(f => path.join(ROOT, f))]) h.update(path.basename(f)).update(fs.readFileSync(f));
  const base = h.update(text.slice(0, text.indexOf('const PARTS'))).digest('hex');
  return Object.fromEntries(Object.entries(parts).map(([n, f]) => [n, crypto.createHash('sha256').update(base + f).digest('hex').slice(0, 24)]));
}
/** 內容相同、之前已經通過的分段 */
export const passed = keys => { const p = json('passed.json'); return Object.keys(keys).filter(n => p[n] === keys[n]); };

/* 在 GitHub 上：每一組跑完，把通過的分段與內容雜湊寫進成品的名字（ok--分段.雜湊--…）。之後不管哪條分支，內容一樣就不必再跑，
   所以分支上全部通過後推 main，幾分鐘就能上線。只認這個儲存庫自己的執行；別人的複本也能上傳同名的東西 */
const OK = (n, k) => `${n}.${k.slice(0, 16)}`;
export const stamp = (names, keys) => ['ok', ...passed(keys).filter(n => names.includes(n)).map(n => OK(n, keys[n]))].join('--');
export async function known(names, keys) {
  const { GITHUB_REPOSITORY: repo, GH_TOKEN: key } = process.env, seen = new Set();
  if (!repo || !key) return [];
  try {
    for (let i = 1; i < 6; i++) {
      const r = await fetch(`https://api.github.com/repos/${repo}/actions/artifacts?per_page=100&page=${i}`, { headers: { authorization: `Bearer ${key}`, accept: 'application/vnd.github+json' } });
      if (!r.ok) throw Error('HTTP ' + r.status);
      const { artifacts: L } = await r.json();
      for (const a of L) if (!a.expired && a.name.startsWith('ok--') && a.workflow_run?.repository_id === a.workflow_run?.head_repository_id) for (const x of a.name.split('--').slice(1)) seen.add(x);
      if (L.length < 100) break;
    }
  } catch (e) { console.error('查不到之前的結果，全部重跑：' + e.message); return []; }
  return names.filter(n => seen.has(OK(n, keys[n])));
}

/** 平均分成 n 組，讓每組時間差不多：先放最慢的，每次放進目前最輕的那組 */
export function shards(names, n) {
  const G = Array.from({ length: Math.min(n, names.length) }, () => ({ s: 0, L: [] })), slow = [...names].sort((a, b) => secs(b, {}) - secs(a, {}));
  for (const x of slow) { const g = G.reduce((a, b) => (b.s < a.s ? b : a)); g.s += secs(x, {}); g.L.push(x); }
  return G.map(g => g.L.join(' '));
}

/** 跑這些分段。times 是每段重複幾次，找偶發失敗用，每次亂數不同。回傳沒過的分段名稱 */
export async function run(file, names, keys = {}, times = 1) {
  const t0 = Date.now(), bad = [], sum = [0, 0], mem = json('times.json');
  fs.mkdirSync(LOGS, { recursive: true });
  const one = ([n, k]) => new Promise(done => {
    const t = Date.now(), log = path.join(LOGS, n + (k ? '-' + k : '') + '.log'), c = spawn(...(SLOW ? ['taskset', ['-c', String(process.env.WK_SLOW - 1), process.execPath, file, n]] : [process.execPath, [file, n]]), { env: { ...process.env, WK_DIST: DIST, WK_CHILD: '1' } });
    let o = '', rest = '';
    const add = d => { const L = (rest + d).split('\n'); rest = L.pop(); for (const l of L) o += `${((Date.now() - t) / 1000).toFixed(1).padStart(6)}  ${l}\n`; };
    c.stdout.setEncoding('utf8').on('data', add); c.stderr.setEncoding('utf8').on('data', add);
    // 有一段永遠不結束時（例如瀏覽器自己卡住），砍掉並算失敗，其他段才跑得完
    const stuck = setTimeout(() => { add(`\nFAIL  ${n} 跑了 ${LONG / 60} 分鐘還沒結束，已中止\n`); c.kill(); }, LONG * 1000);
    c.on('close', () => {
      clearTimeout(stuck);
      if (rest) add('\n');
      fs.writeFileSync(log, o);
      // 最後一行是「#通過,失敗 種子」。沒有這行代表中途整個掛掉，也算失敗
      const m = o.match(/#(\d+),(\d+) (\d+)\s*$/), p = m ? +m[1] : 0, f = m ? +m[2] : 1, s = (Date.now() - t) / 1000;
      sum[0] += p; sum[1] += f;
      console.log(`${f ? '✗' : '✓'} ${n.padEnd(9)}${p} 項通過${f ? `，${f} 項失敗` : ''}（${s.toFixed(0)} 秒）`);
      if (f) {
        bad.push(n);
        const L = o.split('\n').filter(l => /^\s*[\d.]+\s+FAIL/.test(l));
        for (const l of L.length ? L : o.trim().split('\n').slice(-8)) console.log('    ' + l.trim().slice(0, 400));
        console.log(`    完整輸出 ${path.relative(ROOT, log)}${m ? `；用同樣的亂數重來：WK_SEED=${m[3]} npm test -- ${n}` : ''}`);
      } else {
        patch('times.json', { [n]: Math.round(s) });
        if (keys[n] && times === 1 && !SLOW) patch('passed.json', { [n]: keys[n] });
      }
      if (CI) console.log(`::group::${n} 完整輸出\n${o}::endgroup::`);
      done();
    });
  });
  const many = L => L.flatMap(n => Array.from({ length: times }, (_, i) => [n, i])), q = many(names.filter(n => !SOLO.includes(n)).sort((a, b) => secs(b, mem) - secs(a, mem)));
  await Promise.all(Array.from({ length: jobs() }, async () => { while (q.length) await one(q.shift()); }));
  for (const n of many(names.filter(n => SOLO.includes(n)))) await one(n);
  const s = Math.round((Date.now() - t0) / 1000);
  console.log(`結果：${sum[0]} 通過，${sum[1]} 失敗（${names.length} 段${times > 1 ? ` × ${times} 次` : ''}，${s > 99 ? `${Math.floor(s / 60)} 分 ${s % 60} 秒` : s + ' 秒'}）`);
  return bad;
}
