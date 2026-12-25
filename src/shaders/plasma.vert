#define N 28
attribute vec4 aP;attribute vec3 aT,aQ;uniform vec4 uR[N];varying vec4 vR;varying vec2 q;
// 離鏡頭太近的帶子限制在畫面上的寬度，才不會糊滿畫面。aP：帶子中線上的點與半寬；aT：走向。帶子永遠面向鏡頭，只有地上的裂紋（種類 3）貼著地面
void main(){vR=uR[int(aQ.z+.5)];q=aQ.xy;vec3 p=aP.xyz,s=cross(aT,vR.x>2.5&&vR.x<3.5?p:cameraPosition-p);vec3 v=cameraPosition-p;float D=length(v);s/=max(length(s),1e-7);p+=s*q.y*min(aP.w,D*(vR.x<.5||vR.x>4.5&&vR.x<5.5?.05:.09));mat4 M=projectionMatrix*viewMatrix;gl_Position=M*vec4(p,1.);
 // 裂紋畫在原位，但比深度時往鏡頭靠一點，才不會被起伏的地形蓋掉
 if(vR.x>2.5&&vR.x<3.5){vec4 z=M*vec4(p+v*min(.03/D,.5),1.);gl_Position.z=z.z/z.w*gl_Position.w;}}