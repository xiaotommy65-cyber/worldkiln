// 擺在太空裡的外部模型：沒有骨頭、沒有關節，兩套機體材質（ship.frag、foe.frag）都接得上
attribute float aM;attribute vec3 aN,aG;attribute vec4 aE;varying float vM,vB,vA,vH;varying vec3 vO,vW,vS,vN,vG,vQ;varying vec4 vE;
void main(){vM=aM;vB=31.;vA=1.;vH=0.;vQ=vS=vec3(0.);vO=position;vE=aE;mat3 r=mat3(modelMatrix);vN=r*aN;vG=r*aG;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz-cameraPosition;gl_Position=projectionMatrix*viewMatrix*w;}
