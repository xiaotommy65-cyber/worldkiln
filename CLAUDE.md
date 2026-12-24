# 星窯 WORLDKILN

**新對話先讀 `HANDOFF.md`**：目前做到哪、使用者的偏好、下一步。做完一段工作就更新它，過時的直接刪掉。

原創的 3D 星球轟炸沙盒：駕駛星際艦在程序生成的銀河中航行並轟炸星球。成品是單一 `index.html`，雙擊即玩、完全離線。

## 原則
- 介面、文件、commit 訊息、回覆都用繁體中文。
- 玩法類型可參考同類遊戲，但名稱、造型、圖示、美術、音效一律原創。
- 單檔版不使用外部圖片、音檔或網路資源；畫面靠著色器，聲音靠 Web Audio 合成。網站版可以另外帶 `sfx/` 裡的錄音，只收 CC0，出處寫在 `sfx/CREDITS.md`。
- 沒指定的細節由你挑最爽快的做法，不必停下來問。沒驗證過的事要明說。
- 每個功能一個 commit。不要開 PR，除非使用者要求。
- 推到 `main` 會先跑 `core` 與 `render` 煙霧測試，通過才自動更新公開網站（`.github/workflows/pages.yml`）。其他分段每晚才自動跑一次（`nightly.yml`，前一天沒有提交就不跑），所以相關測試沒過就不要推；使用者這次有沒有要上線，不確定就先問。
- 這個專案是公開的：不要把使用者的信箱、學校或其他個人資料寫進任何檔案或 commit。

## 檔案
- `src/`：原始碼（TypeScript），**所有修改都在這裡做**。分三層，方向只能往下：
  - `src/data/`：純資料。星球 `planets.ts`、探索事件 `events.ts`、敵人與編隊 `foes.ts`、旗艦零件 `flagship.ts`、武器的時間、射程與對敵威力 `arms.ts`、打在地面的威力與特效份量 `hits.ts`。
  - `src/sim/`：純邏輯。宇宙生成 `galaxy`、坑洞與傷亡 `crater`、傷害結算 `damage`、事件排程 `events`、敵人 `foes`、駐軍與旗艦 `fort`、衛星 `moon`、飛行 `glide`、躍遷與入軌 `voyage`、崩解與重建 `ruin`、玩家護盾 `pilot`；武器是 `shots`（2–8 號）、`arms`（雷射與 9–12 號）、`melee`（光刃與長槍），都透過 `range`（靶場）碰到星球與敵人。**不准用 Three.js、`document` 或任何瀏覽器的東西**，型別檢查與 `tests/sim.mjs` 都會擋；要發聲、爆炸、提示時呼叫 port，由 `src/js/` 決定怎麼演。
  - `src/js/`：畫面、聲音、操作與介面，用全域的 `Sim` 取用上面兩層。依檔名順序串接、共用同一作用域；共用型別在 `types.d.ts`。
  - 武器一次出手是一個 `Sim.Strike`：`step(dt)` 算飛行與命中，回傳 `false` 就是結束，`done` 是 `hit` 或 `off`。畫面那邊用 `run(o, draw, end)` 每幀讀它的位置來畫。`49-range.ts` 把星球、敵人、機體的現況接給 `range`。
  - 還留在 `src/js/` 的規則：小行星帶（`46-belt`）、撤離船（`59-exodus`）、氣流與掠地（`52-flight`）、連發與換裝的節奏（`70-input`、`53-rack`）、成就（`42-store`）。改到時順手往下搬。
