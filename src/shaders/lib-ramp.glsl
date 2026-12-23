
vec3 hot(float t){t=max(t,0.);return vec3(1.,.075,.008)*smoothstep(.02,.4,t)*1.3+vec3(1.15,.42,.05)*smoothstep(.3,.75,t)*2.1+vec3(1.,.85,.5)*smoothstep(.72,1.08,t)*3.4;}