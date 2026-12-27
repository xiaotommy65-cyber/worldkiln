#define N 32
attribute vec4 aP;attribute vec3 aT,aQ;uniform vec4 uR[N],uX[N];uniform float uK[N];varying vec4 vR;varying vec3 vK;varying vec2 q;
// aP：帶子中線上的點與半寬；aT：走向。平常永遠面向鏡頭；uX.xyz 有值的（盤、環、貼地的塵）躺在垂直於它的平面上，裂紋（種類 3）貼著地面。離鏡頭太近的限制在畫面上的寬度，才不會糊滿畫面
void main(){int i=int(aQ.z+.5);vR=uR[i];vec4 X=uX[i];vK=vec3(uK[i],X.w,X.x);q=aQ.xy;float k=vR.x;vec3 p=aP.xyz,v=cameraPosition-p,s=k>7.5&&k<8.5?cross(aT,v):dot(X.xyz,X.xyz)>.5?cross(aT,X.xyz):cross(aT,k>2.5&&k<3.5?p:v);float D=length(v);s/=max(length(s),1e-7);
 p+=s*q.y*min(aP.w,D*(k<.5||k>4.5&&k<5.5?.07:k<6.5?.12:.7));mat4 M=projectionMatrix*viewMatrix;gl_Position=M*vec4(p,1.);
 // 貼在地上的畫在原位，但比深度時往鏡頭靠一點，才不會被起伏的地形蓋掉
 if(k>2.5&&k<3.5||k>7.5){vec4 z=M*vec4(p+v*min((k<3.5||k>10.5?.03:.12)/D,.5),1.);gl_Position.z=z.z/z.w*gl_Position.w;}}
