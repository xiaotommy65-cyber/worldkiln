/* ───────────── 星球材質 ───────────── */
const NW = 8,
  NL = 6,
  vec4s = n => Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 0)); // w 預設是 1，會被當成啟用中
const texA = mapRT(2048, 1024),
  texB = mapRT(2048, 1024),
  texC = mapRT(2048, 1024);
// 近看地表用的細節貼圖：開機時烤四張（丘陵、稜線、街區、晶面），依星球型態擇一；分三種尺度重複貼，越飛越低都還有東西看
const detail = {
  rt: [0, 1, 2, 3].map(
    () =>
      new THREE.WebGLRenderTarget(512, 512, {
        depthBuffer: false,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter,
        wrapS: THREE.RepeatWrapping,
        wrapT: THREE.RepeatWrapping,
      }),
  ),
  m: pass(`/*@glsl detail.frag*/`, { uKind: { value: 0 } }),
  bake() {
    this.rt.forEach((r, i) => {
      this.m.uniforms.uKind.value = i;
      blit(this.m, r);
    });
    renderer.setRenderTarget(null);
  },
  pick(tex) {
    U.tG.value = this.rt[tex].texture;
  },
};
const scars = new ScarField();
const U = {
  tA: { value: texA.texture },
  tB: { value: texB.texture },
  tC: { value: texC.texture },
  tG: { value: detail.rt[0].texture },
  tAir: { value: null },
  tD: { value: scars.scar.t },
  tH: { value: scars.heat.t },
  uSun: { value: SUN.clone() },
  uCam: { value: new V3() },
  uAtm: { value: new V3() },
  uCity: { value: new V3() },
  uTime: { value: 0 },
  uCloudRot: { value: 0 },
  uFrac: { value: 0 },
  uCrit: { value: 0 },
  uHeal: { value: 2 },
  uLava: { value: 0 },
  uCloud: { value: 1 },
  uIce: { value: 0 },
  uWA: { value: vec4s(NW) },
  uWB: { value: vec4s(NW) },
  uLA: { value: vec4s(NL) },
  uLB: { value: Array.from({ length: NL }, () => new V3()) },
  uBH: { value: vec4s(3) },
  uBore: { value: vec4s(8) },
  uBoreD: { value: Array.from({ length: 8 }, () => new THREE.Vector2()) },
  uFz: { value: vec4s(6) },
  uSunC: { value: new V3(1, 1, 1) },
  uAir: { value: 1 },
  uDet: { value: 0.5 },
  uRing: { value: 0 },
  uLook: { value: new THREE.Vector4(1, 1, 1, 0) },
  uAny: { value: new THREE.Vector4() },
};
const UNI = `uniform sampler2D tA,tB,tC,tD,tH,tG,tAir;uniform vec3 uSun,uCam,uAtm,uCity,uSunC;uniform float uTime,uCloudRot,uFrac,uCrit,uHeal,uLava,uCloud,uIce,uAir,uRing;uniform vec4 uLook;uniform ivec4 uAny;
uniform vec4 uWA[${NW}],uWB[${NW}],uLA[${NL}],uBH[3],uBore[8],uFz[6];uniform vec2 uBoreD[8];uniform vec3 uLB[${NL}];
vec2 fy(vec2 u){return vec2(u.x,1.-u.y);}`;
// 三平面投影取細節貼圖：回傳高度與世界方向的坡度，沒有接縫也沒有極點。幾乎看不到的方向直接不取樣，平均只取一到兩次；
// 模糊層級自己算（長短軸取中間值），不靠昂貴的非等向取樣
const TRI = `vec4 tri(vec3 p,vec3 q,float f,out float m){vec3 w=p*p;w*=w;w*=w;w/=w.x+w.y+w.z;w=max(w-.05,0.);w/=w.x+w.y+w.z;q*=f;vec3 dx=dFdx(q),dy=dFdy(q);float l=max(.25*log2(max(dot(dx,dx)*dot(dy,dy),1e-24))+9.2,0.);vec4 a=vec4(.5),b=a,c=a;
 if(w.x>0.)a=textureLod(tG,q.yz,l);if(w.y>0.)b=textureLod(tG,q.zx+.37,l);if(w.z>0.)c=textureLod(tG,q.xy+.71,l);m=a.a*w.x+b.a*w.y+c.a*w.z;
 vec2 x=(a.gb-.5)*w.x,y=(b.gb-.5)*w.y,z=(c.gb-.5)*w.z;return vec4(vec3(y.y+z.x,x.x+z.y,x.y+y.x)*20.,a.r*w.x+b.r*w.y+c.r*w.z);}`;
