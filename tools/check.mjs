// 改完程式只跑這個：npm run check
//   依改了哪些檔案，挑出受影響的分段來跑（對照表在 tests/affected.mjs）；內容沒變、之前通過過的直接沿用，所以失敗修好後再跑一次就只跑還沒過的。
//   npm run check -- --all   上線前的完整驗收：全部分段都要通過，一樣會沿用
//   npm run check -- --list  只說會跑哪些，不真的跑
// 比較的對象是和 origin/main 分開之後的所有改動，加上還沒 commit 的。
import path from 'node:path';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { ROOT } from './build.mjs';
import { affected } from '../tests/affected.mjs';

const has = k => process.argv.includes(k), win = process.platform === 'win32', t0 = Date.now(), VERIFY = path.join(ROOT, 'tests', 'verify.mjs');
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
const base = git('merge-base', 'HEAD', 'origin/main')[0];
// 改名的檔案新舊兩個名字都算；-z 之外的寫法會把中文檔名轉成代碼，所以關掉
const files = [...new Set([...git('-c', 'core.quotepath=off', 'diff', '--name-only', '--no-renames', base), ...git('-c', 'core.quotepath=off', 'ls-files', '--others', '--exclude-standard')])];

// 先跑幾秒的：格式、型別、純邏輯。沒過就不必開瀏覽器
if (!has('--list')) {
  const quick = [['格式', 'npx', ['prettier', '--check', 'src/{js,sim,data}/*.ts']], ['型別', 'npm', ['run', '-s', 'types']], ['純邏輯', 'node', ['tests/sim.mjs']]];
  const bad = (await Promise.all(quick.map(([n, c, a]) => new Promise(done => {
    let o = '';
    const p = spawn(c, a, { cwd: ROOT, shell: win });
    p.stdout.on('data', d => (o += d)); p.stderr.on('data', d => (o += d));
    p.on('close', s => { console.log(`${s ? '✗' : '✓'} ${n}`); if (s) console.log(o.split('\n').filter(l => l.trim() && !/^PASS/.test(l)).slice(0, 20).map(l => '    ' + l.slice(0, 300)).join('\n')); done(s); });
  })))).some(Boolean);
  if (bad) { console.log('先修好上面這些（格式用 npm run format），再跑瀏覽器測試'); process.exit(1); }
}

const all = JSON.parse(execFileSync(process.execPath, [VERIFY, '--list'], { encoding: 'utf8' }).trim().split('\n').pop());
let { parts, unknown } = affected(files, all);
if (unknown.length) console.log('沒登記在 tests/affected.mjs，所以跑全部：' + unknown.join('、'));
// 測試本身改了：只有內容和 main 不同的那幾段要跑
if (files.includes('tests/verify.mjs')) {
  const old = spawnSync('git', ['show', `${base}:tests/verify.mjs`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1e8 }).stdout, now = (await import('node:fs')).readFileSync(VERIFY, 'utf8');
  const cut = s => { const m = new Map(), L = s.split('\n'); let n = null; for (const l of L) { const k = l.match(/^  async (\w+)\(\)/); if (k) n = k[1]; else if (l === '};') n = null; if (n) m.set(n, (m.get(n) || '') + l + '\n'); } return m; }, a = cut(old), b = cut(now);
  parts = all.filter(n => parts.includes(n) || a.get(n) !== b.get(n));
}
if (has('--all')) parts = all;
console.log(files.length ? `改了 ${files.length} 個檔案，要跑 ${parts.length}／${all.length} 段${parts.length && parts.length < all.length ? '：' + parts.join(' ') : ''}` : '和 origin/main 相同');
if (has('--list') || !parts.length) process.exit(0);
const r = spawnSync(process.execPath, [VERIFY, ...parts], { cwd: ROOT, stdio: 'inherit', env: { ...process.env, WK_REUSE: '1' } });
if (!r.status) console.log(has('--all') ? `完整驗收通過（${git('rev-parse', '--short', 'HEAD')[0]}${git('status', '--porcelain').length ? '，含還沒 commit 的改動' : ''}），可以上線` : `受影響的都通過，共 ${Math.round((Date.now() - t0) / 1000)} 秒。上線前再跑 npm run check -- --all`);
process.exit(r.status ?? 1);
