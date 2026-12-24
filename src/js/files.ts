/* 這一版有哪些外部檔案：'models/x.glb' → 帶著內容雜湊的實際檔名。組裝時由 build.mjs 照 models/、music/ 的內容填入，
   所以沒放的檔案一開始就知道沒有，不會白抓一次；單檔版是空的。 */
export const FILES: Record<string, string> = {};
