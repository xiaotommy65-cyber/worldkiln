# 星窯 WORLDKILN

原創的 3D 星球轟炸沙盒：駕駛星際艦在程序生成的銀河中航行並轟炸星球。成品是單一 `index.html`，雙擊即玩、完全離線。

## 原則
- 介面、文件、commit 訊息、回覆都用繁體中文。
- 玩法類型可參考同類遊戲，但名稱、造型、圖示、美術、音效一律原創。
- 不使用外部圖片、音檔或網路資源；畫面靠著色器，聲音靠 Web Audio 合成。
- 沒指定的細節由你挑最爽快的做法，不必停下來問。沒驗證過的事要明說。
- 每個功能一個 commit。未經要求不要 push 或開 PR。

## 檔案
- `index.html`：遊戲全部程式。`<script id="three-bundle">` 是產生的，不要手改，搜尋時請排除（行數很多）。
- `tools/bundle-three.mjs`：重新嵌入 Three.js。用到新的 `THREE.xxx` 或升級版本後必跑，用法在檔案開頭。
- `tests/verify.mjs`：驗收測試；`tests/harness.mjs`：測試工具。
- `SPEC.md` 規格、`UNIVERSE_ALGORITHMS.md` 宇宙演算法與取捨、`MORNING_REPORT.md` 現況與已知限制。

## 測試
`node tests/verify.mjs` 跑全部（約 2 分鐘，需要 Playwright 與 ffmpeg）。小改只跑相關分段，交付前跑全部：

| 改了什麼 | 分段 |
|---|---|
| 武器、傷害、破壞貼圖 | `weapons` |
| 崩解、重建、音效 | `collapse` |
| 艦艇、自由飛行 | `ship` |
| 躍遷、星圖、星系生成、損傷記憶 | `universe` |
| 介面版面、手機操作 | `touch` |
| 調整面板、效能測試 | `tuner` |
| 開檔方式、音檔載入 | `files` |
| 每幀成本 | `perf`（要單獨跑） |

例：`node tests/verify.mjs weapons touch`。雲端環境只有軟體渲染，FPS 沒有參考價值，實際流暢度要請使用者跑遊戲內的效能測試。

## 架構重點
- 渲染原點會移動：有焦點星球時原點是星球中心、單位是星球半徑；否則原點是鏡頭。位置用雙精度存在 `univ.gal`（光年）與 `rig.pos`。
- 主迴圈是 `frame()` → `advance(dt)`。測試設 `WORLDKILN.hold=true` 後自行呼叫 `advance`，結果可重現。
- 用 `WebGLRenderer` 加自寫 GLSL 與後製，沒有 EffectComposer。不要換成 `WebGPURenderer`，它不支援 `ShaderMaterial`。
- 每顆星球的損傷存在 `planet.st`，只在同一次開啟期間保留。

## 手感調整流程
1. 使用者按 P 開面板拉滑桿，貼回「星窯設定 {…}」。
2. 數值是倍率。把它們寫成 `KNOBS` 第四個元素（預設值），使用者就能從新基準再調。
3. 要讓某個新數值可調，在 `KNOBS` 加一列，再於使用處乘上 `TUNE.<id>`。

使用者貼回「星窯效能報告」時，先看「最大的卡頓」：程式時間高代表 JS 太慢，程式時間低但總時間高代表 GPU 或驅動。
