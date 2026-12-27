// 烘焙快取：地表是用很重的著色器算出來的貼圖，軟體渲染的電腦每開一次遊戲要算好幾秒，而同一顆星球每次算出來都一模一樣。
// 第一次照常算，把像素存進 .cache/bakes/；之後著色器、參數、位置、瀏覽器版本完全相同時，直接放回同樣的像素。
// 只給不看 3D 畫面的分段用（harness.mjs 的 blind）；render、core、exotic 等看畫面的分段一律真的算。設 NOCACHE=1 全部真的算。
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const LIMIT = 1.5e9; // 資料夾的大小上限；滿了就不再存，照常真的算
export const URL_AT = '/__bake/';

/** 伺服器端：GET 拿、POST 存。沒有就回 204（回 404 會被當成網頁錯誤記下來） */
export function store(dir, version) {
  fs.mkdirSync(dir, { recursive: true });
  // 只算一次大小，之後自己加：同時開兩三個也只會超出一點點
  let size = fs.readdirSync(dir).reduce((n, f) => { try { return n + fs.statSync(path.join(dir, f)).size; } catch { return n; } }, 0);
  return (q, r) => {
    const f = path.join(dir, crypto.createHash('sha256').update(version + q.url).digest('hex').slice(0, 32));
    if (q.method === 'GET') {
      let b; try { b = fs.readFileSync(f); } catch { r.writeHead(204); return r.end(); }
      r.writeHead(200, { 'content-type': 'text/plain', 'content-encoding': 'gzip', 'cache-control': 'no-store' });
      return r.end(b);
    }
    const parts = [];
    q.on('data', d => parts.push(d)).on('end', () => {
      r.writeHead(204); r.end();
      if (size > LIMIT || fs.existsSync(f)) return;
      zlib.gzip(Buffer.concat(parts), { level: 1 }, (e, z) => {
        if (e) return;
        // 先寫到旁邊再改名：別的瀏覽器不會讀到寫一半的檔案
        const t = `${f}.${process.pid}`; size += z.length;
        try { fs.writeFileSync(t, z); fs.renameSync(t, f); } catch { fs.rmSync(t, { force: true }); }
      });
    });
  };
}

