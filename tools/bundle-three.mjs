// 把 Three.js 打包進 index.html（只含遊戲用到的類別）。遊戲程式新增 THREE.xxx 或要升級版本時重跑：
//   npm install --no-save three@0.188.0 esbuild && node tools/bundle-three.mjs
import { build } from 'esbuild'; import { build as pack } from './build.mjs'; import { slim } from './slim-three.mjs';
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), dir = path.join(root, 'src/js');
const code = fs.readdirSync(dir).map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
const names = [...new Set([...code.matchAll(/\bTHREE\.([A-Za-z_]\w*)/g)].map(m => m[1]))].sort();
const { outputFiles: [out] } = await build({
  stdin: { contents: `export {${names.join(',')},REVISION} from 'three';export {OrbitControls} from 'three/addons/controls/OrbitControls.js';`, resolveDir: root },
  bundle: true, minify: true, format: 'iife', globalName: 'THREE', target: 'es2022', charset: 'utf8', legalComments: 'none', write: false, logLevel: 'warning', logOverride: { 'import-is-undefined': 'error' }
});
const { js } = slim('/*! three.js — MIT License — Copyright 2010-2026 Three.js Authors */\n' + out.text.trim().replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--'));
fs.writeFileSync(path.join(root, 'src/vendor/three.js'), js);
fs.writeFileSync(path.join(root, 'index.html'), pack());
console.log(`已嵌入 ${names.length} 個 Three.js 名稱，${(js.length / 1024).toFixed(0)} KB`);
