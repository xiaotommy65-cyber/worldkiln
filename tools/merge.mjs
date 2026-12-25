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
// 上次的結果裡如果有手動改過、還沒 commit 的東西，不要蓋掉
if (fs.existsSync(DIR)) {
  const left = git(['status', '--porcelain']).stdout.split('\n').filter(l => l && !l.endsWith(' node_modules'));
  if (left.length) { console.error(`${DIR} 裡有還沒 commit 的改動，先處理再跑：\n${left.slice(0, 10).join('\n')}`); process.exit(1); }
  fs.rmSync(path.join(DIR, 'node_modules'), { force: true, recursive: !fs.lstatSync(path.join(DIR, 'node_modules'), { throwIfNoEntry: false })?.isSymbolicLink() });
  must(['worktree', 'remove', DIR], ROOT);
}
git(['worktree', 'prune'], ROOT);
must(['worktree', 'add', '--detach', DIR, 'origin/main'], ROOT);

const bad = [], done = [];
let fonts = false; // 字型是產生出來的：衝突不必人工解，全部合完再依最後的文字重產一次
for (const n of names) {
  const r = git(['merge', '--no-edit', '-m', `合併 ${n}`, `origin/${n}`]);
  if (r.status) {
    const files = must(['diff', '--name-only', '--diff-filter=U']).split('\n').filter(Boolean);
    if (files.length && files.every(f => f.startsWith('src/fonts/'))) {
      must(['checkout', '--ours', '--', ...files]);
      must(['add', '--', ...files]);
      must(['commit', '--no-edit']);
      console.log(`✓ ${n}：只有字型衝突，稍後重產`);
      fonts = true;
      done.push(n);
      continue;
    }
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
if (fonts) {
  const src = path.join(ROOT, '.cache', 'fonts'), r = spawnSync('python3', ['tools/bundle-fonts.py', ...(fs.existsSync(path.join(src, 'num.ttf')) ? [src] : [])], { cwd: DIR, encoding: 'utf8' });
  if (r.status !== 0) { console.log(`✗ 字型沒有重產（需要 pip install fonttools brotli）\n${(r.stderr || '').trim().split('\n').pop()}`); fail = true; }
  else if (git(['status', '--porcelain', '--', 'src/fonts']).stdout.trim()) { must(['add', 'src/fonts']); must(['commit', '-m', '字型依合併後的文字重產']); console.log('✓ 字型已重產'); }
}
for (const s of ['types', 'test:sim']) {
  const r = spawnSync('npm', ['run', '-s', s], { cwd: DIR, encoding: 'utf8', shell: process.platform === 'win32' });
  console.log(`${r.status ? '✗' : '✓'} ${s}${r.status ? '\n' + (r.stdout + r.stderr).trim() : ''}`);
  fail ||= !!r.status;
}
console.log(`合併結果在 ${DIR}；接著在那裡跑 npm run check -- --all`);
process.exit(fail ? 1 : 0);