- 其他原始碼：`src/shaders/` 是著色器；`src/style.css`（遊戲中介面）、`src/ui.css`（選單與開始畫面）、`src/phone.css`（安全區與手機版面）、`src/index.html` 是樣式與頁面骨架；`src/vendor/` 是產生的，不要手改。
- `index.html`：成品，由 `node tools/build.mjs` 產生（`--watch` 存檔自動重組）。不要直接改；沒重組就跑測試會被擋下。JS 與 CSS 用 esbuild 壓縮，所以先 `npm ci`；要看沒壓縮的版本用 `--raw`（產生 `index.raw.html`，不進版本庫）。每次組裝會列出各部分體積，超過 2 MB 會警告。esbuild 版本鎖死，升級後要重新組裝並一起提交。
- 壓縮會改變數與函式的名字：不要依賴 `函式.name`；把函式轉成文字丟給 Worker 時，要像 `42-store.ts` 的 `packer` 那樣自己補上名字。
- 改完跑 `npm run format`、`npm run types`（型別檢查，`src/sim` 用最嚴格的設定，必須零錯誤）、`npm run test:sim`（不開瀏覽器，幾秒），再組裝。不要排版 `src/shaders/`。
- 常用指令都在 `package.json` 的 `scripts`：`npm run build`、`check`、`test:smoke`（core 與 render）、`gallery`、`shots`、`cost`；參數接在 `--` 後面，例如 `npm test -- weapons touch`。
- `tools/bundle-three.mjs`：重新嵌入 Three.js。用到新的 `THREE.xxx` 或升級版本後必跑，用法在檔案開頭。
- `tools/slim-three.mjs`：清掉 Three.js 用不到的內建著色器（約 115 KB），`bundle-three.mjs` 會自動呼叫。要用別種內建材質時，先把它加進 `KEEP`。組裝時還會去掉我們自己著色器的註解與空白（`build.mjs` 的 `squeeze()`），`--raw` 不會。
- `src/js/assets.ts`：素材管理，錄音、外部模型、串流配樂都從這裡載：同一份只載一次、來源依序試、全失敗回傳 `undefined`（呼叫的人改用內建的）。每份記著誰在用，`app` 一直留、`star:代號` 離開那個恆星系就釋放。新的素材種類用 `assets.kind()` 登記，不要自己寫 `fetch`。
- 外部 3D 模型：檔案放 `models/`，在 `src/data/models.ts` 加一筆（插槽、材質命名、關節、槍口標記的規則都寫在那裡）。`.glb` 直接能用；正式放上去前用 `node tools/model.mjs 檔案.glb --slot ship` 轉成 `.wkm`，載入快、也不必多下載讀檔器。擺在太空裡的用 `models.place(id, { by: 行星, pos, R })`，離開恆星系自動收掉。`own()` 是帶自己顏色的模型另編的著色器（`#ifdef OWN`）。
- 錄好的配樂：檔案放 `music/`，在 `src/data/tracks.ts` 加一筆。`stream.ts` 邊下載邊播，沒有曲子的場面照舊由 `music.ts` 即時作曲。
- 上面兩種都要有檔案才會被打包，實際檔名由 `build.mjs` 填進 `src/js/files.ts`；單檔版一律用內建造型。
- `tools/gallery.mjs`：自動圖鑑，替每種武器、特殊恆星、星球、機體與敵人拍照拼成 `.shots/gallery.png`。改了外觀就跑，例：`node tools/gallery.mjs rod hole`。
- `node tools/build.mjs --pwa`：另外產生可安裝、可離線的網站版 `pwa/`（不進版本庫），整個資料夾放上 https 網站即可。安裝資訊與離線快取在 `src/pwa/`，圖示用 `node tools/icons.mjs` 重畫。單檔版不含這些。
- `tools/cost.mjs`：比較兩個版本的繪圖成本與畫面差異，改著色器前後都要跑（用法在檔案開頭，要單獨跑）。
- `tests/verify.mjs`：驗收測試；`tests/harness.mjs`：測試工具；`tests/sim.mjs`：純邏輯測試，在 Node 裡直接跑。
- `tools/bundle-fonts.py`：重新嵌入字型子集。介面用到新的字時 `build.mjs` 會警告，直接重跑就好（原始字型會自動下載）。
- `tools/play.mjs`（`start.bat`、`start.command`）：桌機用，開遊戲與「展示間」並自動重組。使用者的評語在 `review/評語.md`。**在使用者電腦上工作時先讀 `DESKTOP.md`**；要他看成果就給展示間網址，不要貼一排截圖。圖鑑與展示間的清單在 `tools/scenes.mjs`。
- `tools/shots.mjs`：桌機、直向、橫向三種尺寸一次拍齊，拼成 `.shots/sizes.png`。改介面後先自己看過。
- `DESIGN.md`：介面與 3D 美術的設計規則、試過不要的方向。**改介面或外觀前先讀。**
- `RENDERING.md`：畫面管線的順序、每項做法、沒採用的方案與出處。**改著色器或後製前先讀。**
- `SPEC.md` 規格、`UNIVERSE_ALGORITHMS.md` 宇宙演算法與取捨。
- 不要再新增 `.md`：現況與坑寫 `HANDOFF.md`，規則寫 `SPEC.md`，做完的事寫在 commit。

