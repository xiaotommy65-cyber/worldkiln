precision highp float;${UNI}varying vec3 vP;${AIR}${SKY}${RAMP}${EMBER}

// 天邊那一圈大氣（地表與雲已經自己套過大氣，這裡只補星球外面）
void main(){gl_FragColor=sky(vP);
 // 天邊附近的岩漿把空氣映紅：看這條視線最貼近地面的那一點，越高越淡
 if(uHot>0.){vec3 v=normalize(vP-uCam),q=uCam+v*max(-dot(uCam,v),0.);float R=length(q);gl_FragColor.rgb+=ember(uvAt(q/R))*exp(-max(R-1.,0.)*1.4/H)*min(uAir,1.2)*(1.-uCrit)*.55;}}
