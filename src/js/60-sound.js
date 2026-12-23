/* ───────────── 音效 ─────────────
   SoundManager.play(name)：優先使用 ./sfx/<name>.ogg，缺檔就用程序化合成；
   兩種來源最後都是 AudioBuffer，播放時統一套用 ±8% 隨機 playbackRate。 */
const SR=44100;
const synth={
 async render(d,build){const c=new OfflineAudioContext(2,Math.ceil(d*SR),SR);build(c,c.destination);return c.startRendering()},
 noise(c,d=2){const b=c.createBuffer(2,d*SR,SR);for(let k=0;k<2;k++){const x=b.getChannelData(k);for(let i=0;i<x.length;i++)x[i]=Math.random()*2-1}const s=c.createBufferSource();s.buffer=b;s.loop=true;return s},
 env(c,g,t,d,a){const v=c.createGain();v.gain.setValueAtTime(1e-4,0);v.gain.setValueAtTime(1e-4,t);v.gain.exponentialRampToValueAtTime(g,t+a);v.gain.exponentialRampToValueAtTime(1e-4,t+d);return v},
 tone(c,o,{type='sine',f0,f1=f0,t=0,d,g,a=.004}){const s=c.createOscillator(),v=this.env(c,g,t,d,a);s.type=type;s.frequency.setValueAtTime(f0,t);s.frequency.exponentialRampToValueAtTime(f1,t+d);s.connect(v).connect(o);s.start(t);s.stop(t+d)},
 hiss(c,o,{type='lowpass',f0,f1=f0,q=.7,t=0,d,g,a=.003}){const s=this.noise(c),f=c.createBiquadFilter(),v=this.env(c,g,t,d,a);f.type=type;f.Q.value=q;f.frequency.setValueAtTime(f0,t);f.frequency.exponentialRampToValueAtTime(f1,t+d);s.connect(f).connect(v).connect(o);s.start(t);s.stop(t+d)},
 drive(c,o,k){const w=c.createWaveShaper(),x=new Float32Array(1024);for(let i=0;i<1024;i++)x[i]=Math.tanh((i/512-1)*k);w.curve=x;w.connect(o);return w},
 crackle(c,o,{t,d,n,g}){for(let i=0;i<n;i++){const u=Math.pow(Math.random(),1.6);this.hiss(c,o,{type:'bandpass',f0:rnd(500,3800),q:4,t:t+u*d,d:rnd(.015,.07),g:g*(1-u)*rnd(.3,1)})}},
 // 持續高熱嗡鳴：所有成分皆為 2 秒週期，取第二個週期 → 無縫循環
 async laser(){const b=await this.render(4,(c,o)=>{const lp=c.createBiquadFilter(),am=c.createGain(),osc=(f,g,dst,type='sine')=>{const s=c.createOscillator(),v=c.createGain();s.type=type;s.frequency.value=f;v.gain.value=g;s.connect(v).connect(dst);s.start();return s};
   lp.frequency.value=1050;lp.Q.value=2;am.gain.value=.7;osc(24,.3,am.gain);lp.connect(am).connect(o);[55,110.5,165,221.5].forEach((f,i)=>osc(f,.24/(i+1),lp,'sawtooth'));osc(55,.34,o);
   const w=osc(1320,.03,o),l=c.createOscillator(),lg=c.createGain();l.frequency.value=3.5;lg.gain.value=26;l.connect(lg).connect(w.frequency);l.start();
   const n=this.noise(c),bp=c.createBiquadFilter(),ng=c.createGain();bp.type='bandpass';bp.frequency.value=3900;bp.Q.value=.7;ng.gain.value=.16;osc(31,.09,ng.gain);n.connect(bp).connect(ng).connect(o);n.start()});
  const r=new AudioBuffer({numberOfChannels:2,length:2*SR,sampleRate:SR});for(let k=0;k<2;k++)r.copyToChannel(b.getChannelData(k).subarray(2*SR,4*SR),k);return r},
 // 0–0.85 秒蓄能 → 躍遷轟鳴
 jump(){return this.render(3.6,(c,o)=>{const x=this.drive(c,o,2);this.tone(c,o,{type:'sawtooth',f0:48,f1:420,d:.84,g:.15,a:.55});this.tone(c,o,{f0:90,f1:900,d:.84,g:.2,a:.6});this.hiss(c,o,{type:'bandpass',f0:300,f1:4200,q:1.5,d:.84,g:.3,a:.6});
  this.tone(c,x,{f0:120,f1:26,t:.85,d:1.6,g:.9});this.hiss(c,x,{f0:6000,f1:160,t:.85,d:2.6,g:.5,a:.02});[220,330,495].forEach(f=>this.tone(c,o,{f0:f,f1:f*.5,t:.9,d:2.5,g:.07,a:.3}))})},
 missile(){return this.render(1.7,(c,o)=>{const x=this.drive(c,o,2.2);this.tone(c,x,{f0:135,f1:34,d:.75,g:.9});this.hiss(c,x,{f0:2600,f1:110,d:.9,g:.62});this.hiss(c,o,{type:'highpass',f0:3000,d:.05,g:.4});this.hiss(c,o,{f0:320,f1:60,t:.08,d:1.5,g:.4,a:.08})})},
 asteroid(){return this.render(3.8,(c,o)=>{const x=this.drive(c,o,3);this.tone(c,x,{f0:88,f1:21,d:2.1,g:1});this.tone(c,x,{type:'triangle',f0:170,f1:30,d:.55,g:.7});this.hiss(c,x,{f0:3800,f1:70,d:1.5,g:.8});this.hiss(c,o,{f0:420,f1:42,t:.12,d:3.6,g:.75,a:.12});this.crackle(c,o,{t:.15,d:2.6,n:46,g:.35})})},
 // 0–0.27 秒抽氣 → 極短真空 → 0.35 秒引爆
 antimatter(){return this.render(4,(c,o)=>{const s=this.noise(c),f=c.createBiquadFilter(),v=c.createGain();f.type='bandpass';f.Q.value=2.4;f.frequency.setValueAtTime(240,0);f.frequency.exponentialRampToValueAtTime(5200,.27);v.gain.setValueAtTime(.002,0);v.gain.exponentialRampToValueAtTime(.75,.262);v.gain.linearRampToValueAtTime(0,.272);s.connect(f).connect(v).connect(o);s.start();s.stop(.28);
   const w=c.createOscillator(),wv=c.createGain();w.frequency.setValueAtTime(90,0);w.frequency.exponentialRampToValueAtTime(1500,.27);wv.gain.setValueAtTime(.002,0);wv.gain.exponentialRampToValueAtTime(.3,.262);wv.gain.linearRampToValueAtTime(0,.272);w.connect(wv).connect(o);w.start();w.stop(.28);
   const x=this.drive(c,o,2.8),t=.35;this.tone(c,x,{f0:74,f1:17,t,d:2.8,g:1});this.hiss(c,x,{f0:7000,f1:90,t,d:1.7,g:.75});[311,466,739,1108].forEach((f,i)=>this.tone(c,o,{f0:f*1.9,f1:f*.22,t:t+i*.012,d:1.5+i*.25,g:.15}));this.hiss(c,o,{type:'bandpass',f0:2600,f1:130,q:5,t:t+.05,d:3,g:.5,a:.1})})},
 blackhole(){return this.render(4.7,(c,o)=>{const m=c.createGain();m.gain.setValueAtTime(1e-3,0);m.gain.exponentialRampToValueAtTime(.5,.6);m.gain.linearRampToValueAtTime(1,3.95);m.gain.exponentialRampToValueAtTime(1e-3,4.65);const x=this.drive(c,o,1.6);m.connect(x);
   [[36.7,.6],[37.9,.45],[55.1,.4],[73.6,.24],[110.8,.12]].forEach(([f,g])=>{const s=c.createOscillator(),v=c.createGain();s.frequency.setValueAtTime(f,0);s.frequency.linearRampToValueAtTime(f*1.35,4.4);v.gain.value=g;s.connect(v).connect(m);s.start()});
   const n=this.noise(c),f=c.createBiquadFilter(),l=c.createOscillator(),lg=c.createGain(),nv=c.createGain();f.type='bandpass';f.Q.value=9;f.frequency.value=260;l.frequency.setValueAtTime(1.4,0);l.frequency.linearRampToValueAtTime(8,4.4);lg.gain.value=150;nv.gain.value=1.3;l.connect(lg).connect(f.frequency);l.start();n.connect(f).connect(nv).connect(m);n.start()})},
 // 快門：鋼板撞擊與殘響，接著液壓洩氣打開
 shutter(){return this.render(1.9,(c,o)=>{const x=this.drive(c,o,2.6);this.tone(c,x,{f0:120,f1:30,t:.08,d:.5,g:1});this.hiss(c,x,{f0:5200,f1:180,t:.08,d:.22,g:.8});[[171,.5,1.1],[263,.42,.9],[418,.3,.8],[677,.22,.6],[1093,.16,.42],[1764,.1,.28]].forEach(([f,g,d])=>this.tone(c,o,{f0:f,f1:f*.985,t:.08,d,g,a:.002}));this.crackle(c,o,{t:.12,d:.5,n:16,g:.3});this.hiss(c,o,{type:'bandpass',f0:900,f1:3600,q:1.2,t:.58,d:.75,g:.34,a:.06});this.tone(c,o,{type:'sawtooth',f0:62,f1:118,t:.58,d:.62,g:.09,a:.08})})},
 // 變形：伺服馬達拉升、一連串鎖扣咬合、最後重重卡定
 morph(){return this.render(1.9,(c,o)=>{const x=this.drive(c,o,1.8);this.tone(c,o,{type:'sawtooth',f0:70,f1:310,d:.95,g:.12,a:.12});this.tone(c,o,{type:'triangle',f0:140,f1:620,d:.95,g:.12,a:.2});this.hiss(c,o,{type:'bandpass',f0:500,f1:2600,q:2,d:.9,g:.16,a:.2});
  [.12,.27,.38,.52,.63,.74,.86].forEach((t,i)=>{this.hiss(c,x,{type:'bandpass',f0:1900+i*260,q:3,t,d:.05,g:.55});this.tone(c,x,{f0:310+i*46,f1:140,t,d:.09,g:.3});this.tone(c,o,{f0:1480+i*170,t,d:.12,g:.05})});
  this.tone(c,x,{f0:130,f1:34,t:1,d:.6,g:1});this.hiss(c,x,{f0:4200,f1:160,t:1,d:.25,g:.7});[[233,.3,.8],[349,.24,.65],[622,.14,.5]].forEach(([f,g,d])=>this.tone(c,o,{f0:f,t:1,d,g}))})},
 // 低空風聲：兩層濾過的噪音，取第二個週期 → 無縫循環
 async wind(){const b=await this.render(4,(c,o)=>{for(const[f,q,g,lf,ld]of[[320,.8,.9,.5,120],[1500,1.6,.34,1,500]]){const n=this.noise(c),bp=c.createBiquadFilter(),v=c.createGain(),l=c.createOscillator(),lg=c.createGain();bp.type='bandpass';bp.frequency.value=f;bp.Q.value=q;v.gain.value=g;l.frequency.value=lf;lg.gain.value=ld;l.connect(lg).connect(bp.frequency);l.start();n.connect(bp).connect(v).connect(o);n.start()}});
  const r=new AudioBuffer({numberOfChannels:2,length:2*SR,sampleRate:SR});for(let k=0;k<2;k++)r.copyToChannel(b.getChannelData(k).subarray(2*SR,4*SR),k);return r},
 // 衝刺：短促的噴發加上往上竄的氣流
 dash(){return this.render(1.1,(c,o)=>{const x=this.drive(c,o,2);this.tone(c,x,{f0:150,f1:44,d:.45,g:.8});this.hiss(c,x,{f0:5200,f1:420,d:.75,g:.7,a:.012});this.hiss(c,o,{type:'bandpass',f0:600,f1:3800,q:1.4,d:.38,g:.4,a:.06})})},
 // 光刃：劃破空氣的尖嘯加上金屬餘音
 blade(){return this.render(1.3,(c,o)=>{const x=this.drive(c,o,2);this.hiss(c,o,{type:'bandpass',f0:700,f1:7200,q:1.6,d:.17,g:.9,a:.07});this.hiss(c,o,{type:'bandpass',f0:6800,f1:900,q:1.8,t:.13,d:.4,g:.7});this.tone(c,x,{type:'sawtooth',f0:190,f1:980,d:.16,g:.25,a:.05});this.tone(c,x,{type:'sawtooth',f0:900,f1:90,t:.14,d:.4,g:.35});[1870,2790,4180].forEach((f,i)=>this.tone(c,o,{f0:f,f1:f*.97,t:.13,d:.9-i*.2,g:.10-i*.02}))})},
 // 敵彈：乾而短的「啪」一聲往下掉
 bolt(){return this.render(.5,(c,o)=>{const x=this.drive(c,o,2.4);this.tone(c,x,{type:'square',f0:1350,f1:170,d:.16,g:.35});this.tone(c,x,{f0:420,f1:70,d:.22,g:.6});this.hiss(c,o,{type:'bandpass',f0:3400,f1:700,q:1.2,d:.13,g:.5})})},
 // 被瞄準：兩聲急促的簧片
 warn(){return this.render(.6,(c,o)=>{for(const t of[0,.16]){this.tone(c,o,{type:'square',f0:740,f1:735,t,d:.10,g:.28,a:.006});this.tone(c,o,{type:'triangle',f0:1480,f1:1475,t,d:.10,g:.3,a:.006})}})},
 // 護盾中彈：悶響外面裹一層玻璃般的泛音
 shield(){return this.render(1.4,(c,o)=>{const x=this.drive(c,o,2);this.tone(c,x,{f0:170,f1:42,d:.45,g:1});this.hiss(c,x,{f0:2400,f1:240,d:.3,g:.5});[613,927,1391,2087].forEach((f,i)=>this.tone(c,o,{f0:f*1.05,f1:f*.93,t:i*.006,d:1.1-i*.2,g:.17-i*.03}))})},
 // 持續音的共用做法：所有成分都以 2 秒為週期，算 4 秒只取後半，接起來沒有縫
 async loop(build){const b=await this.render(4,build),r=new AudioBuffer({numberOfChannels:2,length:2*SR,sampleRate:SR});for(let k=0;k<2;k++)r.copyToChannel(b.getChannelData(k).subarray(2*SR,4*SR),k);return r},
 osc(c,dst,type,f,g){const s=c.createOscillator(),v=c.createGain();s.type=type;s.frequency.value=f;v.gain.value=g;s.connect(v).connect(dst);s.start();return s},
 band(c,dst,type,f,q,g){const n=this.noise(c),b=c.createBiquadFilter(),v=c.createGain();b.type=type;b.frequency.value=f;b.Q.value=q;v.gain.value=g;n.connect(b).connect(v).connect(dst);n.start();return{v,b}},
 // 穿甲棒：一記乾裂的音爆，接著整根鎢棒貫入地殼的金屬長鳴
 rod(){return this.render(2.6,(c,o)=>{const x=this.drive(c,o,3);this.hiss(c,x,{type:'highpass',f0:5200,f1:1800,d:.045,g:1,a:.001});this.tone(c,x,{f0:520,f1:30,d:.5,g:1,a:.002});this.tone(c,x,{type:'triangle',f0:96,f1:24,t:.03,d:1.3,g:.8});[[1187,.9,.17],[1779,.7,.12],[2893,.5,.09],[4310,.32,.06],[611,1.5,.15]].forEach(([f,d,g])=>this.tone(c,o,{f0:f,f1:f*.94,t:.012,d,g,a:.002}));this.hiss(c,x,{f0:1500,f1:70,t:.05,d:1.6,g:.5,a:.03});this.crackle(c,o,{t:.2,d:1.4,n:20,g:.2})})},
 // 切割環：鋸齒咬岩的顆粒感，上面壓一層緊繃的金屬尖鳴
 cutter(){return this.loop((c,o)=>{const x=this.drive(c,o,2),am=c.createGain();am.gain.value=.55;this.osc(c,am.gain,'sawtooth',27,.42);am.connect(x);this.band(c,am,'bandpass',2300,1.1,.8);this.band(c,am,'bandpass',620,1.4,.6);this.osc(c,am,'sawtooth',81,.24);this.osc(c,o,'sine',40.5,.34);[1296,1944.5,2917].forEach((f,i)=>{const s=this.osc(c,o,'triangle',f,.055/(i+1));this.osc(c,s.frequency,'sine',6.5+i,18)})})},
 // 冰凍射線：高而薄的玻璃共鳴、寒氣的嘶聲，夾著細碎的結冰聲
 freeze(){return this.loop((c,o)=>{[1568,2093.5,2637,3951].forEach((f,i)=>{const g=c.createGain();g.gain.value=.10/(1+i*.4);g.connect(o);this.osc(c,g,'sine',f,1);this.osc(c,g,'sine',f+2.5+i,.8);this.osc(c,g.gain,'sine',1.5+i,.05/(1+i*.4))});this.band(c,o,'highpass',5200,.7,.16);const w=this.band(c,o,'bandpass',900,2.2,.34);this.osc(c,w.b.frequency,'sine',.5,320);this.osc(c,o,'sine',65.5,.16);
  for(let i=0;i<17;i++){const t=.02+i*.113+rnd(0,.05),f0=rnd(3200,7600),g=rnd(.05,.22);for(const u of[0,2])this.tone(c,o,{f0,f1:f0*.8,t:t+u,d:rnd(.03,.06),g,a:.001})}})},
 // 旋管機砲：馬達低鳴加上一秒十六發的連擊，每一發都有乾脆的起頭
 gatling(){return this.loop((c,o)=>{const x=this.drive(c,o,2.6);this.osc(c,o,'sawtooth',116,.05);this.osc(c,o,'sine',58,.14);this.band(c,o,'bandpass',3100,1.5,.05);const G=Array.from({length:32},(_,i)=>i%6?rnd(.75,.95):1.15);for(let u=0;u<64;u++){const t=u/16+.001,g=G[u%32],b=u%32%6===0;this.tone(c,x,{f0:b?230:310,f1:48,t,d:.055,g:.75*g,a:.001});this.hiss(c,x,{f0:5200,f1:700,t,d:.04,g:.6*g,a:.001});if(b)this.hiss(c,o,{type:'bandpass',f0:1500,f1:420,q:1.2,t,d:.12,g:.4})}})},
 // 震盪樁：液壓一沉、重錘砸下，地底傳回來的悶響
 quake(){return this.render(1.9,(c,o)=>{const x=this.drive(c,o,2.8);this.tone(c,x,{f0:112,f1:22,d:1.2,g:1,a:.002});this.tone(c,x,{type:'square',f0:240,f1:52,d:.13,g:.4,a:.001});[417,683,1093].forEach((f,i)=>this.tone(c,o,{f0:f,f1:f*.9,d:.55-i*.12,g:.17-i*.04,a:.001}));this.hiss(c,x,{f0:2600,f1:120,d:.35,g:.6});this.hiss(c,o,{f0:210,f1:38,t:.10,d:1.7,g:.75,a:.12});this.hiss(c,o,{type:'bandpass',f0:3600,f1:5200,q:1.6,t:.24,d:.16,g:.10,a:.05})})},
 // 裂縫連鎖噴發：一串由近到遠的爆裂，底下是持續的地鳴
 erupt(){return this.render(3.4,(c,o)=>{const x=this.drive(c,o,2.6);this.tone(c,x,{f0:62,f1:19,d:3,g:.8,a:.03});this.hiss(c,x,{f0:900,f1:60,d:3.1,g:.6,a:.05});for(let i=0;i<13;i++){const t=i*.12+rnd(0,.05),g=.62*(1-i/17);this.tone(c,x,{f0:rnd(130,210),f1:36,t,d:.4,g});this.hiss(c,x,{f0:rnd(2400,4200),f1:200,t,d:.3,g:g*.8})}this.crackle(c,o,{t:.1,d:2.8,n:60,g:.3})})},
 // 日冕：電漿從遠處落下的滑音，抵達後變成翻滾的咆哮，最後斷開
 flare(){return this.render(4.3,(c,o)=>{const x=this.drive(c,o,2);this.tone(c,o,{f0:1650,f1:210,d:.85,g:.16,a:.4});this.hiss(c,o,{type:'bandpass',f0:5200,f1:700,q:1.6,d:.9,g:.4,a:.6});const m=c.createGain(),am=c.createGain();m.gain.setValueAtTime(1e-3,0);m.gain.setValueAtTime(1e-3,.72);m.gain.exponentialRampToValueAtTime(1,.86);m.gain.setValueAtTime(1,3.5);m.gain.exponentialRampToValueAtTime(1e-3,4.1);am.gain.value=.7;this.osc(c,am.gain,'sine',7.3,.22);this.osc(c,am.gain,'sine',11.9,.14);am.connect(m).connect(x);
  this.band(c,am,'lowpass',520,1.2,.9);const w=this.band(c,am,'bandpass',1500,1.3,.55);this.osc(c,w.b.frequency,'sine',1.9,800);[43,64.7,86.4].forEach((f,i)=>this.osc(c,am,'sawtooth',f,.26/(i+1)));this.tone(c,x,{f0:150,f1:28,t:.78,d:1,g:1});this.hiss(c,o,{type:'bandpass',f0:900,f1:6400,q:2,t:3.6,d:.45,g:.45,a:.02});this.crackle(c,o,{t:.9,d:2.7,n:50,g:.24})})},
 // 獵機離架：小渦輪拉高轉速
 drone(){return this.render(.8,(c,o)=>{this.tone(c,o,{type:'sawtooth',f0:240,f1:1180,d:.42,g:.2,a:.03});this.tone(c,o,{type:'triangle',f0:480,f1:2350,d:.42,g:.16,a:.03});this.hiss(c,o,{type:'bandpass',f0:1200,f1:5200,q:1.4,d:.5,g:.5,a:.02});this.tone(c,o,{f0:180,f1:70,d:.12,g:.6,a:.001});this.tone(c,o,{type:'sawtooth',f0:1180,f1:760,t:.36,d:.4,g:.08,a:.05})})},
 // 0–1.8 秒臨界升壓 → 超新星
 collapse(){return this.render(8,(c,o)=>{const x=this.drive(c,o,3),R=(type,f0,f1,g)=>{const s=c.createOscillator(),v=c.createGain();s.type=type;s.frequency.setValueAtTime(f0,0);s.frequency.exponentialRampToValueAtTime(f1,1.72);v.gain.setValueAtTime(.004,0);v.gain.exponentialRampToValueAtTime(g,1.7);v.gain.linearRampToValueAtTime(0,1.74);s.connect(v).connect(o);s.start();s.stop(1.76)};
   R('sawtooth',32,196,.22);R('sine',48,392,.35);R('triangle',64,830,.12);this.crackle(c,o,{t:0,d:1.7,n:36,g:.4});const n=this.noise(c),f=c.createBiquadFilter(),v=c.createGain();f.type='bandpass';f.frequency.setValueAtTime(130,0);f.frequency.exponentialRampToValueAtTime(3600,1.72);v.gain.setValueAtTime(.01,0);v.gain.exponentialRampToValueAtTime(.6,1.7);v.gain.linearRampToValueAtTime(0,1.74);n.connect(f).connect(v).connect(o);n.start();n.stop(1.76);
   const t=1.8;this.tone(c,x,{f0:66,f1:14,t,d:5.4,g:1});this.tone(c,x,{type:'triangle',f0:210,f1:22,t,d:1.2,g:.8});this.hiss(c,x,{f0:9000,f1:60,t,d:3.6,g:.95});this.hiss(c,o,{f0:300,f1:36,t:t+.2,d:5.9,g:.95,a:.3});this.crackle(c,o,{t:t+.3,d:4.5,n:70,g:.26});[523,784,1175].forEach((q,i)=>this.tone(c,o,{f0:q,f1:q*.48,t:t+.25+i*.1,d:4.2,g:.055,a:.5}))})}};
