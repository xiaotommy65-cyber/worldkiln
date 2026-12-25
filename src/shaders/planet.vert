${UNI}uniform float uWear;
#define LOD ${GFX.map > 2048 ? '3.8' : '2.8'}
varying vec2 vUv;varying vec3 vP;
void main(){vUv=uv;vec3 p=normalize(position);float g=texture2D(tD,fy(uv)).g;if(p.y>uHeal)g=0.;
 float h=textureLod(tA,uv,uWear>0.?LOD:0.).a; // 沖刷過的稜線比網格還細：讀糊一點的那層，輪廓才不會亂跳
 float r=1.+(h-.3)*(uWear>0.?.034:.022)-g*.05;
 for(int i=0;i<${NW};i++){if(uWB[i].w<=0.)continue;float x=(acos(clamp(dot(p,uWA[i].xyz),-1.,1.))-uWA[i].w)/uWB[i].w;r+=exp(-x*x)*.006*min(length(uWB[i].rgb),2.);}
 vec3 q=p*r;for(int i=0;i<3;i++){if(uBH[i].w<=0.)continue;vec3 d=uBH[i].xyz-q;float l=length(d);q+=d/l*uBH[i].w*.075*exp(-l*l*9.);}
 vP=q;gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);}