## 測試
`node tests/verify.mjs` 跑全部（需要 Playwright 與 ffmpeg；同時最多開兩個瀏覽器，`save`、`backup`、`universe`、`moon`、`tuner`、`perf` 排在最後單獨跑）。只看數字的分段不畫 3D 畫面（`verify.mjs` 的 `BLIND`），所以快很多，但也不會發現畫面壞掉：**改了外觀一定要跑 `render`、`core`、`exotic`**。這些分段裡若要看畫面，前後用 `g.draw(1)`、`g.draw(0)` 包起來；忘了開就讀畫面會直接判失敗。小改只跑相關分段，交付前跑全部：

| 改了什麼 | 分段 |
|---|---|
| 武器、傷害、破壞貼圖 | `weapons` |
| 武器配方、光束貫穿、冰霜 | `arsenal` |
| 太陽、六種特殊恆星、小行星帶 | `exotic` |
| 崩解、重建、音效 | `collapse` |
| 艦艇、自由飛行 | `ship` |
| 機甲、變形、光刃、八方向噴射 | `mecha` |
| 武裝重組：換武器時的零件、架勢、槍口 | `rack` |
| 蓄力長槍 | `lance` |
| 聯邦駐軍、三波、旗艦、攻破紀錄 | `fort` |
| 衛星：鎖定、墜落、撞擊、存檔 | `moon` |
| 航班與撤離船 | `exodus` |
| 八種星球的反應 | `react` |
| 配樂：場面切換、調性、響度、音量 | `music` |
| 飛行手感、飛行中開火、第一人稱、躍遷操控 | `flight` |
| 宇宙生成的固定結果（改到恆星、行星生成必跑） | `seed` |
| 拖曳與轉向的方向、切換視角 | `view` |
| 彈簧、關節、姿勢 | `motion` |
| 敵人、護盾、武器對敵、鎖敵斬擊 | `foes` |
| 躍遷、星圖、星系生成、損傷記憶 | `universe` |
| 介面版面、手機操作 | `touch`（直向）、`phone`（橫向） |
| 多指同時操作、橫向兩拇指（移動、視角、衝刺、飛往、靈敏度） | `fingers` |
| 安裝成 App、離線快取 | `pwa` |
| 調整面板、效能測試 | `tuner` |
| 開始畫面、教學、選單、成就、結算 | `menu` |
| 存檔、任何改到 `planet.st` 的事 | `save` |
| 匯出與匯入備份、存檔格式與升級 | `backup` |
| 開檔方式、音檔載入 | `files` |
| 素材管理、外部模型、串流配樂 | `models` |
| 主迴圈、幀率、自動解析度、傷痕貼圖上傳、切到背景、顯示卡中斷復原 | `core` |
| 著色器、放大、曝光、大氣、影子、畫質分級 | `render` |
| 繪圖指令數、換恆星系、記憶體 | `lean` |
| 每幀成本 | `perf`（要單獨跑） |

例：`node tests/verify.mjs weapons touch`。雲端環境只有軟體渲染，FPS 沒有參考價值，實際流暢度要請使用者跑遊戲內的效能測試。

