/* ───────────── GLSL 共用 ───────────── */
const NOISE = `/*@glsl lib-noise.glsl*/`;
const METAL = `/*@glsl lib-metal.glsl*/`;
const RAMP = `/*@glsl lib-ramp.glsl*/`;

/* ───────────── 程序化烘焙（地表 A/B、雲、CPU 查表） ───────────── */
const FSQ_V = `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const BAKE_F = `/*@glsl bake.frag*/`;
