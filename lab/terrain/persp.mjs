import fs from 'node:fs';import {make,d0} from './site.mjs';
// node persp.mjs 寬 高 cx cy 方位 俯仰 眼高 輸出 [最細層] [機甲距離] 
const [W,Hh,cx,cy,az,pit,eye,out,maxK=3,mech=70]=process.argv.slice(2).map((v,i)=>i===7?v:+v);
const z=make(),G=[],S=[513,640,512,320];
const X0=cx*d0,Y0=cy*d0;let t0=performance.now();
for(let k=0;k<=maxK;k++){const d=z.spac(k),n=k?S[k]:512,i0=k?Math.round(X0/d)-n/2:0,j0=k?Math.round(Y0/d)-n/2:0,h=new Float32Array(n*n),w=new Float32Array(n*n);
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){const o=z.at(k,i0+i,j0+j),q=i+j*n;h[q]=o.c<=0?0:Math.max(0,o.h);w[q]=o.c<=0?1:o.w}
 G.push({k,d,n,i0,j0,h,w,r:n/2*d-d*4})}
console.error('算地形',(performance.now()-t0|0),'ms',z.stats.solve,'塊');
const bi=(g,a,x,y)=>{x=x/g.d-g.i0;y=y/g.d-g.j0;x=Math.min(g.n-1.001,Math.max(0,x));y=Math.min(g.n-1.001,Math.max(0,y));const i=x|0,j=y|0,u=x-i,v=y-j,o=i+j*g.n;const p=a[o]+(a[o+1]-a[o])*u,q=a[o+g.n]+(a[o+g.n+1]-a[o+g.n])*u;return p+(q-p)*v};
const lay=(x,y,f)=>{const l=Math.max(Math.abs(x-X0),Math.abs(y-Y0));let k=maxK;while(k>0&&l>G[k].r)k--;const g=G[k];if(!k)return f(g);const t=(g.r-l)/(g.r*.25);if(t>=1)return f(g);return f(G[k-1])*(1-t)+f(g)*t};
const Hf=(x,y)=>lay(x,y,g=>bi(g,g.h,x,y)),Wf=(x,y)=>lay(x,y,g=>g.k>1||g.k===0?bi(g,g.w,x,y):bi(g,g.w,x,y)*.0);
const h31=(x,y)=>{let n=Math.imul(x|0,374761393)+Math.imul(y|0,668265263)|0;n=Math.imul(n^n>>>13,1274126177);return((n^n>>>16)>>>0)/4294967296};
const vn=(x,y)=>{const i=Math.floor(x),j=Math.floor(y);x-=i;y-=j;x=x*x*(3-2*x);y=y*y*(3-2*y);const a=h31(i,j),b=h31(i+1,j),c=h31(i,j+1),d=h31(i+1,j+1);return a+(b-a)*x+(c+(d-c)*x-a-(b-a)*x)*y};
const A=az*Math.PI/180,P=pit*Math.PI/180,f=[Math.cos(A)*Math.cos(P),Math.sin(A)*Math.cos(P),Math.sin(P)],rt=[-Math.sin(A),Math.cos(A),0],up=[-Math.cos(A)*Math.sin(P),-Math.sin(A)*Math.sin(P),Math.cos(P)];
const O=[X0,Y0,Hf(X0,Y0)+eye],sun=(v=>{const l=Math.hypot(...v);return v.map(a=>a/l)})([-.55,-.75,.62]);
const far=60000;
const hit=(o,d,tm)=>{let t=.5,p=0;while(t<tm){const x=o[0]+d[0]*t,y=o[1]+d[1]*t,z=o[2]+d[2]*t;if(z>2600&&d[2]>0)return -1;const g=z-Hf(x,y);if(g<0){let a=p,b=t;for(let i=0;i<8;i++){const m=(a+b)/2;if(o[2]+d[2]*m<Hf(o[0]+d[0]*m,o[1]+d[1]*m))b=m;else a=m}return b}p=t;t+=Math.max(.25,Math.min(g*.45,t*.03+2),t*.004)}return -1};
// 18 公尺機甲（只給比例）：幾個方塊
const mx=X0+Math.cos(A+.16)*mech,my=Y0+Math.sin(A+.16)*mech,mz=Hf(mx,my);
const B=mech>0?[[-1.9,-1,0,-.5,1,8],[.5,-1,0,1.9,1,8],[-2.6,-1.3,8,2.6,1.3,14.2],[-.8,-.8,14.4,.8,.8,16.6],[-4.3,-.9,6.6,-2.9,.9,13.8],[2.9,-.9,6.6,4.3,.9,13.8],[-3.9,-1.6,12.4,-2.3,1.6,15],[2.3,-1.6,12.4,3.9,1.6,15],[-2,1.3,9.5,2,2.8,15.4]]:[];
const box=(o,d)=>{const lo=[(o[0]-mx)*rt[0]+(o[1]-my)*rt[1],-((o[0]-mx)*Math.cos(A)+(o[1]-my)*Math.sin(A)),o[2]-mz+.3],ld=[d[0]*rt[0]+d[1]*rt[1],-(d[0]*Math.cos(A)+d[1]*Math.sin(A)),d[2]];let best=1e9,n=0;for(const b of B){let a=-1e9,c=1e9,ax=0;for(let i=0;i<3;i++){let p=(b[i]-lo[i])/ld[i],q=(b[i+3]-lo[i])/ld[i];if(p>q)[p,q]=[q,p];if(p>a){a=p;ax=i}if(q<c)c=q}if(a<c&&a>0&&a<best){best=a;n=ax}}return[best,n]};
const sky=d=>{const e=Math.max(0,d[2]),s=Math.max(0,d[0]*sun[0]+d[1]*sun[1]+d[2]*sun[2]),k=Math.pow(1-e,4);return[.20+.42*k+.5*s**40*.5,.36+.34*k+.42*s**40*.5,.62+.20*k+.3*s**40*.5]};
const buf=Buffer.alloc(W*Hh*3),fov=.62;t0=performance.now();
for(let j=0;j<Hh;j++)for(let i=0;i<W;i++){const u=(i+.5-W/2)/W*2*fov,v=-(j+.5-Hh/2)/W*2*fov;let d=[0,1,2].map(a=>f[a]+rt[a]*u+up[a]*v);const l=Math.hypot(...d);d=d.map(a=>a/l);
 let t=hit(O,d,far),c;const [bt,bn]=box(O,d);
 if(bt<1e8&&(t<0||bt<t)){const s=[.55,.85,.7][bn];c=[.62*s,.64*s,.68*s];t=bt}
 else if(t<0)c=sky(d);
 else{const x=O[0]+d[0]*t,y=O[1]+d[1]*t,z0=Hf(x,y),e=Math.max(.5,t*.0022);const gx=(Hf(x+e,y)-Hf(x-e,y))/2/e,gy=(Hf(x,y+e)-Hf(x,y-e))/2/e,L=Math.hypot(gx,gy,1),n=[-gx/L,-gy/L,1/L],sl=Math.hypot(gx,gy);
  let di=Math.max(0,n[0]*sun[0]+n[1]*sun[1]+n[2]*sun[2]);if(di>0&&hit([x+n[0]*e,y+n[1]*e,z0+e*.8+.2],sun,9000)>0)di=0;
  const w=Wf(x,y),nz=vn(x*.35,y*.35)*.5+vn(x*1.7,y*1.7)*.3+vn(x*.03,y*.03)*.4,ro=Math.min(1,Math.max(0,(sl-.62+(nz-.6)*.5)/.2)),sn=Math.min(1,Math.max(0,(z0-1250+(nz-.6)*260)/160))*(1-.75*Math.min(1,Math.max(0,(sl-.8)/.3)));
  c=[.075+.17*ro,.105+.115*ro,.04+.155*ro].map(a=>a*(.65+.55*nz));c=c.map((a,q)=>a+([.72,.76,.82][q]-a)*sn);
  const am=.30+.25*n[2];c=c.map((a,q)=>a*(di*[2.0,1.8,1.5][q]+am*[.55,.72,1][q]));
  if(w>.5||z0<=.001){const r=sky([d[0],d[1],Math.abs(d[2])+.02]),F=.12+.88*Math.pow(1-Math.max(0,-d[2]),5);c=[.03,.09,.11].map((a,q)=>a*(1-F)+r[q]*F*.8)}
 }
 if(t>0){const q=1-Math.exp(-t/16000),s=sky([d[0],d[1],Math.max(.02,d[2])]);c=c.map((a,i)=>a+(s[i]*.9-a)*q)}
 for(let q=0;q<3;q++){let a=c[q];a=a*(2.51*a+.03)/(a*(2.43*a+.59)+.14);buf[(i+j*W)*3+q]=255*Math.pow(Math.min(1,Math.max(0,a)),1/2.2)}}
fs.writeFileSync(out+'.rgb',buf);console.error('畫圖',(performance.now()-t0|0));
