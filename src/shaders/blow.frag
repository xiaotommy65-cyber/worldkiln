precision highp float;${UNI}varying vec2 vUv;
// 衝擊波把雲推成什麼樣：一列是一道震波，橫的是離爆心多遠（到前緣外面四個厚度為止）。每幀只算 256×8 點，雲的像素查一次就好。
// 式子由球面爆震的數值模擬擬合而來（使用者的著色器實驗室），雲被往外推、在前緣堆高，總量不變；這裡改用真正的 sin。
// R 原本在幾成遠的地方、G 變濃幾倍、B 從空腔到前緣外的進度（0–1）、A 花紋被壓扁幾倍
void main(){int i=int(gl_FragCoord.y);float R=max(uWA[i].w,.01),w=max(uWB[i].w,.004),I=min(length(uWB[i].rgb)*.72,1.),th=max((gl_FragCoord.x-.5)/255.*(R+4.*w),1e-4);if(uWB[i].w<=0.){gl_FragColor=vec4(1.,1.,1.,1.);return;}
 float ro=1./(R+w),qr=max(1.-th*ro,-2.),qh=sqrt(qr*qr+.0064),q=.5*(qr+qh),s=1./(1.+exp(-clamp(1.6*(th-R)/w+2.,-10.,10.))),f=s*s,df=3.2*f*(1.-s)/w;
 float g=clamp(1.-.071*R*R-3.36*min(w/R,.5),.25,1.4)*I*(.636+.819*I)/(1.-.56*I),k=1./(1.-(.92-.338*I)*min(q,1.)),cav=exp(-g*q*(k+.4*q)),u=1.-(1.-f)*(1.-cav),z=u+th*(df*(1.-cav)+(1.-f)*g*(k*k+.8*q)*cav*.5*(1.+qr/qh)*ro);
 float J=sin(min(u*th,3.1415))/max(sin(min(th,3.13)),.01)*z; // 被拉得太開的雲讓熱氣蒸掉，火口上空才會真的清空
 gl_FragColor=vec4(u,clamp(J,.02,2.4)*smoothstep(.3,.85,u),s,z);}
