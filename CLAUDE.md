# 星窯 WORLDKILN

原創的 3D 星球轟炸沙盒：駕駛星際艦在程序生成的銀河中航行並轟炸星球。**新對話先讀 `HANDOFF.md`**（做到哪、使用者的偏好、下一步），做完一段工作就更新它，過時的直接刪掉。

這份只寫三種東西：不能碰的紅線、程式裡看不出來的坑、改了什麼要跑哪些測試。各檔案在做什麼寫在該檔開頭。型別檢查與測試會自動擋下的事不寫在這裡。

## 紅線
- 介面、文件、commit、回覆都用繁體中文。名稱、造型、美術、音效一律原創，可參考同類遊戲的玩法。
- 這個專案是公開的：不要把使用者的信箱、學校或其他個人資料寫進任何檔案或 commit。
- 不換 WebGPU，也不用 EffectComposer；維持 `WebGLRenderer` 加自寫 GLSL。畫面不可退步，目標是內建顯示卡的筆電與手機 60 FPS。
- 宇宙生成的亂數取用順序不能動，要加東西用獨立雜湊（`seed` 分段守著），否則每顆星都會變。`UNIVERSE_ALGORITHMS.md`、`RENDERING.md` 記著取捨，改那兩塊之前先讀。
- 寫進存檔的 id（武器、成就、星球、事件、恆星型態）不能改名。
- 第一版的舊存檔（`worldkiln.save`、資料庫 `worldkiln`）不讀、不改、不刪。
- 音檔只收 CC0，出處寫 `sfx/CREDITS.md`。
- 每個功能一個 commit。不要開 PR，除非使用者要求。推 `main` 會自動上線，要不要上線不確定就先問。
- 沒指定的細節由你挑最爽快的做法，不必停下來問。沒驗證過的事要明說。
- 不要再新增 `.md`：現況與坑寫 `HANDOFF.md`，規則寫 `SPEC.md`，做完的事寫在 commit。

## 結構
- `src/data/` 純資料 → `src/sim/` 純邏輯 → `src/js/` 畫面、聲音、介面。只能往下 import。`src/sim` 不碰 Three.js 與瀏覽器，要發聲、爆炸時呼叫 port。
- `src/js/` 是互相 import 的模組。**載入當下只能用底層的**（core、state、render、planet、space、fx、pool、spring、range），其餘等 `init()`、`join()`、事件或第一幀才用，否則載入順序一變就壞。`wire.ts` 把遊戲現況接給 `range`。
- 發生了什麼事用 `emit('對象.發生的事')` 說一次，清單在 `src/sim/bus.ts`；統計 `tally`、電文 `notices`、震動 `haptics`、聲音與衝擊 `feel`、無線電 `radio` 各自訂閱。訂閱的只能演出或記錄，不能改規則。
- 第一個畫面用不到的大塊放 `late.ts`，用到才下載。
- 著色器在 `src/shaders/`，當模組 import；`${名字}` 由 `glsl.ts` 接進來。不要排版它們。
- 武器一次出手是一個 `Sim.Strike`：`step(dt)` 回傳 `false` 就是結束。畫面用 `run(o, draw, end)` 讀它的位置來畫。
- 還留在 `src/js/` 的規則：小行星帶 `belt`、撤離船 `exodus`、氣流與掠地 `flight`、換裝節奏 `input` 與 `rack`、成就 `store`。改到時順手往下搬。

## 指令
| 指令 | 用途 |
|---|---|
| `npm run build` | 組裝網站版到 `dist/`（不進版本庫）。`build:watch` 自動重組、`build:raw` 不壓縮、`build:single` 另外產生雙擊即玩的 `worldkiln.html` |
| `npm run check` | 改完必跑：只跑受影響的測試。`-- --all` 是上線前的完整驗收 |
| `npm run merge -- 分支…` | 在 `.cache/merge/` 試合併：說出哪裡衝突，字型自動重產。不動目前的資料夾 |
| `npm run trial -- 標題` | 做試玩頁到 `.cache/trial/`，一定帶錄音；照 `files.json` 發佈 |
| `npm run live` | 逐檔確認公開網站是不是和這份一樣 |
| `npm test -- 分段…` | 驗收測試；不加分段跑全部。`test:smoke` 是 core 與 render |
| `npm run gallery -- 代號…` | 把武器、星球、恆星、機體拼成 `.shots/gallery.png`。改了外觀就跑，自己先看過 |
| `npm run shots` | 桌機、直向、橫向一次拍齊。改了介面就跑 |
| `node tools/film.mjs 段落…` | 連拍一整段過程（抵達、躍遷、低空、毀滅、重播…），直向與橫向各一排。改鏡頭或過場前後都要跑，`--vs 舊版資料夾` 上下對照 |
| `npm run cost -- 場景 --vs 舊版資料夾` | 比較繪圖成本與畫面差異。改著色器前後要跑，單獨跑 |
| `npm start` | 使用者電腦上用：開遊戲與展示間。在那裡工作先讀 `DESKTOP.md` |
| `python3 tools/bundle-fonts.py` | 介面用到新的字時重跑，組裝時會警告 |
| `node tools/model.mjs 檔案.glb --slot ship` | 外部模型轉成 `.wkm`。規則在 `src/data/models.ts` |

