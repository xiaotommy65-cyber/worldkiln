// 全場共用的光（光學互鎖引擎）：一份底光加三團柔光，數值由 sim/light.ts 每幀算好放進 uWL_*。不讀任何貼圖
// 係數由物理積分擬合而來，不要手動調；要調亮暗請調使用它的著色器
uniform vec4 uWL_SH[7];
uniform vec4 uWL_SGDir[3];
uniform vec4 uWL_SGCol[3];
uniform vec4 uWL_Base[3];
// 粗糙面從四面八方收到的光。整個環境都是 1 時剛好得到 1
vec3 worldDiffuse(vec3 n) {
  vec4 vN = vec4(n, 1.0);
  vec3 x1 = vec3(dot(uWL_SH[0], vN), dot(uWL_SH[1], vN), dot(uWL_SH[2], vN));
  vec4 vB = n.xyzz * n.yzzx;
  vec3 x2 = vec3(dot(uWL_SH[3], vB), dot(uWL_SH[4], vB), dot(uWL_SH[5], vB));
  float vC = n.x * n.x - n.y * n.y;
  return max(x1 + x2 + uWL_SH[6].rgb * vC, vec3(0.0));
}
// 粗糙面反射到的環境，不必讀貼圖：粗糙度把每團柔光攤得更開、總量不變。光滑的面仍要用 envLight，柔光拼不出清楚的倒影
// 三團一起算，每個像素只要一次 exp
vec3 worldSpec(vec3 R, float rough) {
  float a = rough * rough, w = .5 / max(a * a, .001);
  vec3 l = vec3(uWL_SGDir[0].w, uWL_SGDir[1].w, uWL_SGDir[2].w), k = w / (l + w);
  vec3 g = exp(l * k * (vec3(dot(R, uWL_SGDir[0].xyz), dot(R, uWL_SGDir[1].xyz), dot(R, uWL_SGDir[2].xyz)) - 1.)) * k;
  return mix(uWL_Base[1].rgb, uWL_Base[0].rgb, .5 + .5 * dot(R, uWL_Base[2].xyz)) + uWL_SGCol[0].rgb * g.x + uWL_SGCol[1].rgb * g.y + uWL_SGCol[2].rgb * g.z;
}
// 粗糙金屬從某個角度看，總共反射回多少光（.x 全部，.y 只在斜角才有的那份）
vec2 ggxDirAlbedo(float muRaw, float roughRaw) {
  float u = clamp(muRaw, 0.01, 1.0);
  float r = clamp(roughRaw, 0.02, 1.0);
  float a = r * r;
  float a2 = a * a;
  float tE = a / (u + 1.27051 * a);
  float t1mt = tE * (1.0 - tE);
  float tu = tE * u;
  float nBody = 0.96582 + 3.99609 * u + -0.5542 * r + -2.95898 * u * r;
  float dBody = max(1.0 + 0.51855 * u + 0.25244 * r, 0.25);
  float nGrz = 0.22266 * t1mt + 1.47363 * t1mt * r + -0.74561 * tu + -0.27686 * tE * r + -0.2937 * tE * tE * r;
  float dGrz = max(1.0 + -0.224 * tE + -0.41577 * r + 0.51318 * tu, 0.25);
  float E = clamp(1.0 - (a2 * (nBody / dBody) + nGrz / dGrz), 0.05, 1.0);

  float m = 1.0 - u;
  float m2 = m * m;
  float m5 = m2 * m2 * m;
  float tB = a / (u + 1.98926 * a);
  float nB1 = 1.0 + -0.88623 * tB + -0.61621 * r;
  float dB1 = max(1.0 + -0.68896 * tB + -0.9541 * tB * tB + -0.79932 * r + 5.23438 * tB * r, 0.25);
  float nB2 = -0.1731 + 0.35425 * m + -0.08826 * tB;
  float dB2 = max(1.0 + -0.77832 * r + 5.08594 * tB, 0.25);
  float EB = clamp(m5 * (nB1 / dB1) + (a * r * nB2) / dB2, 0.0, E);
  return vec2(E, EB);
}
// 粗糙表面多次反彈補回來的倍率，E 是 ggxDirAlbedo(...).x。直射光與環境光都乘它
vec3 worldGain(vec3 F0, float E) { return 1. + F0 * (1. / E - 1.); }
// 環境光該反射幾成。全反射的金屬不論多粗都剛好是 1
vec3 worldEnv(vec3 F0, vec2 e) { return (F0 * (e.x - e.y) + e.y) * worldGain(F0, e.x); }
