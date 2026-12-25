// 先試合併，不動目前的資料夾、不推送：npm run merge -- 分支一 分支二 …
// 從最新的 main 開始，照順序把每個分支合進 .cache/merge/，說出哪個分支在哪些檔案衝突，再跑型別與純邏輯，最後列出要跑的測試分段。
// 會衝突的分支跳過，繼續試下一個。結果留在 .cache/merge/（沒有名字的工作區），沒問題就在那裡跑 npm run check -- --all。
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { ROOT } from './build.mjs';

const DIR = path.join(ROOT, '.cache', 'merge'), names = process.argv.slice(2).map(b => b.replace(/^origin\//, ''));
if (!names.length) { console.error('用法：npm run merge -- 分支一 分支二 …'); process.exit(1); }
const git = (a, cwd = DIR) => spawnSync('git', a, { cwd, encoding: 'utf8' }), must = (a, cwd) => { const r = git(a, cwd); if (r.status) { console.error(r.stderr || r.stdout); process.exit(1); } return r.stdout.trim(); };
must(['fetch', 'origin', 'main', ...names], ROOT);
git(['worktree', 'remove', '--force', DIR], ROOT);
git(['worktree', 'prune'], ROOT);
must(['worktree', 'add', '--detach', DIR, 'origin/main'], ROOT);

const bad = [], done = [];
for (const n of names) {
  const r = git(['merge', '--no-edit', '-m', `合併 ${n}`, `origin/${n}`]);
  if (r.status) {
    const files = must(['diff', '--name-only', '--diff-filter=U']).split('\n').filter(Boolean);
    console.log(`✗ ${n}：${files.length ? '衝突 ' + files.join('、') : (r.stderr || r.stdout).trim()}`);
    git(['merge', '--abort']);
    bad.push(n);
  } else {
    console.log(`✓ ${n}：${/Already up to date/.test(r.stdout) ? 'main 已經有了' : must(['diff', '--shortstat', 'HEAD^1', 'HEAD'])}`);
    done.push(n);
  }
}
if (!done.length) process.exit(1);
// 套件沒變就借用現成的，省下重裝
const lock = d => fs.readFileSync(path.join(d, 'package-lock.json'), 'utf8');
if (lock(DIR) === lock(ROOT)) fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(DIR, 'node_modules'), 'junction');
else execFileSync('npm', ['ci'], { cwd: DIR, stdio: 'inherit', shell: process.platform === 'win32' });
let fail = bad.length > 0;
for (const s of ['types', 'test:sim']) {
  const r = spawnSync('npm', ['run', '-s', s], { cwd: DIR, encoding: 'utf8', shell: process.platform === 'win32' });
  console.log(`${r.status ? '✗' : '✓'} ${s}${r.status ? '\n' + (r.stdout + r.stderr).trim() : ''}`);
  fail ||= !!r.status;
}
console.log(`合併結果在 ${DIR}；接著在那裡跑 npm run check -- --all`);
process.exit(fail ? 1 : 0);