## 架構重點
- 渲染原點會移動：有焦點星球時原點是星球中心、單位是星球半徑；否則原點是鏡頭。位置用雙精度存在 `univ.gal`（光年）與 `rig.pos`。
- 主迴圈是 `frame()` → `advance(dt)`。測試設 `WORLDKILN.hold=true` 後自行呼叫 `advance`，結果可重現。
- 用 `WebGLRenderer` 加自寫 GLSL 與後製，沒有 EffectComposer。不要換成 `WebGPURenderer`，它不支援 `ShaderMaterial`。
- 傷痕與熱度的像素在 `scars.scar.d`、`scars.heat.d`（第 0 列是北極，著色器用 `fy()` 取樣）。改了像素要擴大髒矩形 `d0 d1 x0 x1` 再 `flush()`，或整張設 `t.needsUpdate`；直接改陣列，畫面不會變。
- 寫坑洞有兩個入口：`scars.stamp` 當場寫完並回傳損傷；大爆炸用 `scars.blast(n,o,done)`，會分幾幀寫完再呼叫 `done`。離開星球或存檔前要先 `scars.drain()`。
- 每秒畫幾張由 `pace`（`80-loop.ts`）決定，`frame()` 可能跳過這次更新；計時一律用傳進來的 `rd`，不要假設每次更新都會畫。
- 啟動：`gpu.first()` 把第一個畫面要用的著色器一起送去背景編譯，等到齊才繼續；這段時間 `gpu.boot` 為真，不收按鍵、不寫存檔。`bake.frag` 用 `bakeMat(型別, 層)` 每型每層各編一支，不要併回一支：Windows 的驅動會編兩三分鐘。只烤一次的著色器可以定義 `BAKE`（`lib-noise.glsl`），編譯快很多；每一幀都畫的不要用。
- 顯示卡資源隨時可能被收走（`84-gpu.ts`）：新增用 GPU 烤出來、之後不再重畫的貼圖時，要在 `univ.regen()` 補上重畫。
- 畫布固定在螢幕解析度，自動降解析度只改 3D 的內部尺寸（`post.rt`）；要內部尺寸就讀 `viewU.uRes`，不要讀畫布。
- 機體、敵機、座艙外的手臂共用 `lib-metal.glsl` 的光照；環境數值每幀由 `ship.light()` 填，自陰影由 `ship.shade()` 畫。大氣查表是 `air`，近地細節貼圖是 `detail`（著色器用 `tri()` 取樣，模糊層級自己算，不要改回 `textureGrad` 加非等向過濾，會慢六成）。
- 整幀繪圖指令要少於 52 道（`lean` 分段會量最滿的畫面；原本是 50，那時攔截機與敵方機甲漏畫，補上後各多一道）。會同時出現好幾個的小零件用 `55-weapons.ts` 的 `Crowd`：`crowd.part(種類)` 拿到一個空的 `Object3D`，位置、大小、`visible` 照常設定，畫之前才收成一道指令；自己的數值放 `o.a`、`o.b`。零件要直接放在場景或一層群組底下。`renderer.info.render.calls` 平常每畫一趟就歸零，要先關 `autoReset` 才是整幀。
- 遠方的行星與星環由 `far` 畫，`p.mesh` 只是記位置的空物件、沒有材質；地表在多層貼圖 `far.a`、`far.b` 的第 `p.seat` 層。最多八顆行星，要更多得改 `SEATS` 與 `far-planet.frag` 的陣列長度。
- `systemOf()` 只保證最近 64 個恆星系是同一份物件，更舊的只留動過手腳的（`touched()`），其餘之後重算。在 `st` 加新欄位時，`touched()` 也要認得；恆星不要自己用編號存，用 `oneStar()`。
- 發光的東西要考慮低空：鏡頭離地只有 0.11，亮度與大小要隨距離縮小，否則整片發白（雷射用 `sp`，地表用 `nr`）。
- 每顆星球的損傷存在 `planet.st`，由 `store.ts` 存檔。在 `st` 加新欄位時，要同時改 `store.apply`、`store.put`、`rebuild` 與 `src/sim/save.ts` 的 `readPlanet()`（沒列在那裡的欄位讀檔時會被丟掉）。存檔格式、版本升級 `STEPS`、逐欄驗證都在 `save.ts`，做法寫在檔案開頭；一律用字串 id 當鍵。要讀某顆星球的紀錄走 `store.rec(key)`，不要直接拿 `store.pl`。貫穿孔與冰霜由 `surf` 管理（最多 8 個與 6 片），在 `planetMat` 裡畫。

