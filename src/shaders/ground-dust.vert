// 塵土與碎塊：aP 位置與大小、aQ (多老 0–1, 亂數, 轉角, 濃度)、aC 顏色
attribute vec4 aP,aQ;attribute vec3 aC;varying vec2 q;varying vec4 vQ;varying vec3 vC,vP;
void main(){q=position.xy;vQ=aQ;vC=aC;float c=cos(aQ.z),s=sin(aQ.z);vec4 e=viewMatrix*vec4(aP.xyz,1.);vP=aP.xyz;e.xy+=mat2(c,s,-s,c)*q*aP.w;gl_Position=projectionMatrix*e;{vec4 k=projectionMatrix*vec4(e.xy,min(e.z+aP.w*.55,-1.),1.);gl_Position.z=k.z/k.w*gl_Position.w;} // 往鏡頭挪半團再比前後，才不會在牆上切出一條直線
 if(aQ.w<=0.)gl_Position=vec4(2.,2.,2.,1.);}