class SoundManager{
 static NAMES=['laser','missile','asteroid','antimatter','blackhole','collapse','jump','shutter','morph','blade','wind','dash','bolt','warn','shield','rod','cutter','freeze','gatling','quake','erupt','flare','drone'];
 constructor(dir='./sfx/'){this.dir=dir;this.buffers={};this.source={};this.log=[];this.voices=0;this.muted=this.paused=false;this.ctx=null;this.ready=this._prepare()}
 async _prepare(){if(!window.OfflineAudioContext)return;const files=this._files().then(got=>{for(const n in got){this.buffers[n]=got[n];this.source[n]='file'}});
  await Promise.all(SoundManager.NAMES.map(async n=>{const b=await synth[n]();if(this.source[n]==='file')return;let m=1e-4;for(let k=0;k<b.numberOfChannels;k++)for(const x of b.getChannelData(k))m=Math.max(m,Math.abs(x));for(let k=0;k<b.numberOfChannels;k++){const d=b.getChannelData(k);for(let i=0;i<d.length;i++)d[i]*=.86/m}this.buffers[n]=b;this.source[n]='synth'}));
  await files}
 // 用 Worker 抓檔：缺檔的 404 不會在主控台留下錯誤。file:// 下瀏覽器禁止讀取鄰檔，會直接降級；
 // 若要在 file:// 使用自備 ogg，網址加 ?sfx=1 改走 <audio>（缺檔時瀏覽器會自行列出找不到檔案）。
 async _files(){const out={},url=n=>new URL(this.dir+n+'.ogg',document.baseURI).href;
  if(location.protocol==='file:'){if(Q.get('sfx')==='1')await Promise.all(SoundManager.NAMES.map(n=>new Promise(r=>{const a=new Audio();a.oncanplaythrough=()=>{out[n]=a;r()};a.onerror=()=>r();setTimeout(r,4000);a.src=url(n)})));return out}
  try{const src='onmessage=async e=>{const o={};await Promise.all(e.data.map(async([n,u])=>{try{const r=await fetch(u);if(r.ok)o[n]=await r.arrayBuffer()}catch{}}));postMessage(o)}',u=URL.createObjectURL(new Blob([src],{type:'text/javascript'})),w=new Worker(u);
   const raw=await new Promise(r=>{w.onmessage=e=>r(e.data);w.onerror=e=>{e.preventDefault();r({})};w.postMessage(SoundManager.NAMES.map(n=>[n,url(n)]))});w.terminate();URL.revokeObjectURL(u);
   const c=new OfflineAudioContext(1,1,SR);for(const n in raw)try{out[n]=await c.decodeAudioData(raw[n])}catch{}}catch{}
  return out}
 unlock(){if(!this.ctx){const A=window.AudioContext||window.webkitAudioContext;if(!A)return;const c=this.ctx=new A(),g=v=>{const n=c.createGain();n.gain.value=v;return n};
   this.master=g(this.muted?0:.8);this.bus=g(1);this.prio=g(1);const cp=c.createDynamicsCompressor();cp.threshold.value=-14;cp.ratio.value=5;cp.release.value=.2;this.master.connect(cp).connect(c.destination);
   const ir=c.createBuffer(2,c.sampleRate*2.4,c.sampleRate);for(let k=0;k<2;k++){const d=ir.getChannelData(k);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/d.length,3.2)}const cv=c.createConvolver(),wet=g(.22);cv.buffer=ir;wet.connect(cv).connect(this.master);
   for(const b of[this.bus,this.prio]){b.connect(this.master);b.connect(wet)}}
  if(this.ctx.state!=='running'&&!this.paused)this.ctx.resume()}
 play(name,{gain=1,rate=1,pan=0,loop=false,offset=0,prio=false}={}){
  gain*=TUNE.vol;const jitter=1+(Math.random()*2-1)*.08,r=rate*jitter,b=this.buffers[name];this.log.push({name,source:this.source[name]||'pending',jitter});if(this.log.length>300)this.log.shift();
  if(!b||!this.ctx||this.voices>26)return{rate:r,stop(){}};
  if(b instanceof HTMLAudioElement){const a=b.cloneNode();a.preservesPitch=false;a.playbackRate=r;a.loop=loop;a.volume=this.muted?0:Math.min(1,gain*.8);a.currentTime=offset;a.play().catch(()=>{});return{rate:r,stop(){a.pause()}}}
  const c=this.ctx,s=c.createBufferSource(),g=c.createGain(),p=c.createStereoPanner(),t=c.currentTime;s.buffer=b;s.playbackRate.value=r;s.loop=loop;p.pan.value=pan;
  if(loop){g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(gain,t+.06)}else g.gain.value=gain;
  s.connect(g).connect(p).connect(prio?this.prio:this.bus);s.start(0,offset);this.voices++;s.onended=()=>{this.voices--;p.disconnect()};
  return{rate:r,vol(v){g.gain.setTargetAtTime(v*TUNE.vol,c.currentTime,.12)},set(k){s.playbackRate.value=r*k},stop(f=.1){const n=c.currentTime;g.gain.cancelScheduledValues(n);g.gain.setTargetAtTime(0,n,f/3);try{s.stop(n+f*2)}catch{}}}}
 duck(sec){if(!this.ctx)return;const g=this.bus.gain,t=this.ctx.currentTime;g.cancelScheduledValues(t);g.setTargetAtTime(.015,t,.02);g.setTargetAtTime(1,t+sec,.07)}
 pause(on){this.paused=on;if(this.ctx)on?this.ctx.suspend():this.ctx.resume()}
 // 切到別的 App 時整個靜下來：主迴圈那時是停的，持續音沒人會去關
 hide(on){if(this.ctx)on?this.ctx.suspend():this.paused||this.ctx.resume()}
 mute(on){this.muted=on;if(this.ctx)this.master.gain.setTargetAtTime(on?0:.8,this.ctx.currentTime,.03)}
}
const sfx=new SoundManager();