- 每型星球的外觀（`look` 大氣、亮度、對比、細節；`surf` 凹凸、反光、細節貼圖）都在 `src/data/planets.ts`，畫質分級 `QUALITY` 在 `00-core.ts`；改美術先調資料，再動著色器。
- 介面零件：`71-patches.ts` 臂章、`72-kit.ts` 艙壁與按鍵材質、`73-armory.ts` 武器模型、`74-gauge.ts` 儀表、`77-bay.ts` 舷窗裡的展示。材質由 `ui.skin()` 畫成圖片放進 CSS 變數；舷窗位置由 `ui.port()` 算，`ui.view()` 把畫面縮進窗裡；武器列與滑軌的弧線由 `hud.arc()` 排；星圖用同一面艙壁，版面在 `map.layout()`。`ui.fit()` 決定大螢幕放大倍率 `ui.z`，凡是用 `innerWidth` 算介面位置都要先除以它。
- 機甲和星艦是同一個網格：`49-mecha.ts` 定義 32 根骨頭（0–7 艦上零件，8–19 機甲裝甲，20–24 噴口與彈艙門，25–31 腰、肩甲、手、腳）、造型與姿勢表 `P`，`50-ship.ts` 的 `ship.m` 是變形進度。骨頭編號寫進網格，不要重排。
- 恆星：`info(s).R` 是不可靠近的半徑，`R0` 是原恆星半徑，行星軌道一律由 `orbit0()` 用 `R0` 推算。`univ.suns` 列出目前恆星系的每顆恆星（位置、半徑、顏色、照明權重），照明、避障、推開都以它為準，不要假設只有一顆在原點。小行星帶在 `46-belt.ts`，由 `belt.of(star)` 決定。恆星清單每次重算都產生新物件，要記住或用 `===` 比對的恆星先過 `oneStar()`（`near`、`aim`、`enter`、`systemOf` 都已處理）。改宇宙生成時只能用獨立雜湊，不可動既有亂數的取用順序，否則舊存檔會對不上。
- 機甲的招式在 `47-moves.ts`：每招是幾個關鍵格 `[秒, 姿勢, 份量, 快慢]`，`LAG` 讓力量從骨盆傳到手腕，算出目標角度後交給 `48-motion.ts` 的彈簧去追（解析解，幀率不影響結果），所以任何時候打斷都不會跳格。加新招：在招式表加一列、`motion.LEN` 加長度，再呼叫 `motion.play(id)`；不要另外寫平滑靠近。展示間的「動作台」可以放慢、逐格看。
- `53-rack.ts` 是武裝重組：`RACK` 每把武器一列，寫零件掛在哪、雙手握哪、架勢、槍口、後座力與換裝聲（欄位說明在檔案開頭）。手用兩段式手臂計算自己去握，所以只要改零件位置；`fp` 是第一人稱時另放的位置。`59-lance.ts` 是第 13 把武器：蓄力值 `lance.e` 是 0–3，整數就是第幾段（節奏與擲出的軌跡在 `src/sim/melee.ts`），光流畫在 `strands`，顏色一律用 `hotC()`。
- 長槍是獨立的模型，不用機體零件拼：造型只有一份，在 `73-armory.ts` 的 `armorySpec.lance`，展示頁、手上、第一人稱、飛出去的都是它。`52-pike.ts` 把它轉成機體的材質與邊線資料；槍頭分七塊，展開角度在 `pikePose()`。`PIKE.s` 是大小、`PIKE.x0` 是握把位置。
- 按早了的操作用 `soon.put(fn, 秒)` 存起來，能動的瞬間會執行。
- 機體材質：`48-facet.ts` 在組模型時算好 `aN`（平滑法線）、`aG`（跨銳邊平均的法線）、`aE`（到最近銳邊的距離），`lib-metal.glsl` 靠它們畫倒角、磨損與接縫；新模型要經過 `facet.add`／`facet.set` 才有。`aM` 整數是材質編號（9 是拋光金屬）、小數是零件深淺。
- 機甲的精緻裝甲在 `48-armor.ts`（胸、頭、左臂），單位是毫米，用 `Plating` 疊薄板 `plate`、車削件 `turn`、活塞 `piston`、管線 `hose`、散熱柵 `vent`；底層的建模器 `armoryKit` 在 `47-solid.ts`，武器庫與長槍共用。倒角 0.6 以下不花面數，交給著色器。
- 機甲的縫隙陰影是頂點資料 `aO`（0–1，1 是全開），`facet.shade()` 在組模型時照站直的樣子算；`facet.prune()` 會剔除胸與左肩完全被蓋住的面。小板子的 `aE` 會放大（`add.fine`），否則整片都落在磨損範圍，遠看會變灰。`ship.cut` 是兩種形態各畫幾個頂點：星艦形態不畫裝甲，所以機甲的零件一定要排在星艦之後。
- `52-flight.ts` 是自由飛行、躍遷游移 `weave`、掠地氣流 `gust` 與航道流光 `lane`。速度、轉向、貼地的算法在 `src/sim/glide.ts`。`step()` 一開始要先加上行星公轉位移，才交給它算，否則貼地飛會歪。按住衝刺超過 0.3 秒進入長程推進 `burn`：`seek()` 選目的地、`way()` 給方向、`eta()` 估時間、`arrive()` 收尾；速度正比於最近天體的距離。衝刺不要呼叫 `ship.kick`，那會讓機甲舉槍，第一人稱時擋住視線。飛行中瞄準用 `hitAt`（會補地平線上方的落點），不要直接用 `pick`。
- `51-cockpit.ts` 是第一人稱：獨立場景與鏡頭，在 `post.render` 清深度後疊畫；窗框依畫面比例重建。眼睛的位置在 `cockpit.at()`。
- 手機移動在 `flight.drive()`：搖桿算成 `flight.mv`，環繞由 `stick.orbit()`、飛行由 `step()` 變成位移，機體的傾身與姿勢也讀它。`flight.still()` 為真代表有搖桿，放手就停、不自動巡航。環繞用 `roam()` 沿大圓走，會改 `camera.up`；離開軌道由 `level()` 還原。衝刺鍵是 `burst()`，自動導航是 `pilot()`，兩者不要混用。
- 粒子在頂點著色器裡依鏡頭距離限制大小，低空開火才不會淹沒畫面。新武器的著色器若是用 `Pool` 建立，要加進 `gpu.warm()` 的清單。武器起點一律用 `ship.bow()` 與 `ship.pod()`，才會兩種形態都對。`56-blade.ts` 是衝刺斬擊，進行中（`blade.act`）不能開火。
- `58-arms.ts` 是旋管機砲、地殼震盪樁、日冕導流錨、自律獵機群的畫面，規則在 `src/sim/arms.ts`；`WEAPONS` 裡只有配方。
- `57-foes.ts` 是敵方小隊與玩家護盾。血量、編隊、動作在 `src/sim/foes.ts`，這裡只畫和演。加敵人：`src/data/foes.ts` 的 `KINDS` 加一列並放進 `SQUADS`，`HULLS` 加造型（機頭朝 -Z），`sim/foes.ts` 的 `think()` 寫動作；出手的狀態要登記在 `STRIKING`，輪流進攻與警示才會算到。敵人的向量是 `Sim.Vec3`，要給 Three.js 用時先過 `whereIs(o)`。敵人與敵彈的位置 `p` 存在「戰場座標」：以鏡頭為原點、單位是艦體大小 `foes.a`，用 `foes.out()`、`foes.into()` 換算；`o.w` 是當幀的世界座標。點到敵人時 `fire(n)` 的 `n.foe` 會有值，武器要用 `spot(n)` 取目標、`foes.boom()` 或 `foes.cross()` 造成傷害；一般 `impact()` 會自動波及附近敵人。測試預設 `?foes=0`，要測敵人時明寫 `foes=1`。
- 低空時艦體離鏡頭只有約 0.1：任何從艦上射出的模型、鏡頭平移都要跟著 `ship.rs` 或鏡頭距離縮放，否則會糊滿畫面。
- `79-shutter.ts` 是毀滅時的防爆快門：`ruin` 決定何時關、何時開，引爆 `nova()` 發生在開門那一刻。系統設定「減少動態效果」時不播。
- 手機版面分直向（`TALL`）與橫向（`LOW`），兩者合稱 `FAN`，共用 `82-touch.ts` 的搖桿 `stick`（移動）、空白處的手指 `hand`（轉視角、點擊、縮放）、開火鍵與武器轉輪 `wheel`（`hud.fan()` 只畫滑軌）。直向時星球往上讓 `ui.lift` 像素，做法是 `camera.setViewOffset`，所以畫面中央要用 `mid()`、準心要用 `aimAt()`，不要自己寫 `innerHeight/2`。瀏覽器在多指時不送 `click`，由 `taps` 補送，所以按鈕照常寫 `onclick` 就好；遊戲中的介面一律 `touch-action:none`，可捲動的列才放行 `pan-x`。安全區用 CSS 變數 `--sl --sr --st --sb`，JS 用 `ui.safe()`。
- `76-ui.ts` 是所有選單。新頁面做成 `#sheet` 的分頁，不要另開視窗。選單開啟時 `ui.on` 為真，遊戲按鍵會停用。
- 統計放 `store.s`（預設值在 `src/sim/save.ts` 的 `STAT0`，沒列在那裡的不會被存），成就在 `FEATS` 加一列即可。武器、成就、星球、事件、恆星型態的 id 都寫進存檔，不要改名；清單的順序可以隨意排。
- `59-fort.ts` 是聯邦駐軍的畫面，流程與數值在 `src/sim/fort.ts`：`fort.of(star)` 決定哪一顆、`fort.held(p)` 問現在有沒有、`fort.st.stage` 是第幾波（0 巡邏、1、2、3 旗艦）。旗艦的模型在 `58-flagship.ts`；它的每個零件都是 `foes.list` 裡的一筆（`KINDS` 的 `part`），所以鎖定、血條與所有武器都不必另外寫。凡是「清掉所有敵人」的地方都走 `foes.clear()`，它會順便收掉旗艦。敵機塗裝用 `foes.livery()` 切換。
- 衛星的隕石坑貼圖在 `src/sim/moonskin.ts`，會被轉成文字送到背景執行緒，裡面不能用到函式外的任何東西。
- `59-moon.ts` 是衛星的畫面，公轉與墜落在 `src/sim/moon.ts`：`moon.of(p)` 決定有幾顆與長相，`moon.stage()` 擺在抵達時看得到的位置。它也是 `foes.list` 的一筆（`D.moon`，血量歸零交給 `moon.broke`），所以武器都通用；但它不是敵人，要數敵人用 `foes.crew()`、`foes.rivals` 或 `foes.busy`，不要用 `foes.list.length`。衛星很大，算距離用 `foes.near(o, w)`。打掉哪幾顆記在 `p.st.moon`（位元）。隕石坑貼圖在記憶體裡算好，顯示卡中斷後會自己補上傳。
- `59-exodus.ts` 是城市間的航班與挨打後的撤離船：只是畫面，不改人口。每艘船出發時寫一次資料，路線與尾煙在 `exodus.vert` 裡用時間算；`enter()` 依人口密度挑 220 座城市，`scars.last` 是剛被打中的地方。
- `59-react.ts` 是八種星球各自的反應（斷層、岩漿噴泉、冰裂、落石雨、雷暴、巨浪、晶體共鳴、城市連爆）：`damage()` 把每次損失交給 `react.feel()`，累積到 8% 就在 `scars.last` 觸發，所以新武器不必另外接。反應的坑一律用 `react.dig()`（不再累積、不改 `scars.last`），延後的動作用 `react.at()`，離開或重建會自動取消。
- 用 `tri()` 取近地細節時，兩個座標要一起換軸（`tri(p.zxy,q.zxy,…)`），只換一個會把貼圖拉成條紋。烘焙雲與城市用 `fbr()`（轉過角度的雜訊），用 `fbm()` 切門檻會出現方方的邊；地形不要改用它，舊存檔的傷痕會對不上。
- `61-music.ts` 是配樂，沒有音檔：`VOICES` 是九種樂器，`MOODS` 是每種場面各聲部的音量，`Score.bar()` 決定第幾格發哪些音，`music.mood()` 判斷現在是什麼場面。加新場面：在 `MOODS` 加一列，再到 `mood()` 加條件。每個恆星系的調、和弦與主題由 `Score.key(seed)` 決定。它自己用一個音訊環境，開選單時只變悶、不停；`Score` 也能餵離線環境算成聲音來量（見 `music` 分段）。
- 測試預設 `?start=0` 跳過開始畫面。