會壓縮變數名：不要依賴 `函式.name`；把函式轉成文字丟給 Worker 時（`carve.ts`、`moonskin.ts`、`patches.ts`、`store.ts` 的 `packer`），裡面不能用到函式外的東西。

## 測試
**改完就跑 `npm run check`**：先看格式、型別、純邏輯，再依改到的檔案挑受影響的分段；內容沒變、之前通過的直接沿用，所以修好再跑只會跑還沒過的。**上線前跑 `npm run check -- --all`**，全部分段都要通過。

- 哪個檔案對應哪些分段寫在 `tests/affected.mjs`，新增原始檔要補一筆（`test:sim` 會提醒）。分段在 `verify.mjs` 的 `PARTS`，調度在 `run.mjs`；同時最多三個瀏覽器，不要另外再開。
- 分段預設**不畫 3D**，快很多：要看畫面的那幾項前後用 `g.draw(1)`、`g.draw(0)` 包起來，忘了會直接失敗。看畫面的主力是 `render`、`core`、`exotic`，改了外觀一定要跑。
- 畫面上只印沒過的項目，全文在 `.cache/logs/分段.log`。失敗會附亂數種子，`WK_SEED=種子 npm test -- 分段` 可以照樣重來；偶爾才失敗的用 `npm test -- 分段 --repeat 6` 抓。**偶發失敗要找根因**，不要重跑到過為止。
- **寫檢查要等條件，不要等秒數**：用 `waitForFunction` 等到那件事發生（至少肯等一分鐘），量「沒有在做某事」就數幀。本機過、GitHub 沒過時，用 `WK_SLOW=1 npm test -- 分段 另外兩段` 模擬慢機器（全部擠在一個核心，要湊三段一起跑才夠慢）。
- GitHub 上內容一樣、已經通過的分段會直接沿用：先在分支跑完整測試（nightly.yml，各分支可以同時跑），全過再推 `main`，兩三分鐘就驗收完。每晚那次一律全部重跑。
- 地表烘焙的結果存在 `.cache/bakes/`（`bakes.mjs`），著色器或參數不同會自己重算；懷疑它時設 `NOCACHE=1`。
- 拍照用的工具一律 `start({ blind: true })` 加 `photo()`：只畫要拍的那一張，快一倍。
- 雲端只有軟體渲染，FPS 沒有參考價值，流暢度要請使用者跑遊戲內的效能測試。
- 預設 `wear=0` 不做地形沖刷；改到它跑 `wear`，要看畫面用 `WEAR=2`（當場算完）跑 `render`、`core`。

測試設 `WORLDKILN.hold=true` 後自行呼叫 `advance(dt)`，結果可重現。預設 `?start=0`（跳過開始畫面）與 `?foes=0`，要測敵人時明寫 `foes=1`。

