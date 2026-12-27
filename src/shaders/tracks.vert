attribute vec4 aA;uniform vec4 uP[12],uX[12],uY[12],uC[12];uniform float uUn,uPx,uOn;uniform vec3 uEye;uniform vec2 uRes;varying vec2 q,vS;varying vec3 vC;varying float vD,vK;
// 離鏡頭多遠就照 comp() 壓縮多少，才會和星球疊在同一個位置
vec3 cz(vec3 p){p/=uUn;float d=max(length(p),1e-4);return cameraPosition+p*((d<100.?d:200.-1e4/d)/d);}
// 從星球沿軌道走 h*2 弧度到哪裡：用差角公式直接算差距，離得再近也不會抖
vec3 go(int i,float h){float s=2.*sin(h),e=uX[i].w+h;return uX[i].xyz*(-s*sin(e))+uY[i].xyz*(s*cos(e));}
void main(){int i=int(aA.x+.5);gl_Position=vec4(2.,2.,2.,1.);q=vec2(0.,aA.w);vC=vec3(0.);vS=vec2(0.);vD=0.;vK=0.;
 vec3 P=uP[i].xyz;float R=uY[i].w;
 if(aA.y>8.){ // 遠方星球：小的整圈光暈，大的只在向光的邊緣留一層薄薄的空氣
  if(uC[i].w<=0.)return;float d=length(P),n=min(R/d,.95),r=n*projectionMatrix[1][1]*uRes.y*.5/uPx,big=smoothstep(10.,30.,r);
  vec3 C=mat3(viewMatrix)*P/d,X=normalize(cross(C,vec3(0.,1.,0.))),Y=cross(X,C),S=mat3(viewMatrix)*-normalize(uP[i].xyz+uEye);
  float t=n/sqrt(1.-n*n),z=mix(max(6.5*uPx/(projectionMatrix[1][1]*uRes.y*.5),t*1.7),t*1.12,big);q=aA.zw;vK=1.+big;vD=t/z;vS=vec2(dot(S,X),dot(S,Y));vC=uC[i].rgb*uC[i].w;
  vec3 v=C+(X*q.x+Y*q.y)*z,w=transpose(mat3(viewMatrix))*v;gl_Position=projectionMatrix*viewMatrix*vec4(cz(w*d*(1.-(1.-big)*min(1.3*n,.5))),1.);return;}
 float al=uP[i].w*uOn;if(al<=.002)return;
 vec3 o=go(i,aA.y*.5),a=P+o,b=P+go(i,aA.z*.5);vec4 A=viewMatrix*vec4(cz(a),1.),B=viewMatrix*vec4(cz(b),1.);const float n=-.02;
 if(A.z>n&&B.z>n)return;if(A.z>n)A=mix(B,A,(n-B.z)/(A.z-B.z));else if(B.z>n)B=mix(A,B,(n-A.z)/(B.z-A.z));
 vec4 c=projectionMatrix*A,e=projectionMatrix*B;vec2 t=(e.xy/e.w-c.xy/c.w)*uRes*sign(aA.z-aA.y);float l=length(t);t=l>1e-5?t/l:vec2(1.,0.);
 c.xy+=vec2(-t.y,t.x)*aA.w*1.5*uPx*2./uRes*c.w;gl_Position=c;
 vD=aA.y;float w=vD<0.?.2+.8*exp(vD*1.15):.2+.35*exp(-vD*5.); // 走過的那一段比較亮，慢慢淡掉
 // 從側面看，每一圈都疊成同一條橫線，把畫面切成兩半：越接近側面越淡，只留星球剛走過的那一小段
 vec3 pn=normalize(cross(uX[i].xyz,uY[i].xyz));w*=mix(.16*exp(-abs(vD)*14.),1.,smoothstep(.05,.42,abs(dot(pn,a))/max(length(a),1e-4)));
 vC=uC[i].rgb*al*w*smoothstep(1.,5.,length(o)/max(1.5*R,.002*length(uX[i].xyz)))*smoothstep(.5,2.5,length(a)/uUn);}