## 新增內容流程
0. **星球**：在 `src/data/planets.ts` 加一筆；**事件**：在 `src/data/events.ts` 加一筆。都不必改引擎。欄位說明在 `src/sim/planet-type.ts` 與 `src/sim/events.ts`；型別檢查與 `npm run test:sim` 會抓寫錯的資料。id 會寫進存檔，不能改；順序隨意。`surface` 只能選現有八種地表畫法，全新的地表才需要寫著色器；事件的 `do` 只能用 `59-react.ts` 的 `ACTS`。名稱用到新的字時要重跑 `tools/bundle-fonts.py`。
1. **武器**：在 `WEAPONS` 加一列（id、kind、name、desc、hold、ret、fire、icon），並在 `73-armory.ts` 加同 id 的立體模型；新成就要在 `71-patches.ts` 的 `patchSet` 加同 id 的臂章，否則圖鑑打不開；`fire(n)` 收到星球座標的法線。時間與威力寫進 `src/data/arms.ts` 與 `hits.ts`；飛行與命中在 `src/sim/shots.ts` 寫一個 `Strike`（星球沒了就 `return this.end('off')`），畫面用 `run(o, draw, end)`。`tests/sim.mjs` 的 `ACTS` 加一筆，確認不開畫面也打得中。
2. **特殊恆星**：在 `info()` 指定 `kind`、顏色、半徑與最內側行星軌道 `a0`，在 `EXO` 加一個著色器。
3. 武器的拍攝時間寫在 `tools/gallery.mjs` 的 `SHOT`，恆星與星球的鏡頭在 `tools/scenes.mjs`。跑圖鑑，自己先看圖淘汰難看的，再把總覽圖給使用者選「留／改／丟」。
4. 跑 `arsenal` 或 `exotic`。武器數量改變時，更新 `weapons` 分段的數量斷言，以及 `menu` 分段的卡片數；武器列會自動掛上全部武器並重算格距，超過 13 把時要在 `hud.keys` 補快捷鍵；還要在 `RACK` 加一列，機甲才知道怎麼拿。
5. 著色器裡 `pow` 的底數要先夾在 0 以上：一個 NaN 像素會被泛光擴散成整片黑畫面。

## 手感調整流程
1. 使用者按 P 開面板拉滑桿，貼回「星窯設定 {…}」。
2. 數值是倍率。把它們寫成 `KNOBS` 第四個元素（預設值），使用者就能從新基準再調。
3. 要讓某個新數值可調，在 `KNOBS` 加一列，再於使用處乘上 `TUNE.<id>`。

使用者貼回「星窯效能報告」時，先看「最大的卡頓」：程式時間高代表 JS 太慢，程式時間低但總時間高代表 GPU 或驅動。
