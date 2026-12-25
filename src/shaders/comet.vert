attribute vec4 aA;uniform vec3 uP,uD,uB;uniform vec4 uL;uniform float uUn,uPx;uniform vec2 uRes;varying vec3 vS;varying float vK,vF,vW;
// uP 彗核離鏡頭多遠、uD 背對恆星的方向、uB 塵埃尾彎過去的方向、uL 彗髮半徑與兩條尾巴的長度。離鏡頭多遠就照 comp() 壓縮多少
vec3 cz(vec3 p){p/=uUn;float d=max(length(p),1e-4);return cameraPosition+p*((d<100.?d:200.-1e4/d)/d);}
vec3 path(float u){return aA.z<1.5?uD*uL.y*u:uD*uL.z*u*(1.-.18*u)+uB*uL.z*u*u*.34;}
void main(){vK=aA.z;vW=1.;float d=length(uP),pix=d/(projectionMatrix[1][1]*uRes.y*.5)*uPx;
 if(vK<.5){vec3 z=uP/d,x=normalize(cross(z,vec3(0.,1.,0.))),y=cross(x,z);float r=max(uL.x,pix*7.);vS=vec3(aA.xy,uL.x/r);vF=smoothstep(.3,7.,d/uL.x)*.94+.06;gl_Position=projectionMatrix*viewMatrix*vec4(cz(uP+(x*aA.x+y*aA.y)*r),1.);return;}
 float u=aA.x*aA.x;vec3 P=uP+path(u),t=normalize(path(u+.01)-path(max(u-.01,0.))),e=cross(t,normalize(P));float l=length(e);e/=max(l,1e-4);
 float w=vK<1.5?uL.x*.5+uL.y*.045*pow(u,.8):uL.x*.7+uL.z*.17*pow(u,.75);w=max(w,length(P)/(projectionMatrix[1][1]*uRes.y*.5)*uPx*1.4);
 vW=w;vS=vec3(u,aA.y*w,l);vF=smoothstep(0.,.35,l)*smoothstep(.4,3.,length(P)/w)*smoothstep(0.,2.5,length(P-uP)/uL.x+.02*d/uL.x);gl_Position=projectionMatrix*viewMatrix*vec4(cz(P+e*aA.y*w),1.);}
