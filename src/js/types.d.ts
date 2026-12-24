/* 全專案共用的型別。src/js 的檔案共用同一個作用域，所以這裡的名字在每個檔案都能直接用；組裝時不會輸出任何東西。 */
import type * as T from 'three';
import type { OrbitControls as Orbit } from 'three/examples/jsm/controls/OrbitControls.js';

declare global {
  /** 純邏輯，內容在 src/sim */
  const Sim: typeof import('../sim/index');
  const THREE: typeof T & { OrbitControls: typeof Orbit };
  /** 除錯與自動驗證用的入口，內容在 99-boot.ts */
  var WORLDKILN: any;
  type V2 = T.Vector2;
  type V3 = T.Vector3;
  type V4 = T.Vector4;
  type Quat = T.Quaternion;
  type M3 = T.Matrix3;
  type M4 = T.Matrix4;
  type Color3 = T.Color;
  type Obj3 = T.Object3D;
  type Group3 = T.Group;
  type Mesh3 = T.Mesh<any, any>;
  type Geo = T.BufferGeometry;
  type ShaderMat = T.ShaderMaterial;
  type Tex = T.Texture;
  type DataTex = T.DataTexture;
  type RT = T.WebGLRenderTarget;
}