const AIR = `/*@glsl lib-air.glsl*/`;
// 大氣查表：星球的空氣顏色或破損程度改變時才重烤，平常不花時間
const air = {
  rt: new THREE.WebGLRenderTarget(64, 32, { type: THREE.HalfFloatType, depthBuffer: false }),
  m: pass(`/*@glsl air-bake.frag*/`, U),
  k: '',
  update() {
    const k =
      [U.uAtm.value.x, U.uAtm.value.y, U.uAtm.value.z, U.uAir.value].map(v => v.toFixed(3)).join() +
      ((U.uFrac.value * 24) | 0);
    if (k !== this.k) {
      this.k = k;
      U.tAir.value = null;
      blit(this.m, this.rt);
      renderer.setRenderTarget(null);
    }
    U.tAir.value = this.rt.texture;
    // 鏡頭貼近外殼時，外側會落在近裁面裡而消失；改畫內側、不比深度，地面才蓋得到霧
    const n = camera.position.length() < 1.35;
    atmoMat.side = n ? THREE.BackSide : THREE.FrontSide;
    atmoMat.depthTest = !n;
  },
}; // fy：破壞場貼圖的第 0 列是北極，取樣時上下對調
// 每顆星球的貫穿孔與冰霜（存在 planet.st，離開再回來仍在）
const surf = {
  bores: [],
  frost: [],
  load(s) {
    this.bores = s.bores ||= [];
    this.frost = s.frost ||= [];
    this.sync(0);
  },
  bore(n, r) {
    let b = this.bores.find(b => Math.abs(b.n.dot(n)) > 0.9994);
    if (!b) {
      b = { n: n.clone(), r, d: 0, h: 1 };
      this.bores.push(b);
      if (this.bores.length > 8) this.bores.shift();
    }
    b.h = 1;
    return b;
  },
  freeze(n, r) {
    let f = this.frost.find(f => f.n.angleTo(n) < 0.18);
    if (f) f.max = Math.min(0.95, f.r + r * 0.45);
    else {
      f = { n: n.clone(), r: 0.02, max: r };
      this.frost.push(f);
      if (this.frost.length > 6) this.frost.shift();
    }
    return f;
  },
  iced(n) {
    return this.frost.some(f => f.n.angleTo(n) < f.r * 0.92);
  },
  sync(dt) {
    const k = Math.exp(-dt * 0.22);
    for (let i = 0; i < 8; i++) {
      const b = this.bores[i],
        v = U.uBore.value[i];
      if (!b) {
        v.w = 0;
        continue;
      }
      b.h *= k;
      v.set(b.n.x, b.n.y, b.n.z, b.r);
      U.uBoreD.value[i].set(b.d, b.h);
    }
    for (let i = 0; i < 6; i++) {
      const f = this.frost[i],
        v = U.uFz.value[i];
      if (f) v.set(f.n.x, f.n.y, f.n.z, f.r);
      else v.w = 0;
    }
  },
};
const planetMat = new THREE.ShaderMaterial({
  uniforms: U,
  vertexShader: `/*@glsl planet.vert*/`,
  fragmentShader: `/*@glsl planet.frag*/`,
});
const cloudMat = new THREE.ShaderMaterial({
  uniforms: U,
  transparent: true,
  depthWrite: false,
  vertexShader: `${UNI}varying vec2 vUv;varying vec3 vP;
void main(){vUv=uv;vec3 q=position;for(int i=0;i<3;i++){if(uBH[i].w<=0.)continue;vec3 d=uBH[i].xyz-q;float l=length(d);q+=d/l*uBH[i].w*.09*exp(-l*l*9.);}vP=q;gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);}`,
  fragmentShader: `/*@glsl clouds.frag*/`,
});
const atmoMat = new THREE.ShaderMaterial({
  uniforms: U,
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  vertexShader: `varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `/*@glsl atmosphere.frag*/`,
});

const world = new THREE.Group(),
  body = new THREE.Group();
scene.add(world);
world.add(body);
world.rotation.order = 'ZYX';
const globe = new THREE.Mesh(new THREE.SphereGeometry(1, 288, 144), planetMat);
globe.frustumCulled = false;
// 貫穿孔、冰霜、震波、光源各用到第幾格：平常全是 0，著色器就整段跳過
globe.onBeforeRender = () => {
  const top = (a, f) => {
      let i = a.length;
      while (i && !f(a[i - 1])) i--;
      return i;
    },
    w = v => v.w > 0;
  U.uAny.value.set(
    top(U.uBore.value, w),
    top(U.uFz.value, w),
    top(U.uWB.value, w),
    top(U.uLB.value, v => v.x + v.z > 0),
  );
};

const clouds = new THREE.Mesh(new THREE.SphereGeometry(1.0175, 128, 64), cloudMat);
clouds.renderOrder = 2;
const atmo = new THREE.Mesh(new THREE.SphereGeometry(1.104, 128, 64), atmoMat);
atmo.renderOrder = 3;
body.add(globe, clouds, atmo);
interface RingUShape {
  uFade: any;
  tA: any;
  tB: any;
  tC: any;
  tG: any;
  tAir: any;
  tD: any;
  tH: any;
  uSun: any;
  uCam: any;
  uAtm: any;
  uCity: any;
  uTime: any;
  uCloudRot: any;
  uFrac: any;
  uCrit: any;
  uHeal: any;
  uLava: any;
  uCloud: any;
  uIce: any;
  uWA: any;
  uWB: any;
  uLA: any;
  uLB: any;
  uBH: any;
  uBore: any;
  uBoreD: any;
  uFz: any;
  uSunC: any;
  uAir: any;
  uDet: any;
  uRing: any;
  uLook: any;
  uAny: any;
  uSunW?: any;
}
const ringU: RingUShape = { ...U, uFade: { value: 1 } };
const ringMat = (uniforms, defines = {}) =>
  new THREE.ShaderMaterial({
    uniforms,
    defines,
    side: THREE.DoubleSide,
    transparent: true,
    vertexShader: `varying vec3 vP;
#ifdef FAR
attribute vec3 aSun;flat varying vec3 uSunW;
#define M instanceMatrix
#else
#define M modelMatrix
#endif
void main(){mat3 m=mat3(M);vP=m*position/length(m[0]);
#ifdef FAR
uSunW=aSun;
#endif
gl_Position=projectionMatrix*viewMatrix*M*vec4(position,1.);}`,
    fragmentShader: `/*@glsl ring.frag*/`,
  });
const ring = new THREE.Mesh(new THREE.RingGeometry(1.34, 2.25, 220, 1), ringMat(ringU));
ringU.uSunW = { value: SUN };
ring.rotation.x = -PI / 2;
ring.renderOrder = 1;
ring.visible = false;
world.add(ring);
