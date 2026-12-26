// 頭盔顯示：每一筆是一小塊四角形，屬於某一組（uG 位置、大小、濃淡，uR 轉角與點亮進度）；第 7 種是包著駕駛員的刻度環，跟著真的方向轉
precision highp float;
attribute vec4 aB,aK,aP,aE;
uniform vec4 uG[12],uR[12];uniform float uH[12],uV[16],uJ,uTime;uniform vec2 uS;uniform mat4 uVP;uniform mat3 uM[3];
varying vec2 vP;varying vec4 vK,vA,vE;varying float vO,vF,vT,vB,vS,vH;
void main(){
 int g=int(aK.w+.5);vec4 G=uG[g],R=uR[g];vK=aK;vA=aP;vE=aE;
 vF=aK.z<-.5?1.:uV[int(aK.z+.5)];vT=aE.z<-.5?0.:uV[int(aE.z+.5)];vO=G.w;vS=G.z;vH=uH[g];vB=clamp((R.w*1.6-aE.w)/.6,0.,1.);
 vP=aB.xy+position.xy*aB.zw;
 if(G.w<.004||vB<=0.||(aK.x>4.5&&aK.x<5.5&&(vF<=0.||vF>=1.))){gl_Position=vec4(2.,2.,2.,1.);return;}
 if(aK.x>6.5){float a=aB.x,s=position.y*aB.w;vP=vec2(a,s);gl_Position=uVP*vec4(uM[int(aE.x+.5)]*vec3(cos(a)*cos(s),sin(s),sin(a)*cos(s)),1.);gl_Position.z=0.;return;}
 vec3 q=vec3(vP*G.z+position.xy*8.,0.);vP=q.xy/G.z;
 float c=cos(R.z),s=sin(R.z);q.xy=mat2(c,s,-s,c)*q.xy;
 c=cos(R.y);s=sin(R.y);q=vec3(q.x*c,q.y,q.x*s);
 c=cos(R.x);s=sin(R.x);q=vec3(q.x,q.y*c-q.z*s,q.y*s+q.z*c);
 float w=1.-q.z/900.;vec2 p=G.xy+q.xy/w;
 p.x+=uJ*26.*(fract(sin(floor(p.y/17.)*12.9+floor(uTime*24.)*7.1)*437.5)-.5);
 vec2 n=vec2(p.x/uS.x*2.-1.,1.-p.y/uS.y*2.);gl_Position=vec4(n*w,0.,w);
}
