/* ───────────── 星球材質 ───────────── */
const NW=8,NL=6,vec4s=n=>Array.from({length:n},()=>new THREE.Vector4(0,0,0,0)); // w 預設是 1，會被當成啟用中
const texA=mapRT(2048,1024),texB=mapRT(2048,1024),texC=mapRT(2048,1024);
const scars=new ScarField();
const U={tA:{value:texA.texture},tB:{value:texB.texture},tC:{value:texC.texture},tD:{value:scars.scar.t},tH:{value:scars.heat.t},
 uSun:{value:SUN.clone()},uCam:{value:new V3()},uAtm:{value:new V3()},uCity:{value:new V3()},uTime:{value:0},uCloudRot:{value:0},uFrac:{value:0},uCrit:{value:0},uHeal:{value:2},uLava:{value:0},uCloud:{value:1},uIce:{value:0},
 uWA:{value:vec4s(NW)},uWB:{value:vec4s(NW)},uLA:{value:vec4s(NL)},uLB:{value:Array.from({length:NL},()=>new V3())},uBH:{value:vec4s(3)},uBore:{value:vec4s(8)},uBoreD:{value:Array.from({length:8},()=>new THREE.Vector2())},uFz:{value:vec4s(6)},uSunC:{value:new V3(1,1,1)}};
const UNI=`uniform sampler2D tA,tB,tC,tD,tH;uniform vec3 uSun,uCam,uAtm,uCity,uSunC;uniform float uTime,uCloudRot,uFrac,uCrit,uHeal,uLava,uCloud,uIce;
uniform vec4 uWA[${NW}],uWB[${NW}],uLA[${NL}],uBH[3],uBore[8],uFz[6];uniform vec2 uBoreD[8];uniform vec3 uLB[${NL}];`;
// 每顆星球的貫穿孔與冰霜（存在 planet.st，離開再回來仍在）
const surf={bores:[],frost:[],
 load(s){this.bores=s.bores||=[];this.frost=s.frost||=[];this.sync(0)},
 bore(n,r){let b=this.bores.find(b=>Math.abs(b.n.dot(n))>.9994);if(!b){b={n:n.clone(),r,d:0,h:1};this.bores.push(b);if(this.bores.length>8)this.bores.shift()}b.h=1;return b},
 freeze(n,r){let f=this.frost.find(f=>f.n.angleTo(n)<.18);if(f)f.max=Math.min(.95,f.r+r*.45);else{f={n:n.clone(),r:.02,max:r};this.frost.push(f);if(this.frost.length>6)this.frost.shift()}return f},
 iced(n){return this.frost.some(f=>f.n.angleTo(n)<f.r*.92)},
 sync(dt){const k=Math.exp(-dt*.22);for(let i=0;i<8;i++){const b=this.bores[i],v=U.uBore.value[i];if(!b){v.w=0;continue}b.h*=k;v.set(b.n.x,b.n.y,b.n.z,b.r);U.uBoreD.value[i].set(b.d,b.h)}for(let i=0;i<6;i++){const f=this.frost[i],v=U.uFz.value[i];if(f)v.set(f.n.x,f.n.y,f.n.z,f.r);else v.w=0}}};
const planetMat=new THREE.ShaderMaterial({uniforms:U,vertexShader:`/*@glsl planet.vert*/`,
fragmentShader:`/*@glsl planet.frag*/`});
const cloudMat=new THREE.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,vertexShader:`${UNI}varying vec2 vUv;varying vec3 vP;
void main(){vUv=uv;vec3 q=position;for(int i=0;i<3;i++){if(uBH[i].w<=0.)continue;vec3 d=uBH[i].xyz-q;float l=length(d);q+=d/l*uBH[i].w*.09*exp(-l*l*9.);}vP=q;gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);}`,
fragmentShader:`/*@glsl clouds.frag*/`});
const atmoMat=new THREE.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,side:THREE.BackSide,blending:THREE.AdditiveBlending,vertexShader:`varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
fragmentShader:`precision highp float;${UNI}varying vec3 vP;void main(){vec3 r=normalize(vP-uCam);vec3 q=uCam-r*dot(uCam,r);float b=length(q),h=max(b-.985,0.)/.17;vec3 n=q/b;float sd=dot(n,uSun);
 float g=exp(-h*6.5)*1.25+exp(-h*2.2)*.16;g*=1.-smoothstep(.7,1.,h);vec3 c=mix(uAtm*vec3(1.1,.4,.2)+vec3(.15,.03,0.),uAtm,smoothstep(-.15,.4,sd));
 float day=smoothstep(-.42,.45,sd);gl_FragColor=vec4((c*uSunC*g*(.05+day*1.25)+vec3(1.6,.6,.2)*g*uCrit)*1.05,1.);}`});

const world=new THREE.Group(),body=new THREE.Group();scene.add(world);world.add(body);world.rotation.order='ZYX';
const globe=new THREE.Mesh(new THREE.SphereGeometry(1,288,144),planetMat);globe.frustumCulled=false;
const clouds=new THREE.Mesh(new THREE.SphereGeometry(1.0135,128,64),cloudMat);clouds.renderOrder=2;
const atmo=new THREE.Mesh(new THREE.SphereGeometry(1.17,96,48),atmoMat);atmo.renderOrder=3;
body.add(globe,clouds,atmo);
const ringU={...U,uFade:{value:1}};
const ringMat=uniforms=>new THREE.ShaderMaterial({uniforms,side:THREE.DoubleSide,transparent:true,vertexShader:`varying vec3 vP;void main(){mat3 m=mat3(modelMatrix);vP=m*position/length(m[0]);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
fragmentShader:`/*@glsl ring.frag*/`});
const ring=new THREE.Mesh(new THREE.RingGeometry(1.34,2.25,220,1),ringMat(ringU));
ringU.uSunW={value:SUN};ring.rotation.x=-PI/2;ring.renderOrder=1;ring.visible=false;world.add(ring);

