// 把 Three.js 打包進 index.html（只含遊戲用到的類別）。遊戲程式新增 THREE.xxx 或要升級版本時重跑：
//   npm install --no-save three@0.188.0 esbuild && node tools/bundle-three.mjs
import { build } from 'esbuild';
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), file = path.join(root, 'index.html');
const html = fs.readFileSync(file, 'utf8'), block = /<script id="three-bundle">[\s\S]*?<\/script>/;
if (!block.test(html)) throw new Error('index.html 裡找不到 three-bundle 區塊');
const names = [...new Set([...html.replace(block, '').matchAll(/\bTHREE\.([A-Za-z_]\w*)/g)].map(m => m[1]))].sort();
const { outputFiles: [out] } = await build({
  stdin: { contents: `export {${names.join(',')},REVISION} from 'three';export {OrbitControls} from 'three/addons/controls/OrbitControls.js';`, resolveDir: root },
  bundle: true, minify: true, format: 'iife', globalName: 'THREE', target: 'es2022', charset: 'utf8', legalComments: 'none', write: false, logLevel: 'warning', logOverride: { 'import-is-undefined': 'error' }
});
const js = '/*! three.js — MIT License — Copyright 2010-2026 Three.js Authors */\n' + out.text.trim().replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
fs.writeFileSync(file, html.replace(block, () => `<script id="three-bundle">${js}</script>`));
console.log(`已嵌入 ${names.length} 個 Three.js 名稱，${(js.length / 1024).toFixed(0)} KB`);
