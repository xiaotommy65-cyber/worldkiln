/* ───────────── 渲染器與後製 ───────────── */
import BAKE_FRAG from '../shaders/bake.frag';
import * as THREE from './three';
import { $, CALM, GFX, PI, TUNE, V3, typeOf } from './core';
import { FSQ_V, HUBS } from './glsl';
import { civOf, hubsOf } from '../sim/city';
import METER_FRAG from '../shaders/meter.frag';
import POST_FINAL_FRAG from '../shaders/post-final.frag';
import UPSCALE_FRAG from '../shaders/upscale.frag';

export const canvas = $('#view');
// 畫布只用來貼上最後的成品，不需要自己的深度
export const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false,
  depth: false,
  stencil: false,
  powerPreference: 'high-performance',
});
// 著色器第一次用到時，檢查編譯紀錄要停下來等顯示卡回話五次。玩家看不到那些紀錄，只在本機與自動測試時檢查
renderer.debug.checkShaderErrors = navigator.webdriver || /^(localhost|127\.|\[::1\]|$)/.test(location.hostname);
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.autoClear = false;
export const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)),
  quadScene = new THREE.Scene(),
  quadCam = new THREE.Camera();
quad.frustumCulled = false;
quadScene.add(quad);
// layer：畫進多層貼圖的第幾層。whole：整張都會蓋掉，先說舊的內容不要了，手機的顯示卡才不會先把它從記憶體搬回來
export const blit = (mat: any, rt: any, layer = 0, whole = false) => {
  quad.material = mat;
  renderer.setRenderTarget(rt, layer);
  if (whole) {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]);
  }
  renderer.render(quadScene, quadCam);
};
export const pass = (frag: string, uniforms: any, extra?: any) =>
  new THREE.ShaderMaterial({
    vertexShader: FSQ_V,
    fragmentShader: frag,
    uniforms,
    depthTest: false,
    depthWrite: false,
    ...extra,
  });

const bakeU = {
  uSeed: { value: new V3() },
  uTint: { value: new V3(1, 1, 1) },
  uVar: { value: 0 },
  tE: { value: null as any },
  uWear: { value: 0 },
  uCell: { value: 0.006 },
  uHub: { value: Array.from({ length: HUBS }, () => new THREE.Vector4(0, 0, 0, 0)) },
  uCiv: { value: new V3() },
  uToneA: { value: new V3() },
  uToneB: { value: new V3() },
};
// 每型星球的每一層各編一支：全部塞在同一支時，Windows 的驅動要編兩三分鐘，拆開只要一兩秒。
// 第 2 層（雲）只有海洋星、甲烷星、晨昏星與沒有雲的那幾種（都用荒岩星的）不同，其他型共用
const bakeMats: Record<string, any> = {};
export function bakeMat(t: any, k: any) {
  if (k === 2) t = t === 8 || t === 10 ? 3 : [3, 5, 9, 11].includes(t) ? t : 0;
  return (bakeMats[t + '.' + k] ||= pass(BAKE_FRAG, bakeU, { defines: { BAKE: 1, uType: t, uPass: k } }));
}
// 分條帶烘焙：s/n 指定第幾條，讓一張大貼圖分攤到多個影格
// er：沖刷算好的六面圖，沒有就畫原本的地形（遠方小小的行星都是這樣）
export function bake(rt: any, p: any, k: any, s = 0, n = 1, layer = 0, er: any = null) {
  const u = bakeU;
  u.tE.value = er;
  u.uWear.value = er ? 1 : 0;
  if (er) u.uCell.value = PI / 2 / er.image[0].image.width;
  u.uSeed.value.set(...(p.seed as [number, number, number]));
  u.uTint.value.set(...(p.tint as [number, number, number]));
  u.uVar.value = p.v;
  const G = civOf(p)?.ground;
  if (G) {
    const H = hubsOf(p);
    u.uHub.value.forEach((v, i) => (H[i] ? v.set(...H[i].n, H[i].r) : v.set(0, 0, 0, 0)));
    u.uCiv.value.set(G.sea, G.green, G.works);
    u.uToneA.value.set(...G.tone[0]);
    u.uToneB.value.set(...G.tone[1]);
  }
  const h = rt.height / n;
  rt.scissorTest = n > 1;
  rt.scissor.set(0, s * h, rt.width, h);
  blit(bakeMat(typeOf(p).surface, k), rt, layer);
  rt.scissorTest = false;
  renderer.setRenderTarget(null);
}
export const mapOpt = (mip = true) => ({
    depthBuffer: false,
    generateMipmaps: mip,
    minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping,
    anisotropy: GFX.aniso,
  }),
  mapRT = (w: any, h: any, mip = true) => new THREE.WebGLRenderTarget(w, h, mapOpt(mip) as any);

