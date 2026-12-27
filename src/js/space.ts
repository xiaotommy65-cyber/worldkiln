/* ───────────── 太空共用的資料 ─────────────
   恆星場、恆星、小行星帶、航班的著色器都讀同一份：視線速度、螢幕大小、恆星的時間與亮度 */
import * as THREE from './three';
import * as Sim from '../sim/index';
import { V3 } from './core';
import { SUN } from './render';
import { U } from './planet';

export const quadGeo = (n: number) => {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.instanceCount = n;
  return g;
};
export const viewU = {
  uV: { value: new V3(0, 0, -1) },
  uB: { value: 0 },
  uRes: { value: new THREE.Vector2(1, 1) },
  uPx: { value: 1 },
};
export const sunT = { value: 0 }, // 恆星自己的時間
  sunF = { value: 0 }; // 磁星耀斑的強度
// 頂點著色器裡用的「先算離鏡頭多遠，再照同一條公式壓縮」，和 comp() 一致
export const CZ = `uniform vec3 uEye;uniform float uUn;vec3 cz(vec3 p){p=(p-uEye)/uUn;float d=max(length(p),1e-4);return cameraPosition+p*((d<100.?d:200.-1e4/d)/d);}`;
export const starU = {
  uEye: { value: new V3() },
  uUn: { value: 1 },
  uTime: sunT,
  uFl: sunF,
  uTw: { value: 0 },
  uA: { value: 0 },
};
export const sunLight = U.uSunC;
export const worldLight = Sim.field();
/* 機體、敵機、旗艦共用的環境光（lib-metal.glsl），每幀由 ship.light() 填 */
export const lightU: Record<string, { value: any }> = {
  uSunW: { value: SUN },
  uSunC: { value: new V3(1, 1, 1) },
  uFill: { value: new V3() },
  uEmb: { value: new V3() }, // 岩漿映上來的紅光，ship.ember() 填
  uFd: { value: new V3(0, 0, -1) },
  uTime: { value: 0 },
  tS0: { value: null },
  tS1: { value: null },
  uSkyM: { value: 0 },
  uC0: { value: new THREE.Vector4() },
  uGnd: { value: new V3() },
  uGlow: { value: new V3() },
  uAirC: { value: new V3() },
  uE: { value: new THREE.Matrix3() },
  // 全場共用的光（sim/light.ts），長度 4 一組
  uWL_SH: { value: worldLight.sh },
  uWL_SGDir: { value: worldLight.dir },
  uWL_SGCol: { value: worldLight.col },
  uWL_Base: { value: worldLight.base },
};
