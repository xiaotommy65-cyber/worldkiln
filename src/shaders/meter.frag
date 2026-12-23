precision highp float;uniform sampler2D t,uPrev;uniform float uRate;
// 測光：整張畫面撒 100 個點，只算被照亮的部分（太空的黑不算），中央比重高；結果慢慢追上，像眼睛適應明暗
void main(){float s=0.,w=.001;for(int y=0;y<10;y++)for(int x=0;x<10;x++){vec2 u=(vec2(x,y)+.5)/10.,q=u-.5;float l=dot(min(texture2D(t,u).rgb,6.),vec3(.3,.59,.11)),k=smoothstep(.012,.06,l)*exp(-dot(q,q)*3.5);s+=l*k;w+=k;}
 float L=s/w,area=clamp(w/22.,0.,1.),e=mix(1.,clamp(pow(.30/max(L,.01),.55),.44,1.45),area),p=texture2D(uPrev,vec2(.5)).r;if(!(p>.1&&p<4.))p=1.;gl_FragColor=vec4(mix(p,e,uRate),L,area,1.);}
