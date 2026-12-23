precision highp float;varying vec2 vUv;uniform float uKind;
// 可無縫拼接的地表細節：R 高度、GB 坡度（中心 .5）、A 另一組較粗的斑駁。uKind 0 丘陵、1 稜線、2 街區、3 晶面
// 用梯度雜訊；值雜訊的極值會排在格點上，做成稜線時看得出方格
vec2 g2(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);float a=fract((q.x+q.y)*q.z)*6.2831853;return vec2(cos(a),sin(a));}
float gn(vec2 x,float n,float s){vec2 i=floor(x),f=x-i,u=f*f*f*(f*(f*6.-15.)+10.);vec2 a=mod(i,n)+s,b=mod(i+1.,n)+s;
 return .5+.72*mix(mix(dot(g2(a),f),dot(g2(vec2(b.x,a.y)),f-vec2(1.,0.)),u.x),mix(dot(g2(vec2(a.x,b.y)),f-vec2(0.,1.)),dot(g2(b),f-1.),u.x),u.y);}
float H(vec2 u){float n=5.,a=.5,s=0.,w=0.,c=1.;u+=(vec2(gn(u*4.,4.,71.),gn(u*4.,4.,93.))-.5)*.16;
 for(int i=0;i<6;i++){float o=float(i)*37.,v=gn(u*n,n,o);if(uKind>.5){v=1.-abs(2.*v-1.);v*=v*c;c=clamp(v*1.5,0.,1.);}s+=a*v;w+=a;a*=.5;n*=2.;}return s/w;}
vec3 h3(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
// 街區：高低不一的屋頂，中間是街道；A 是每棟不同的深淺
vec2 roof(vec2 u,float n,float s,float w){vec2 x=u*n,i=floor(x),f=x-i;vec3 h=h3(mod(i,n)+s);if(h.z>.5){float c=.35+.3*h.x,k=step(c,f.x);f.x=k>.5?(f.x-c)/(1.-c):f.x/c;h=h3(mod(i,n)+s+7.*(1.+k));}vec2 e=min(f,1.-f);return vec2(smoothstep(w,w*2.2,min(e.x,e.y))*(.25+.75*h.y),h.x);}
// 晶面：每一塊是一個斜面，邊界直接斷開
vec2 gem(vec2 u,float n,float s){vec2 x=u*n,i=floor(x),f=x-i,r=vec2(0.);float a=9.;vec3 k=vec3(0.);for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec2 g=vec2(z,y);vec3 h=h3(mod(i+g,n)+s);vec2 d=g+h.xy-f;float l=dot(d,d);if(l<a){a=l;r=d;k=h;}}return vec2(.5+dot(r,h3(k.xy*91.+s).xy-.5)*1.5+(k.z-.5)*.25,k.z);}
vec2 HK(vec2 u){if(uKind>2.5){vec2 a=gem(u,6.,11.),b=gem(u,15.,37.),c=gem(u,37.,71.);return vec2(a.x*.55+b.x*.30+c.x*.15,a.y*.4+b.y*.35+c.y*.25);}vec2 a=roof(u,6.,5.,.035),b=roof(u,17.,31.,.06),c=roof(u,43.,67.,.09);return vec2(a.x*.42+b.x*.36*step(.1,a.x)+c.x*.22,a.y*.4+b.y*.35+c.y*.25);}
void main(){if(uKind>1.5){float e=1./512.;vec2 k=HK(vUv);vec2 g=vec2(HK(vUv+vec2(e,0.)).x-HK(vUv-vec2(e,0.)).x,HK(vUv+vec2(0.,e)).x-HK(vUv-vec2(0.,e)).x)/(2.*e);gl_FragColor=vec4(k.x,clamp(g*.05+.5,0.,1.),k.y);return;}
 float e=1./512.,h=H(vUv);vec2 g=vec2(H(vUv+vec2(e,0.))-H(vUv-vec2(e,0.)),H(vUv+vec2(0.,e))-H(vUv-vec2(0.,e)))/(2.*e);
 float m=gn(vUv*6.,6.,11.)*.55+gn(vUv*13.,13.,29.)*.3+gn(vUv*29.,29.,47.)*.15;gl_FragColor=vec4(h,clamp(g*.05+.5,0.,1.),m);}
