
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
// 只烤一次的著色器定義 BAKE：次數多加一個永遠是 0 的 uZ，驅動就不會把迴圈整個攤開，編譯快十倍。每一幀都畫的不要用，會變慢
#ifdef BAKE
uniform int uZ;
#define OCT for(int i=0;i<o+uZ;i++){
#else
#define OCT for(int i=0;i<9;i++){if(i>=o)break;
#endif
float fbm(vec3 p,int o){float a=.5,s=0.,n=0.;OCT s+=a*vn(p);n+=a;a*=.5;p=p*2.03+vec3(17.1,9.2,3.7);}return s/n;}
float rdg(vec3 p,int o){float a=.5,s=0.,n=0.;OCT float v=1.-abs(2.*vn(p)-1.);s+=a*v*v;n+=a;a*=.5;p=p*2.03+vec3(7.1,19.2,5.7);}return s/n;}