## 坑：畫面
- **座標**：有焦點星球時，渲染原點是星球中心、單位是星球半徑；否則原點是鏡頭。真正的位置用雙精度存在 `univ.gal`（光年）與 `rig.pos`。敵人的 `p` 是「戰場座標」（鏡頭為原點、單位是艦體大小 `foes.a`），`o.w` 才是當幀的渲染座標。
- **低空**：鏡頭離地只有 0.11 半徑、離機體約 0.1。發光的東西、從艦上射出的模型、鏡頭平移都要跟著 `ship.rs` 或距離縮小，否則整片發白或糊滿畫面。
- 整幀繪圖指令要少於 52 道。會同時出現好幾個的小零件用 `Crowd`（`crowd.ts`）合併。
- 傷痕像素改了要擴大髒矩形再 `flush()`，直接改陣列畫面不會變。寫坑洞用 `scars.stamp`（當場）或 `scars.blast`（背景算、分幾幀疊，大坑一律用它）；離開星球或存檔前先 `scars.drain()`，快照由 `univ.settle()` 收尾。
- 顯示卡資源隨時會被收走：新增用 GPU 烤出來、之後不再重畫的貼圖，要在 `univ.regen()` 補重畫。用 `Pool` 建的新著色器要加進 `gpu.warm()`，否則第一次出現會卡。
- 拍照中（`drone.on`）畫圖前會把 `camera`、`rig.pos`、`univ.focus` 暫時換成無人機的，畫完還原。照鏡頭位置算、又會留到畫圖時才用的東西，要在 `drone.frame()` 補算一次，否則從無人機看會錯位。
- 畫圖用的鏡頭是 `eye.cam`（武器鏡頭會換掉它），操作與規則用 `camera`。算螢幕位置、面向鏡頭的光帶用前者。
- `bake.frag` 每型每層各編一支（`bakeMat`），不要併回一支：Windows 的驅動會編兩三分鐘。
- 著色器裡 `pow` 的底數先夾在 0 以上：一個 NaN 像素會被光暈擴散成整片黑。`tri()` 換軸時兩個座標要一起換。切門檻的雜訊用 `fbr()`，用 `fbm()` 會出現方方的邊，但地形不要改用它。
- 要內部尺寸讀 `viewU.uRes`，不要讀畫布。計時用傳進來的 `rd`，`frame()` 可能跳過某次更新。
- 畫面中央用 `mid()`、準心用 `aimAt()`、飛行中瞄準用 `hitAt`，不要自己寫 `innerHeight/2` 或直接用 `pick`：直向手機的星球會往上讓。介面位置要先除以 `ui.z`。
- 恆星用 `univ.suns`，不要假設只有一顆在原點；`info(s).R` 是不可靠近的半徑，行星軌道一律用 `R0` 推算。要記住或用 `===` 比對的恆星先過 `oneStar()`。
- 武器以外的運鏡放 `camwork.ts`：只用倍率與角度疊在 `orbit`、`flight` 上面，不寫死距離，玩家一動手就讓開。畫面平移一律走 `reframe()`，不要自己呼叫 `setViewOffset`。
- 遠方行星最多十二顆（行星八、伴星三），由 `far` 一起畫，`p.mesh` 只是記位置的空物件。改數量要連 `far-planet.frag`、`tracks.vert` 的陣列一起改。
- 伴星（`p.host` 是它的巨行星）排在 `univ.planets` 最後面，`a`、`e`、`inc` 是相對於巨行星的：要位置用 `kepler()`，不要直接用 `orbitAt()`；要照順序列出來用 `Sim.tourOf()`。巨行星與伴星離得近，「最近的天體」可能不是腳下那顆，要問腳下用 `univ.held()`。

- **地形沖刷**：河谷在 `sim/erode.ts` 算、`wear.ts` 排隊、`bake.frag` 的 `relief()` 畫。`eroder` 只准用加減乘除、`Math.floor`、`Math.sqrt`，否則不同裝置會長出不同的河；它的雜訊和 `lib-noise.glsl` 是同一條，兩邊要一起改。`bake.frag` 第 3 層（人口、傷痕用）不能讀沖刷結果。地表貼圖一律經過 `land.on`，坡度在雲圖的 B、A。

## 坑：機體與動作
- 星艦與機甲是同一個網格，骨頭數量在 `bones.ts`（著色器都讀它，手機上限約 46 根），編號寫在網格裡，不要重排，新的接在後面；機甲的零件一定排在星艦之後（`ship.cut`）。裝甲是閒的時候分段建的（`ship.idle()`），要用到完整造型先呼叫 `ship.arm()`。
- 武器起點一律用 `ship.bow()` 與 `ship.pod()`，兩種形態才都對。
- 新模型要經過 `facet.add`／`facet.set`，才有倒角、磨損與接縫的資料。
- 動作只加在 `moves.ts` 的招式表，由 `motion` 的彈簧去追，不要另外寫平滑靠近。
- 衝刺不要呼叫 `ship.kick`：機甲會舉槍，第一人稱時擋住視線。
- 早按的操作用 `soon.put(fn, 秒)` 存起來。衝刺是 `burst()`，自動導航是 `pilot()`，不要混用。

