precision highp float;${UNI}varying vec3 vP;${AIR}
// 繞著星球邊緣的一圈環帶，永遠正對鏡頭。放在地平線那麼遠的地方：地面與山在它前面，自然擋住，不會疊兩次。
// position.x：0 內緣（藏在地面後面一點點）、1 外緣；在大氣裡面時外緣一路包到頭頂
void main(){float d=max(length(uCam),1.0001),th=asin(1./d),A=d>RT?mix(asin(.96/d),asin(min((RT+.002)/d,1.)),position.x):mix(th-.12,3.14159265,position.x);
 vec3 n,s;skyAxis(n,s);vec3 r=n*cos(A)+(s*cos(position.y)+cross(n,s)*sin(position.y))*sin(A);
 vP=uCam+r*max(d*cos(th),.07);gl_Position=projectionMatrix*modelViewMatrix*vec4(vP,1.);}
