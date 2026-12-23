/* ───────────── 渲染器與後製 ───────────── */
const canvas=$('#view');
const renderer=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});
renderer.toneMapping=THREE.NoToneMapping;renderer.outputColorSpace=THREE.LinearSRGBColorSpace;renderer.autoClear=false;
const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2)),quadScene=new THREE.Scene(),quadCam=new THREE.Camera();
quad.frustumCulled=false;quadScene.add(quad);
const blit=(mat,rt)=>{quad.material=mat;renderer.setRenderTarget(rt);renderer.render(quadScene,quadCam)};
const pass=(frag,uniforms,extra)=>new THREE.ShaderMaterial({vertexShader:FSQ_V,fragmentShader:frag,uniforms,depthTest:false,depthWrite:false,...extra});

const bakeMat=pass(BAKE_F,{uType:{value:0},uPass:{value:0},uSeed:{value:new V3()},uTint:{value:new V3(1,1,1)},uVar:{value:0}});
// 分條帶烘焙：s/n 指定第幾條，讓一張大貼圖分攤到多個影格
function bake(rt,p,k,s=0,n=1){const u=bakeMat.uniforms;u.uType.value=p.type;u.uPass.value=k;u.uSeed.value.set(...p.seed);u.uTint.value.set(...p.tint);u.uVar.value=p.v;const h=rt.height/n;rt.scissorTest=n>1;rt.scissor.set(0,s*h,rt.width,h);blit(bakeMat,rt);rt.scissorTest=false;renderer.setRenderTarget(null)}
const mapRT=(w,h,mip=true)=>new THREE.WebGLRenderTarget(w,h,{depthBuffer:false,generateMipmaps:mip,minFilter:mip?THREE.LinearMipmapLinearFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,wrapS:THREE.RepeatWrapping,anisotropy:8});


const NOLOOK={con:1.04,sat:1.06};
const post=new class{
 constructor(){
  const hf={type:THREE.HalfFloatType,depthBuffer:false};
  this.rt=new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,samples:GFX.msaa});
  this.mips=[0,1,2,3,4,5].map(()=>new THREE.WebGLRenderTarget(4,4,hf));
  this.down=pass(`precision highp float;varying vec2 vUv;uniform sampler2D t;uniform vec2 px;uniform float th;
   void main(){vec3 c=texture2D(t,vUv).rgb*4.;c+=texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv+vec2(-px.x,px.y)).rgb;c/=8.;
   if(th>0.){float l=max(c.r,max(c.g,c.b));c*=smoothstep(th*.55,th*1.6,l);c=min(c,vec3(14.));}gl_FragColor=vec4(c,1.);}`,{t:{value:null},px:{value:new THREE.Vector2()},th:{value:0}});
  this.up=pass(`precision highp float;varying vec2 vUv;uniform sampler2D t;uniform vec2 px;uniform float k;
   void main(){vec3 c=texture2D(t,vUv).rgb*4.;for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){if(i==0&&j==0)continue;c+=texture2D(t,vUv+vec2(i,j)*px).rgb*(i==0||j==0?2.:1.);}gl_FragColor=vec4(c/16.*k,1.);}`,
   {t:{value:null},px:{value:new THREE.Vector2()},k:{value:1}},{blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,transparent:true});
  this.comp=pass(`/*@glsl post-final.frag*/`,
   {t:{value:null},b:{value:null},uBloom:{value:.55},uSharp:{value:.2},uGrade:{value:new THREE.Vector2(1,1)},uPx:{value:new THREE.Vector2()},uExpo:{value:1},uCA:{value:0},uAsp:{value:1},uTime:{value:0},uDim:{value:1},uFlash:{value:new V3()},uLens:{value:[0,1,2].map(()=>new THREE.Vector4(0,0,1,0))},uPinch:{value:new THREE.Vector4(0,0,1,0)}});
 }
 size(w,h){this.rt.setSize(w,h);this.mips.forEach((m,i)=>m.setSize(Math.max(2,w>>i+1),Math.max(2,h>>i+1)));this.comp.uniforms.uAsp.value=w/h;this.comp.uniforms.uPx.value.set(1/w,1/h)}
 render(scene,cam){
  renderer.setRenderTarget(this.rt);renderer.clear();renderer.render(scene,cam);if(cockpit.k>0)cockpit.draw(cam); // 座艙疊在世界前面
  let src=this.rt;const D=this.down.uniforms,U=this.up.uniforms;
  this.mips.forEach((m,i)=>{D.t.value=src.texture;D.px.value.set(1/src.width,1/src.height);D.th.value=i?0:.95;blit(this.down,m);src=m});
  for(let i=this.mips.length-1;i>0;i--){const s=this.mips[i];U.t.value=s.texture;U.px.value.set(1/s.width,1/s.height);U.k.value=.82;blit(this.up,this.mips[i-1])}
  const C=this.comp.uniforms;C.t.value=this.rt.texture;C.b.value=this.mips[0].texture;blit(this.comp,null);
 }};

const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(38,1,.05,300),shakeCam=camera.clone();
const SUN=new V3(.9,.36,.24).normalize();
const orbit=new OrbitControls(camera,canvas);
Object.assign(orbit,{enablePan:false,enableDamping:true,dampingFactor:.07,rotateSpeed:.62,zoomSpeed:.8,minDistance:1.7,maxDistance:9});
orbit.mouseButtons={LEFT:null,MIDDLE:THREE.MOUSE.DOLLY,RIGHT:THREE.MOUSE.ROTATE};
orbit.touches={ONE:null,TWO:THREE.TOUCH.DOLLY_ROTATE};

