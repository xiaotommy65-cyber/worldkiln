// 查大氣表（atmosphere.frag 每幀烤一次）。要先有 UNI 與 AIR。q 是星球座標裡看到的那一點，回傳已經乘過透明度的顏色與濃度
uniform sampler2D tSky;
vec4 sky(vec3 q){vec3 n,s,v=q-uCam;skyAxis(n,s);float c=dot(uCam,uCam),l=1./length(v),rr=length(cross(uCam,q))*l,b=dot(uCam,v)*l,u;v*=l;
 if(rr<RG&&b<0.)u=(sqrt(1.-rr/RG)*(SKW*.5-1.)+.5)/SKW;
 else{float x=c>RT*RT?(rr-RG)/(RT-RG):(acos(clamp(-b/sqrt(c),-1.,1.))-asin(min(RG/sqrt(c),1.)))/(3.14159265-asin(min(RG/sqrt(c),1.)));u=(sqrt(clamp(x,0.,1.))*(SKW*.5-1.)+.5)/SKW+.5;}
 v-=n*dot(v,n);float f=acos(clamp(dot(v,s)/max(length(v),1e-6),-1.,1.))*.31830989;return textureLod(tSky,vec2(u,(f*(SKH-1.)+.5)/SKH),0.);}