export const _mq = new THREE.Quaternion(),
  NOLOOK = { con: 1.04, sat: 1.06 };
const PHONE = matchMedia('(pointer:coarse)').matches;
export const post = new (class {
  declare rt: RT;
  /** 完整精度、不抗鋸齒的一張，實體用 4 位元組畫時特效疊在這裡。用到才會佔記憶體 */
  declare full: RT;
  /** 這一幀畫好的場景在哪一張，後製都從這裡讀 */
  declare pic: RT;
  declare copy: ShaderMat;
  declare mips: RT;
  declare down: ShaderMat;
  declare up: ShaderMat;
  declare comp: ShaderMat;
  declare ldr: RT;
  declare upx: ShaderMat;
  declare eye: RT;
  declare ei: number;
  declare meter: ShaderMat;
  declare pq: Quat;
  declare m3: M4;
  declare fresh: boolean;
  declare big: boolean;
  /** 合併抗鋸齒之前先丟掉深度，合併完再丟掉大圖。順序很重要：手機的顯示卡一開始合併，就會把還留著的東西全寫回記憶體。
      關掉只為了比較（lab.ts），畫面一樣 */
  toss = true;
  /** 手機：實體（星球、星空、機體）的色彩每點用 4 位元組畫，平常是 8。真手機每張省 5～6 毫秒，畫面差不到看得出來。
      特效一層層疊上去時誤差會累積（轟炸中最多差 22／255），所以特效一定畫在完整精度的 full 上，見 split。
      座艙時不能分兩段，整張改回完整精度；極致畫質也不用 */
  slim = PHONE && !GFX.real;
  /** 現在的 rt 是不是 4 位元組的 */
  thin = false;
  thinner(on: boolean) {
    this.thin = on;
    const r = this.rt as unknown as THREE.WebGLRenderTarget;
    r.dispose();
    r.texture.format = (on ? THREE.RGBFormat : THREE.RGBAFormat) as any;
    r.texture.type = on ? THREE.UnsignedInt101111Type : THREE.HalfFloatType;
  }
  // 上層接進來的：疊在世界前面的一層（座艙），以及記下畫到哪一步、花多少時間
  over: { k: number; ready: boolean; prep(cam: any): void; draw(): void; top(): void } = {
    k: 0,
    ready: false,
    prep() {},
    draw() {},
    top() {}, // 整張畫完之後，直接疊在畫布上（頭盔的線條）
  };
  /** 場景畫好之後、調色之前：景深（dof.ts） */
  lens: (cam: any) => void = () => {};
  mark: (name?: string) => void = () => {};
  /** 半透明又會疊很多層的特效（粒子、碎屑、特效帶）。有任何一個在場就分兩段畫，見 fold */
  soft: THREE.Mesh[] = [];
  /* 分兩段：實體用抗鋸齒畫，畫到特效之前先把抗鋸齒的大圖合併好，後面的特效直接疊在合併後的圖上。
     特效本來就沒有硬邊，不需要抗鋸齒；每疊一層少寫好幾倍的資料，猛轟時最貴的就是這裡。
     這是一個什麼都不畫的物件，排在特效前面，輪到它時換畫布，所以繪圖順序完全不變。 */
  fold = new THREE.Mesh(new THREE.BufferGeometry());
  folding = false;
  /** 0 不分段；1 有特效時才分；2 一定分（一鍵測試量成本用） */
  part = 1;
  split() {
    const gl = renderer.getContext() as WebGL2RenderingContext,
      { width: w, height: h } = this.rt,
      P = (renderer.properties as any).get(this.rt);
    this.rt.samples = 0; // 畫完整個場景才改回來，否則引擎最後會再合併一次，把特效蓋掉
    renderer.setRenderTarget(this.rt); // 引擎會接著往合併後的圖畫
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, P.__webglMultisampledFramebuffer);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, P.__webglFramebuffer);
    this.folding = true;
    if (!this.thin) return;
    // 實體是 4 位元組的：抄到完整精度的那張，深度也帶過去，特效從這裡開始疊
    renderer.setRenderTarget(this.full);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, P.__webglFramebuffer);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, (renderer.properties as any).get(this.full).__webglFramebuffer);
    this.copy.uniforms.t.value = this.rt.texture;
    blit(this.copy, this.full, 0, true);
    this.pic = this.full;
  }
  /** 把抗鋸齒的大圖合併成一般的圖 */
  merge() {
    const gl = renderer.getContext() as WebGL2RenderingContext,
      { width: w, height: h } = this.rt,
      P = (renderer.properties as any).get(this.rt),
      big = P.__webglMultisampledFramebuffer;
    gl.bindFramebuffer(gl.FRAMEBUFFER, big);
    if (this.toss) gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, P.__webglFramebuffer);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    if (this.toss) gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, big); // 引擎以為現在還綁著它
  }
  constructor() {
    this.fold.onBeforeRender = () => this.split();
    this.fold.renderOrder = 4.95;
    this.fold.frustumCulled = false;
    const hf = { type: THREE.HalfFloatType, depthBuffer: false };
    // 深度只在畫的當下有用，不必每幀把整張抄出來（手機顯示卡搬記憶體最貴）
    this.rt = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType,
      samples: GFX.msaa,
      resolveDepthBuffer: false,
    });
    this.pic = this.rt;
    this.full = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    this.copy = pass(
      'precision highp float;uniform sampler2D t;void main(){gl_FragColor=vec4(texelFetch(t,ivec2(gl_FragCoord.xy),0).rgb,1.);}',
      { t: { value: null } },
    );
    this.mips = [0, 1, 2, 3, 4, 5].map(() => new THREE.WebGLRenderTarget(4, 4, hf)) as any;
    this.down = pass(
      `precision highp float;varying vec2 vUv;uniform sampler2D t;uniform vec2 px;uniform float th;
   void main(){vec3 c=texture2D(t,vUv).rgb*4.;c+=texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv+vec2(-px.x,px.y)).rgb;c/=8.;
   if(th>0.){float l=max(c.r,max(c.g,c.b));c*=smoothstep(th*.55,th*1.6,l);c=min(c,vec3(14.));}gl_FragColor=vec4(c,1.);}`,
      { t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 0 } },
    );
    this.up = pass(
      `precision highp float;varying vec2 vUv;uniform sampler2D t;uniform vec2 px;uniform float k;
   void main(){vec3 c=texture2D(t,vUv).rgb*4.;for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){if(i==0&&j==0)continue;c+=texture2D(t,vUv+vec2(i,j)*px).rgb*(i==0||j==0?2.:1.);}gl_FragColor=vec4(c/16.*k,1.);}`,
      { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } },
      { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true },
    );
    this.comp = pass(POST_FINAL_FRAG, {
      t: { value: null },
      b: { value: null },
      uBloom: { value: 0.55 },
      uSharp: { value: 0.2 },
      uGrade: { value: new THREE.Vector2(1, 1) },
      uPx: { value: new THREE.Vector2() },
      uExpo: { value: 1 },
      tE: { value: null },
      uAd: { value: 1 },
      uOut: { value: 0 },
      uMB: { value: 0 },
      uMV: { value: new THREE.Matrix4() },
      uRush: { value: new THREE.Vector4() },
      uCA: { value: 0 },
      uAsp: { value: 1 },
      uTime: { value: 0 },
      uDim: { value: 1 },
      uHush: { value: new V3() }, // 蓄力時壓暗周圍：槍尖在畫面上的位置、強度
      uFlash: { value: new V3() },
      uInk: { value: new THREE.Vector4() }, // 黑白閃（ink.ts）：命中點在畫面上的位置、第幾格、亂數
      uCut: { value: new THREE.Vector4() }, // 次元斬（rift.ts）：線上一點在畫面上的位置、角度、兩邊錯開多少
      uGlass: { value: new V3() }, // 碎玻璃：演到幾成、多強、亂數
      uLens: { value: [0, 1, 2].map(() => new THREE.Vector4(0, 0, 1, 0)) },
      uPinch: { value: new THREE.Vector4(0, 0, 1, 0) },
      tDof: { value: null },
      uDof: { value: new THREE.Vector2() }, // 景深：多糊、1＝糊遠方 0＝糊機體
    });
    // 3D 用內部解析度畫，調色後放大到螢幕原生解析度。自動降解析度時只換這幾張圖，不動畫布，所以不會閃
    const ld = { depthBuffer: false };
    this.ldr = new THREE.WebGLRenderTarget(4, 4, ld);
    this.upx = pass(UPSCALE_FRAG, {
      t: { value: null },
      uSz: { value: new THREE.Vector2() },
      uPx: { value: new THREE.Vector2() },
      uTime: this.comp.uniforms.uTime,
    });
    // 自動曝光：1×1 的測光結果留在顯示卡裡，不必讀回來等它
    this.eye = [0, 1].map(
      () =>
        new THREE.WebGLRenderTarget(1, 1, { ...hf, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }),
    ) as any;
    this.ei = 0;
    this.meter = pass(METER_FRAG, { t: { value: null }, uPrev: { value: null }, uRate: { value: 1 } });
    this.pq = new THREE.Quaternion();
    this.m3 = new THREE.Matrix4();
    this.fresh = true;
  }
  // 鏡頭這一幀轉了多少：把畫面上每一點換算回上一幀的位置，差距就是要抹開的長度
  motion(cam: any, rd: number, rush: number) {
    const u = this.comp.uniforms,
      q = cam.quaternion,
      d = Math.abs(q.dot(this.pq)),
      on = GFX.blur && !CALM && (TUNE.blur as any) > 0 && !this.over.k && rd > 0 && d > 0.97;
    u.uMB.value = on && (d < 0.9999995 || rush > 0.02) ? (TUNE.blur as any) * Math.min(1, 0.0167 / rd) : 0;
    if (u.uMB.value) {
      const R = this.m3.makeRotationFromQuaternion(_mq.copy(this.pq).invert().multiply(q));
      u.uMV.value.copy(cam.projectionMatrix).multiply(R).multiply(cam.projectionMatrixInverse);
    }
    this.pq.copy(q);
  }
  // w、h 內部解析度；W、H 畫布
  size(w: number, h: number, W = w, _H = h) {
    this.big = W > w * 1.02;
    this.ldr.setSize(w, h);
    this.upx.uniforms.uPx.value.set(1 / w, 1 / h);
    this.upx.uniforms.uSz.value.set(w, h);
    this.rt.setSize(w, h);
    this.full.setSize(w, h);
    (this.mips as any).forEach((m: any, i: number) => m.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))));
    this.comp.uniforms.uAsp.value = w / h;
    this.comp.uniforms.uPx.value.set(1 / w, 1 / h);
  }
  render(scene: any, cam: any, rd = 0) {
    this.mark('場景');
    const x = renderer.extensions,
      own = this.rt.samples > 0 && !x.has('WEBGL_multisampled_render_to_texture'),
      slim = this.slim && own && !this.over.k && x.has('EXT_color_buffer_float');
    if (slim !== this.thin) this.thinner(slim);
    this.pic = this.rt;
    renderer.setRenderTarget(this.rt);
    renderer.clear();
    this.folding = false;
    this.fold.visible = own && !this.over.k && (this.part > 1 || (this.part > 0 && this.soft.some(m => m.visible)));
    if (this.fold.visible) this.fold.material = this.soft[0].material; // 借現成的材質，不必多編一支
    // Three.js 每畫一趟就把抗鋸齒的大圖整張合併一次。samples 暫時設 0 讓它不要做，全部畫完（座艙要三趟）再自己合併
    const samples = this.rt.samples;
    if (own) this.rt.samples = 0;
    if (this.over.k > 0) {
      this.over.prep(cam);
      renderer.render(scene, cam);
      this.over.draw();
    } else renderer.render(scene, cam);
    this.rt.samples = samples;
    if (this.folding) {
      // 特效也畫完了，深度不必寫回記憶體
      const gl = renderer.getContext() as WebGL2RenderingContext;
      gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]);
    } else if (own) this.merge();
    this.lens(cam);
    this.mark('光暈');
    let src = this.pic;
    const D = this.down.uniforms,
      U = this.up.uniforms;
    (this.mips as any).forEach((m: any, i: any) => {
      D.t.value = src.texture;
      D.px.value.set(1 / src.width, 1 / src.height);
      D.th.value = i ? 0 : 0.95;
      blit(this.down, m, 0, true);
      src = m;
    });
    for (let i = (this.mips as any).length - 1; i > 0; i--) {
      const s = (this.mips as any)[i];
      U.t.value = s.texture;
      U.px.value.set(1 / s.width, 1 / s.height);
      U.k.value = 0.82;
      blit(this.up, (this.mips as any)[i - 1]);
    }
    this.mark('調色與放大');
    const C = this.comp.uniforms;
    C.t.value = this.pic.texture;
    C.b.value = (this.mips as any)[0].texture;
    const M = this.meter.uniforms;
    M.t.value = this.pic.texture;
    M.uPrev.value = (this.eye as any)[this.ei].texture;
    M.uRate.value = this.fresh ? 1 : 1 - Math.exp(-rd * 1.5);
    this.fresh = false;
    this.ei = 1 - this.ei;
    blit(this.meter, (this.eye as any)[this.ei], 0, true);
    C.tE.value = (this.eye as any)[this.ei].texture;
    C.uAd.value = (TUNE.adapt as any) * (1 - 0.7 * this.over.k);
    C.uOut.value = this.big ? 1 : 0;
    if (!this.big) {
      blit(this.comp, null);
      this.over.top();
      return this.mark();
    }
    blit(this.comp, this.ldr, 0, true);
    this.upx.uniforms.t.value = this.ldr.texture;
    blit(this.upx, null);
    this.over.top();
    this.mark();
  }
})();

