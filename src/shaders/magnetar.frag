uniform vec4 uX;void main(){vec3 d=normalize(vR);float od=dot(uO,d);vec3 P=uO-d*od;float im=length(P),fl=uX.z,ag=uX.y;vec3 c=vec3(.30,.95,.60)*(exp(-im*.9)*.32+exp(-im*.22)*.06);
 // 星震：地殼裂開的那一刻，一團火球貼著磁力線亮起來，再往外推出一圈越來越薄的殼
 vec3 u=P/max(im,1e-3);float n=fbm(u*2.6+vec3(0.,ag*.5,0.),4);c+=vec3(1.35,.30,.30)*exp(-im/(1.2+1.9*fl))*fl*(.25+1.3*n*n);
 float rw=1.2+ag*11.*exp(-ag*.10),wd=.10*rw+.35,z=(im-rw)/wd,fd=exp(-ag*.75)*step(ag,8.);c+=vec3(1.25,.38,.36)*(exp(-z*z)*(.35+1.2*smoothstep(.35,.75,n))+exp(-z*z*22.)*.55)*fd;
 c+=vec3(.9,.25,.22)*fd*.20*smoothstep(rw,rw*.3,im)*(.4+n);
 if(od>0.)c*=.0;gl_FragColor=vec4(c*smoothstep(44.,24.,im),0.);}