/** 頁面端：在遊戲載入前執行。只認地表（BAKE）與細節貼圖（uKind）兩種烘焙著色器：它們不讀任何貼圖，結果只由參數決定，其餘的繪圖完全不碰 */
export const BAKES = at => {
  const G = WebGL2RenderingContext.prototype, src = new WeakMap(), text = new WeakMap(), prog = new WeakMap(), locs = new WeakMap(), kind = new WeakMap();
  const wrap = (n, f) => { const o = G[n]; G[n] = function (...a) { return f.call(this, o, a); }; };
  let cur = null; window.bakes = { hit: 0, miss: 0 };
  wrap('shaderSource', function (o, a) { src.set(a[0], a[1]); return o.apply(this, a); });
  wrap('attachShader', function (o, a) { text.set(a[0], (text.get(a[0]) || '') + src.get(a[1])); return o.apply(this, a); });
  wrap('linkProgram', function (o, a) {
    const t = text.get(a[0]) || '';
    if (/#define BAKE 1\b|uniform float uKind;/.test(t)) prog.set(a[0], { t, u: {} });
    return o.apply(this, a);
  });
  wrap('getUniformLocation', function (o, a) { const l = o.apply(this, a), P = prog.get(a[0]); if (l && P) locs.set(l, { P, n: a[1] }); return l; });
  for (const n of Object.getOwnPropertyNames(G)) if (/^uniform(Matrix)?\d/.test(n)) wrap(n, function (o, a) { const l = a[0] && locs.get(a[0]); if (l) l.P.u[l.n] = [n, ...a.slice(1).map(v => (v?.length === undefined ? v : [...v]))]; return o.apply(this, a); });
  wrap('useProgram', function (o, a) { cur = a[0] ? prog.get(a[0]) : null; return o.apply(this, a); });
  wrap('bindTexture', function (o, a) { if (a[1]) kind.set(a[1], a[0]); return o.apply(this, a); });
  // 53 位元的字串雜湊兩份：同步就能算，不必等
  const h53 = (s, k) => { let a = 0xdeadbeef ^ k, b = 0x41c6ce57 ^ k; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); };
  const draw = function (o, a) {
    const P = cur, gl = this; if (!P) return o.apply(gl, a);
    const FB = gl.DRAW_FRAMEBUFFER, C = gl.COLOR_ATTACHMENT0, fp = k => gl.getFramebufferAttachmentParameter(FB, C, k);
    if (!gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING) || fp(gl.FRAMEBUFFER_ATTACHMENT_OBJECT_TYPE) !== gl.TEXTURE || fp(gl.FRAMEBUFFER_ATTACHMENT_COMPONENT_TYPE) !== gl.UNSIGNED_NORMALIZED || fp(gl.FRAMEBUFFER_ATTACHMENT_RED_SIZE) !== 8 || gl.isEnabled(gl.BLEND)) return o.apply(gl, a);
    const v = [...gl.getParameter(gl.VIEWPORT)], s = gl.isEnabled(gl.SCISSOR_TEST) ? [...gl.getParameter(gl.SCISSOR_BOX)] : v, [x, y, w, h] = s;
    const k = JSON.stringify([P.t, P.u, v, s]), url = at + h53(k, 1) + '-' + h53(k, 2), X = new XMLHttpRequest();
    let got = null;
    try { X.open('GET', url, false); X.overrideMimeType('text/plain; charset=x-user-defined'); X.send(); if (X.status === 200 && X.response.length === w * h * 4) got = X.response; } catch {}
    if (!got) {
      window.bakes.miss++; o.apply(gl, a);
      const pb = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING), rf = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING), b = new Uint8Array(w * h * 4);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING));
      read.call(gl, x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pb); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, rf);
      if (!gl.getError()) fetch(url, { method: 'POST', body: b }).catch(() => {});
      return;
    }
    window.bakes.hit++;
    const b = new Uint8Array(w * h * 4); for (let i = 0; i < b.length; i++) b[i] = got.charCodeAt(i);
    const tex = fp(gl.FRAMEBUFFER_ATTACHMENT_OBJECT_NAME), lv = fp(gl.FRAMEBUFFER_ATTACHMENT_TEXTURE_LEVEL), T = kind.get(tex), arr = T === gl.TEXTURE_2D_ARRAY, cube = T === gl.TEXTURE_CUBE_MAP;
    const was = gl.getParameter(cube ? gl.TEXTURE_BINDING_CUBE_MAP : arr ? gl.TEXTURE_BINDING_2D_ARRAY : gl.TEXTURE_BINDING_2D), ub = gl.getParameter(gl.PIXEL_UNPACK_BUFFER_BINDING);
    const K = [[gl.UNPACK_FLIP_Y_WEBGL, false], [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false], [gl.UNPACK_ALIGNMENT, 4], [gl.UNPACK_ROW_LENGTH, 0], [gl.UNPACK_SKIP_ROWS, 0], [gl.UNPACK_SKIP_PIXELS, 0], [gl.UNPACK_IMAGE_HEIGHT, 0], [gl.UNPACK_SKIP_IMAGES, 0]].map(([k, n]) => { const o = gl.getParameter(k); if (o !== n) gl.pixelStorei(k, n); return [k, o, n]; });
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null); gl.bindTexture(T, tex);
    if (arr) gl.texSubImage3D(T, lv, x, y, fp(gl.FRAMEBUFFER_ATTACHMENT_TEXTURE_LAYER), w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); else gl.texSubImage2D(cube ? fp(gl.FRAMEBUFFER_ATTACHMENT_TEXTURE_CUBE_MAP_FACE) : T, lv, x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b);
    gl.bindTexture(T, was); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, ub); for (const [k, o, n] of K) if (o !== n) gl.pixelStorei(k, o);
  };
  const read = G.readPixels; wrap('drawElements', draw); wrap('drawArrays', draw);
};
