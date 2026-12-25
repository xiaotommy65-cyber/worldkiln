// 地表用的雜訊：格點上的亂數事先放進 32×32×32 的小立體貼圖（planet.ts 的 grain），顯示卡自己內插，一次讀到四份互不相關的雜訊。
// 比現場算八個角便宜很多（UHD 770：地表每格省約 2 毫秒）。每 32 格重複一次，用在細碎的地方看不出來；烤地形的不要用，會換掉星球的樣子
precision highp sampler3D;uniform sampler3D tN;
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
vec4 vn4(vec3 x){vec3 i=floor(x),f=fract(x);return textureLod(tN,(i+f*f*(3.-2.*f)+.5)/32.,0.);}
float vn(vec3 x){return vn4(x).r;}
float fbm(vec3 p,int o){float a=.5,s=0.,n=0.;for(int i=0;i<9;i++){if(i>=o)break;s+=a*vn(p);n+=a;a*=.5;p=p*2.03+vec3(17.1,9.2,3.7);}return s/n;}
