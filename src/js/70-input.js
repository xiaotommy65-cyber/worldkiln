/* ───────────── 輸入 ───────────── */
const input={x:0,y:0,nx:0,ny:0,sx:0,sy:0,lx:0,ly:0,down:false,look:false,over:false,touch:false,cd:0,fingers:new Set(),multi:false,pend:0,keys:{}};
const _ray={o:new V3(),d:new V3()};
function ray(x,y){const r=canvas.getBoundingClientRect();_ray.o.copy(camera.position);_ray.d.set((x-r.left)/r.width*2-1,1-(y-r.top)/r.height*2,.5).unproject(camera).sub(camera.position).normalize();return _ray}
function pick(x,y){if(!univ.focus)return null;const{o,d}=ray(x,y),b=o.dot(d),c=o.lengthSq()-1,D=b*b-c;if(b>=0)return null;if(D<0){const q=o.clone().addScaledVector(d,-b);return q.length()<1.05?q.normalize():null}return o.clone().addScaledVector(d,-b-Math.sqrt(D)).normalize()}
function setPos(e){input.x=e.clientX;input.y=e.clientY;input.nx=e.clientX/innerWidth*2-1;input.ny=1-e.clientY/innerHeight*2}
// 自由飛行的轉向：右鍵拖曳、雙指拖曳；附近沒有星球時單指拖曳也可以
function steer(e,k=1){if(rig.mode!=='flight')return;input.sx=clamp(input.sx-(e.clientX-input.lx)*.02*k,-3,3);input.sy=clamp(input.sy-(e.clientY-input.ly)*.02*k,-3,3)}
// 準心在哪裡：觸控時是星球中央（直向手機的星球比螢幕中央高 ui.lift），滑鼠時是游標
const mid=()=>[innerWidth/2,innerHeight/2-ui.lift],aimAt=()=>input.touch&&!input.down?mid():[input.x,input.y];
// 手機震動：動態效果關掉時不震
const buzz=p=>{if(!CALM&&TUNE.shake>0&&navigator.userActivation?.hasBeenActive)navigator.vibrate?.(p)};
function press(){input.down=true;input.cd=0;hud.quiet()}
canvas.addEventListener('pointerdown',e=>{sfx.unlock();setPos(e);input.lx=e.clientX;input.ly=e.clientY;
 if(e.pointerType==='touch'){input.touch=true;input.fingers.add(e.pointerId);if(input.fingers.size>1){input.multi=true;input.lead=e.pointerId;input.down=false;clearTimeout(input.pend);input.pend=0;return}
  if(!input.multi)input.pend=setTimeout(()=>{input.pend=0;press()},85)}
 else if(e.button===0){input.touch=false;press()}else if(e.button===2)input.look=true});
canvas.addEventListener('pointermove',e=>{if(e.pointerType==='touch'&&input.multi){if(e.pointerId===input.lead){steer(e);input.lx=e.clientX;input.ly=e.clientY}return}
 if(input.look||(e.pointerType==='touch'&&!univ.focus))steer(e);input.lx=e.clientX;input.ly=e.clientY;const c=e.getCoalescedEvents?.();setPos(c?.length?c[c.length-1]:e);input.over=e.pointerType!=='touch'});
const release=e=>{if(e.pointerType==='touch'){if(!input.fingers.has(e.pointerId))return;input.fingers.delete(e.pointerId);if(input.pend){clearTimeout(input.pend);input.pend=0;if(e.type==='pointerup'&&!input.multi){press();fire();input.down=false}}if(!input.fingers.size)input.multi=false;input.down=false}else{if(e.type!=='pointerup'||e.button===0)input.down=false;if(e.type!=='pointerup'||e.button===2)input.look=false}};
addEventListener('pointerup',release);addEventListener('pointercancel',release);addEventListener('blur',()=>{input.down=input.look=false;input.keys={}});
canvas.addEventListener('pointerleave',()=>input.over=false);canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('wheel',e=>{if(rig.mode==='flight'){e.preventDefault();rig.hold=clamp(Math.round(rig.hold*10-Math.sign(e.deltaY))/10,0,.9);hud.nav(true)}},{passive:false});
function fire(){if(game.mode!=='play'||!game.weapon||blade.act||rig.mode==='warp')return;const h=pick(input.x,input.y);if(h){store.shot(WEAPONS[game.weapon].id);WEAPONS[game.weapon].fire(toLocal(h))}}
addEventListener('keyup',e=>{delete input.keys[e.key.toLowerCase()]});
addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey)return;const k=e.key.toLowerCase();if(ui.on){if(k==='b'&&!e.repeat)ui.close();return}if(ui.title)return;if(map.on){if(k==='escape'||k==='g')map.open(false);else if(k==='j')hud.jump();return}
 input.keys[k]=true;if(k.startsWith('arrow'))e.preventDefault();if(e.repeat)return;sfx.unlock();
 if(/^[1-9]$/.test(k)){if(+k<=hud.slots.length)hud.arm(hud.slots[k-1])}else if(k==='r')rebuild();else if(k==='m')hud.mute();else if(k==='j')hud.jump();else if(k==='f')univ.toggle();else if(k==='g')map.open(true);else if(k===' '){e.preventDefault();hud.time(game.time?0:hud.lastT||1)}else if(k==='p')tuner.open();else if(k==='v')ship.morph();else if(k==='x')blade.go();else if(k==='b')ui.open('arms');else if(k==='escape'){e.preventDefault();ui.open('codex')}else if(k==='h')document.body.classList.toggle('bare')});

/* 準星 */
const reticle=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({transparent:true,depthWrite:false,depthTest:false,uniforms:{uTime:U.uTime,uA:{value:0}},vertexShader:`varying vec2 q;void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec2 q;uniform float uA,uTime;void main(){float r=length(q),a=atan(q.y,q.x)+uTime*.5,w=fwidth(r);float c=smoothstep(w*1.6,0.,abs(r-.86))*step(.3,abs(sin(a*1.5)));c+=smoothstep(w*2.2,0.,abs(r-.02))*.9;gl_FragColor=vec4(.75,1.,.9,c*uA*.85);}`}));
reticle.renderOrder=8;scene.add(reticle);

