precision highp float;varying vec2 vUv;uniform int uFace;uniform mat3 uW;${NOISE}
// 天空的細節圖，開場烤一次（六面，方向固定）。R 細碎的星點，G、B 把底圖推歪多少，A 雲氣的明暗
vec3 v3(vec3 p){return vec3(vn(p),vn(p.zxy+17.3),vn(p.yzx+41.7))-.5;}
// 一格最多一顆，連旁邊的格子一起看，才不會排成一格一格的。星在球殼上才亮，離開球殼就暗下去，所以亮度自然有高有低
float dots(vec3 p,float s,float k){p=p*s+s;vec3 i=floor(p-.5);float w=1.5/float(${GFX.star})*s,o=0.;for(int a=0;a<8+uZ;a++){vec3 c=i+vec3(a&1,(a>>1)&1,a>>2),h=h33(c+7.);vec3 e=p-c-h;if(h31(c+31.)<k)o=max(o,exp(-dot(e,e)/(w*w))*(.05+.95*pow(h33(c+61.).x,6.)));}return o;}
void main(){vec2 q=vUv*2.-1.;vec3 w=uFace==0?vec3(1.,-q.y,-q.x):uFace==1?vec3(-1.,-q.y,q.x):uFace==2?vec3(q.x,1.,q.y):uFace==3?vec3(q.x,-1.,-q.y):uFace==4?vec3(q.x,-q.y,1.):vec3(-q.x,-q.y,-1.);
 w=normalize(w);vec3 d=uW*w*vec3(1.,2.1,1.); // 順著銀河面拉長
 vec3 a=v3(d*3.1),b=v3(d*8.+a*2.2),c=v3(d*21.+b*2.4),m=a*.5+b*.34+c*.2;
 vec3 p=d*6.5+a*1.5+b*.9;float n=fbm(p,7),r=rdg(p*1.35+9.,6),f=clamp(.5+(n-.5)*1.9-(r-.42)*.75,0.,1.);
 vec3 t=mat3(.36,.48,-.8,-.8,.6,0.,.48,.64,.6)*w;float s=dots(t,170.,.34)+dots(t.yzx,110.,.26)+dots(t.zxy,70.,.16)*1.3; // 轉個角度，格子才不會和六面的邊對齊
 gl_FragColor=vec4(min(s,1.),clamp(m.xy+.5,0.,1.),f);}
