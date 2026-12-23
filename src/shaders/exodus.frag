varying vec2 vQ;varying vec4 vK;varying float vH,vA;uniform vec3 uSunC;uniform float uT;${NOISE}
void main(){if(vA<=0.)discard;float ev=vK.w;
 if(vK.z>.5){float d=length(vQ),c=exp(-d*d*13.)+.10*exp(-d*d*3.);c*=1.-smoothstep(.75,1.,d);vec3 k=mix(vec3(2.3,2.,1.5),vec3(3.3,2.3,1.35)*(.85+.15*sin(uT*31.+vK.y*90.)),ev);gl_FragColor=vec4(k*c*vA,0.);return;}
 float x=vQ.x,y=vQ.y,n=ev>.5?vn(vec3(x*x*26.+vK.y*50.,y*1.6,vK.y*9.)):.6,b=(1.-y*y);b*=b;
 // 越高空氣越薄，尾煙散得越淡
 float a=ev>.5?(.42+.58*n)*pow(1.-x,1.05)*exp(-vH*1.7):.20*(1.-x);a*=b*vA;
 vec3 c=uSunC*(.045+.80*vK.x)*mix(vec3(.80,.86,.95),vec3(1.),n)+vec3(.010,.014,.022);
 float f=ev*exp(-x*17.)*b*vA;gl_FragColor=vec4(c*a+vec3(3.4,1.35,.38)*f+(1.-ev)*vec3(.95,.72,.42)*a*(1.-.7*vK.x),a);}
