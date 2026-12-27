/* ───────────── 一群零件一次畫完 ───────────── */
import * as THREE from './three';
import { scene, setStage } from './render';

/* 一次畫完一群零件：零件在程式裡只是空的 Object3D（位置、大小、要不要顯示照常設定），
   每幀要畫之前才把看得到的收成一份清單，用一道繪圖指令畫完。所以同時有幾顆、每顆幾個零件，都不會多花指令。
   kinds 是各種零件的模型，併成一份；著色器用 aK 挑出這一份要畫哪一種，其餘縮成一點 */
export const PICK = `attribute float aP;attribute vec3 aK;varying float vA;`,
  SKIP = `if(abs(aP-aK.x)>.5){gl_Position=vec4(2.,2.,2.,1.);return;}vA=aK.y;`;
export class Crowd {
  parts: any[] = [];
  mesh: any;
  k: any;
  sorted: boolean; // 半透明的要由遠到近，而且同一種的先畫完
  constructor(kinds: Geo[], mat: any, N: number, order = 0, sorted = false) {
    const g = fuse(kinds);
    this.sorted = sorted;
    this.k = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aK', this.k);
    this.mesh = new THREE.InstancedMesh(g, mat, N);
    this.mesh.N = N;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    setStage(this.mesh, order, true);
    crowds.push(this);
  }
  /** 加一個第 kind 種的零件；a 是它自己的數值（著色器裡的 vA），b 留給各材質用（aK.z） */
  part(kind = 0) {
    const o: any = new THREE.Object3D();
    o.kind = kind;
    o.a = 1;
    o.b = 0;
    this.parts.push(o);
    return o;
  }
  gather(cam: any) {
    let L = this.parts.filter(o => o.visible && o.parent?.visible);
    if (this.sorted && L.length > 1) {
      const e = cam.matrixWorldInverse.elements,
        z = (o: any) =>
          e[2] * o.matrixWorld.elements[12] + e[6] * o.matrixWorld.elements[13] + e[10] * o.matrixWorld.elements[14];
      L = L.sort((a, b) => a.kind - b.kind || z(a) - z(b));
    }
    const n = Math.min(L.length, this.mesh.N);
    for (let i = 0; i < n; i++) {
      this.mesh.setMatrixAt(i, L[i].matrixWorld);
      this.k.setXYZ(i, L[i].kind, L[i].a, L[i].b);
    }
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    this.mesh.instanceMatrix.needsUpdate = this.k.needsUpdate = n > 0;
  }
}
const crowds: { gather(cam: any): void }[] = [];
/** 每次畫圖前也要整理一次的東西：交給它這次的鏡頭 */
export const ahead = (o: { gather(cam: any): void }) => void crowds.push(o);
// 幾份模型併成一份，aP 記每個頂點屬於第幾份。每份要有同樣的頂點資料
function fuse(L: Geo[]) {
  const g = new THREE.BufferGeometry(),
    K: number[] = [],
    I: number[] = [];
  L.forEach((o, k) => {
    const n = K.length,
      c = o.attributes.position.count;
    for (let i = 0; i < c; i++) K.push(k);
    if (o.index) for (const i of o.index.array) I.push(n + i);
    else for (let i = 0; i < c; i++) I.push(n + i);
  });
  for (const [name, a] of Object.entries(L[0].attributes)) {
    const V: number[] = [];
    for (const o of L) for (const x of o.attributes[name].array) V.push(x);
    g.setAttribute(name, new THREE.Float32BufferAttribute(V, a.itemSize));
  }
  g.setAttribute('aP', new THREE.Float32BufferAttribute(K, 1));
  g.setIndex(I);
  return g;
}
scene.onBeforeRender = (_r, _s, cam) => {
  for (const c of crowds) c.gather(cam);
};
