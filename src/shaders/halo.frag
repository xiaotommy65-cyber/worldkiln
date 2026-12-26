precision highp float;${UNI}varying vec2 vUv;
// 岩漿的餘光：把熱度圖往四周暈開，雲、地面、天邊各查一次就好，不必每個像素自己讀好幾點。RG 是近處、BA 是大範圍；G、A 是反物質的藍
void main(){float a=(vUv.x)*6.2831853,b=(vUv.y-.5)*3.14159265;vec3 p=vec3(-cos(a)*cos(b),sin(b),sin(a)*cos(b)),x=normalize(cross(abs(p.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.),p)),y=cross(p,x);
 vec2 n=glow(vUv),f=n*.10;n*=.2; // 四圈由密到疏，越遠越淡
 for(int i=0;i<28;i++){float k=float(i),r=i<6?.022:i<14?.05:i<21?.10:.17,t=k*2.39996+r*40.;vec2 h=glow(uvAt(normalize(p+(x*cos(t)+y*sin(t))*r)));if(i<14)n+=h*(i<6?.08:.04);f+=h*(i<6?.045:i<14?.034:i<21?.028:.024);}
 gl_FragColor=vec4(n,f);}
