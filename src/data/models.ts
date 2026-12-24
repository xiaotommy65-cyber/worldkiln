/* 外部 3D 模型。檔案放在專案根目錄的 models/，這裡加一筆就會用上；檔案缺了、壞了，就維持內建的造型。
   .wkm 是烤好的格式（小、載入快，用 node tools/model.mjs 從 .glb 轉），.glb 是原始檔，直接放也能用，但第一次要多抓一個讀檔器。
   零件的材質看 glTF 材質的名字，見 PAINTS；不認得的名字就用它自己的顏色與貼圖。 */
export type Skin = 'ship' | 'foe';
export interface ModelDef {
  id: string;
  /** models/ 底下的檔名 */
  file: string;
  /** 換掉哪一個內建造型。不填就只登記，由程式用 models.place(id, …) 擺進太空 */
  slot?: SlotName;
  /** 用哪一套機體材質；有 slot 時跟著 slot */
  skin?: Skin;
  /** 只在這幾個恆星系用（恆星代號），離開就釋放。不填就是到處都用 */
  stars?: string[];
  /** 最長那一邊多長。不填：有 slot 就和內建造型一樣大，沒有就是 1。.wkm 在轉檔時就定好了，這三項不再看 */
  size?: number;
  /** 轉幾度（x、y、z）。遊戲的機頭朝 -Z、glTF 習慣朝 +Z，所以預設 [0, 180, 0] */
  turn?: [number, number, number];
  /** foe 材質的塗裝：0 氧化紅、1 聯邦藍灰、2 旗艦。擺進太空的才看，敵機照戰場的塗裝 */
  livery?: 0 | 1 | 2;
}
/* 插槽：用哪一套材質、內建造型的最長邊與中心（自動縮放、對齊用）。
   關節（joints 是最大的編號）：glTF 節點名字結尾寫 @數字，就跟著那個關節動。mech 1 左臂 2 右臂 3 4 腿；flagship 是零件編號；ship 是骨頭 0–7、20–24 */
export const SLOTS = {
  ship: { skin: 'ship', joints: 24, size: 0.422, at: [0, 0, -0.001] },
  jet: { skin: 'foe', joints: 0, size: 0.206, at: [0, 0.0107, -0.0093] },
  mech: { skin: 'foe', joints: 4, size: 0.3638, at: [0, -0.0181, 0.014] },
  swarm: { skin: 'foe', joints: 0, size: 0.1045, at: [-0.0114, 0.011, -0.0115] },
  boat: { skin: 'foe', joints: 0, size: 0.221, at: [0, 0.0094, -0.0015] },
  aegis: { skin: 'foe', joints: 0, size: 0.2488, at: [0, 0.0233, 0.003] },
  seeker: { skin: 'foe', joints: 0, size: 0.0655, at: [0, 0, -0.0013] },
  flagship: { skin: 'foe', joints: 6, size: 2.29, at: [0.0508, 0.0602, -0.045] },
} satisfies Record<string, { skin: Skin; joints: number; size: number; at: [number, number, number] }>;
export type SlotName = keyof typeof SLOTS;
/* 材質名字 → 著色器裡的編號。paint 主色、accent 副色、trim 點綴、metal 暗金屬、polish 拋光、glow 發光、engine 噴口、window 窗 */
export const PAINTS: Record<Skin, Record<string, number>> = {
  ship: { paint: 0, accent: 1, trim: 6, metal: 5, polish: 9, glow: 2, engine: 3, window: 4 },
  foe: { paint: 0, accent: 4, trim: 4, metal: 1, polish: 1, glow: 3, engine: 2, window: 3 },
};
export const MODELS: ModelDef[] = [];
