/* ───────────── 背景執行緒 ─────────────
   把一段程式文字開成 Worker。瀏覽器不支援時回傳 null，由呼叫的人在主執行緒做。
   單檔版與 file:// 都要能用，所以不另外出檔案；函式用 `${fn}` 接進來，裡面不能用到函式外的東西。 */
export const crew = (code: string, got: (data: any) => void, bad: () => void): Worker | null => {
  try {
    const u = URL.createObjectURL(new Blob([code], { type: 'text/javascript' })),
      w = new Worker(u);
    w.onmessage = e => got(e.data);
    w.onerror = e => {
      e.preventDefault();
      w.terminate();
      bad();
    };
    // 內容要等它真的讀進去才能收回網址
    setTimeout(() => URL.revokeObjectURL(u), 10000);
    return w;
  } catch {
    return null;
  }
};
/** 主執行緒有沒有讓瀏覽器喘口氣：測試與拍照會一口氣跑很多幀，那樣永遠等不到背景的結果，就不要等。
    回傳的函式在最多 n 次詢問內回答「還值得等」 */
export const patience = (n: number) => {
  let air = false;
  Promise.resolve().then(() => (air = true));
  return () => air && n-- > 0;
};