export const scene = new THREE.Scene(),
  camera = new THREE.PerspectiveCamera(38, 1, 0.05, 300),
  shakeCam = camera.clone(),
  /** 畫面實際上從哪裡看：平常就是 camera，武器鏡頭（shot.ts）演出時換成它的。算螢幕位置、面向鏡頭的東西用這個 */
  eye = { cam: camera };
scene.add(post.fold);
// 發光的東西都是同一種畫法：疊加、半透明、不擋住後面
const grey = (v: number) => {
  const t = new THREE.DataTexture(new Uint8Array([v, v, v, 255]), 1, 1);
  t.needsUpdate = true;
  return t as THREE.Texture;
};
/** 特效工廠烤好的兩張貼圖（vfx.ts 載入後換上），誰的著色器要用就直接共用這兩個 uniform */
export const fxTex = { flow: { value: grey(110) }, blast: { value: grey(130) } };
export const GLOW = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
// 放進場景：不做視野剔除（位置在著色器裡算，Three.js 判斷不準），order 大的後畫
export const setStage = (m: any, order = 0, hide = false) => {
  m.frustumCulled = false;
  m.renderOrder = order;
  m.visible = !hide;
  scene.add(m);
};
export const SUN = new V3(0.9, 0.36, 0.24).normalize();
export const orbit = new THREE.OrbitControls(camera, canvas);
Object.assign(orbit, {
  enablePan: false,
  enableDamping: true,
  dampingFactor: 0.07,
  rotateSpeed: 0.62,
  zoomSpeed: 0.8,
  minDistance: 1.7,
  maxDistance: 9,
});
orbit.mouseButtons = { LEFT: null as any, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
orbit.touches = { ONE: null as any, TWO: null as any }; // 觸控全部由 touch.ts 的 hand 處理，搖桿那根手指才不會被當成雙指縮放
/* 沿著球面的大圓移動 x（畫面右）、y（畫面上）弧度。畫面的「上」跟著一起走，所以每個方向都一樣快，
   越過兩極也不會卡住。離開軌道後由 level() 擺回北極朝上 */
const roamR = new V3();
export function roam(o: any, x: number, y: number) {
  const u = camera.up,
    n = roamR.copy(o).normalize();
  u.addScaledVector(n, -u.dot(n)).normalize();
  o.applyAxisAngle(u, x);
  const r = roamR.crossVectors(u, o).normalize();
  o.applyAxisAngle(r, -y);
  u.applyAxisAngle(r, -y);
  orbitUp();
}
export function level() {
  if (camera.up.y === 1) return;
  camera.up.set(0, 1, 0);
  orbitUp();
}
// OrbitControls 只在建立時讀一次 up，改了要自己同步
function orbitUp() {
  (orbit as any)._quat.setFromUnitVectors(camera.up, roamR.set(0, 1, 0));
  (orbit as any)._quatInverse.copy((orbit as any)._quat).invert();
}