## 坑：遊戲
- `foes.list` 裡也有衛星與旗艦零件：要數敵人用 `foes.crew()`、`foes.rivals` 或 `foes.busy`。清掉敵人一律走 `foes.clear()`，它會順便收掉旗艦。
- 武器用 `spot(n)` 取目標，敵人用 `foes.boom()`、`foes.cross()` 造成傷害；一般 `impact()` 會自動波及附近敵人。
- 新武器不必另外接星球反應。反應自己的坑用 `react.dig()`，延後的動作用 `react.at()`，離開或重建會自動取消。
- 在 `planet.st` 加欄位，要同時改 `store.apply`、`store.put`、`rebuild`、`touched()` 與 `sim/save.ts` 的 `readPlanet()`。讀某顆星球的紀錄走 `store.rec(key)`。統計欄位要列在 `STAT0`。星球寫進資料庫一律用 `store.jot()`，不要直接 `tx()`：連線斷掉或空間滿時才會補寫。
- 素材一律走 `assets.load()`，新種類用 `assets.kind()` 登記，不要自己寫 `fetch`。
- 聲音有位置就給 `at`（渲染座標），會動的每幀 `move()`；沒有位置的才用 `pan`。
- 陀螺儀的角度只能由 `gyro.look()` 拿，不要塞進 `hand.ax`：會被當成拇指拖曳，軟鎖定會因此鬆開。iPhone 的 `requestPermission()` 前面不能有 `await`。
- 手機多指時瀏覽器不送 `click`，由 `taps` 補送，按鈕照常寫 `onclick`。遊戲中的介面一律 `touch-action:none`。安全區用 `--sl --sr --st --sb` 或 `ui.safe()`。
- 新選單頁做成 `#sheet` 的分頁，不要另開視窗。

## 新增內容
- **星球、事件、星系地標、星雲、陣營、武器變異、無線電台詞、模型、曲子**：在 `src/data/` 對應的檔案加一筆，不必改引擎，欄位說明在檔案開頭或型別定義。`surface` 只能選現有十二種地表畫法（8 以上要寫 `near`）；事件的 `do` 只能用 `react.ts` 的 `ACTS`。新的星球上線後把 id 補到 `galaxy.ts` 的 `OLD`，之後再加別的才不會改到它。
- **城市**：`src/data/cities.ts` 加積木、市區或文明，再把文明的 id 寫進 `planets.ts` 的 `town`。文明用整顆星的種子挑，所以同一型的 `town` 增減會讓既有星球換一座城。
- **敵人**：`src/data/foes.ts` 的 `KINDS`、`SQUADS`；`foes.ts` 的 `HULLS` 加造型（機頭朝 -Z）；`sim/foes.ts` 的 `think()` 寫動作，出手的狀態登記在 `STRIKING`。
- **武器**：
  1. `weapons.ts` 的 `WEAPONS` 加一列，時間與威力寫 `src/data/arms.ts`、`hits.ts`。
  2. `sim/shots.ts` 寫一個 `Strike`（星球沒了就 `return this.end('off')`）；`tests/sim.mjs` 的 `ACTS` 加一筆。
  3. `armory.ts` 加同 id 的模型，`rack.ts` 的 `RACK` 加一列，`tools/gallery.mjs` 的 `SHOT` 加拍攝時間。
     機位在 `src/data/cine.ts` 的 `CINE` 加一筆（沒寫就不運鏡），橫向、直向都拍過再定。
  4. 改 `weapons` 與 `menu` 分段的數量；超過 17 把要在 `hud.keys` 補快捷鍵。
- **特效**：`src/data/vfx.ts` 加一筆配方，十種零件疊起來，不必寫著色器；用 `vfx.play()`、`vfx.ground()` 播，持續的每幀 `vfx.draw()`。先在 `?vfx=代號` 看過再接武器。原料貼圖由 `tools/bake-vfx.py` 產生。
- **成就**：`FEATS` 加一列，`patches.ts` 加同 id 的臂章，否則圖鑑打不開。
- **特殊恆星**：`info()` 指定 `kind`、顏色、半徑與 `a0`，`EXO` 加著色器，`tools/scenes.mjs` 加鏡頭。
- 加了外觀先跑圖鑑自己淘汰難看的，再把總覽圖給使用者選「留／改／丟」。

## 手感調整
使用者按 P 開面板拉滑桿，貼回「星窯設定 {…}」。數值是倍率，寫成 `KNOBS` 第四個元素（預設值）。要讓新數值可調：`KNOBS` 加一列，使用處乘上 `TUNE.<id>`。貼回「星窯效能報告」時先看「最大的卡頓」：程式時間高是 JS 太慢，程式時間低但總時間高是顯示卡或驅動。
