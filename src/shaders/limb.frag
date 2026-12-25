precision highp float;${UNI}varying vec3 vP;${AIR}${SKY}
// 天邊那一圈大氣（地表與雲已經自己套過大氣，這裡只補星球外面）
void main(){gl_FragColor=sky(vP);}
