// 岩漿的餘光：雲底、地面、天邊共用，要先有 UNI
// 光從厚度 t 的雲底透上來剩多少：薄的亮、厚的暗而且偏紅（蒙地卡羅擬合）
vec3 seep(float t){return 4.5*(1.-exp(-vec3(.316,.294,.247)*t))*exp(-vec3(.118,.233,.395)*t)/(1.+1.03*t);}
// 這個方向附近的岩漿有多少光照過來（halo.frag 每幀烤的小圖）；岩漿都冷了就不讀
#define ember(u) textureLod(tHalo,u,0.).rgb
