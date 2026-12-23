// 大氣共用：半徑 1 的星球外包一層厚度刻意誇大約 10 倍的空氣。tAir：RGB 多重散射、A 到太陽的光程
const float RT=1.1,H=.017;
vec2 airUV(float R,float c){return vec2(.5+.5*sign(c)*sqrt(abs(c)),sqrt(clamp((R-1.)/(RT-1.),0.,1.)))*vec2(63./64.,31./32.)+vec2(.5/64.,.5/32.);}
vec3 airB(){vec3 t=mix(uAtm,vec3(.55,.38,.26),uFrac*.55);return t*t*uAir*(.085+.12*uFrac)/H;}
