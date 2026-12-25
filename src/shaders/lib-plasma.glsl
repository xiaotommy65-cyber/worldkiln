
// 電漿的顏色：0 電青、1 電紫、2 白熾。和 plasma.ts 的 plasmaC() 是同一條，兩邊要一起改
vec3 plasma(float t){return mix(mix(vec3(.03,1.15,1.6),vec3(.62,.24,1.9),smoothstep(.1,1.,t)),vec3(2.5,2.7,3.3),smoothstep(1.,2.,t));}