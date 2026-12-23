# 在桌機上開始

放到電腦上有兩個好處：畫面用真的顯示卡跑，而且可以打開「展示間」直接看會動的 3D，不必再看一張張截圖。

## 一、裝兩個免費程式（只要一次）
1. **Node.js**：到 https://nodejs.org 下載標示 LTS 的版本，一路按下一步。
2. **Git**：到 https://git-scm.com 下載，一路按下一步。Mac 通常已經有了。

## 二、把專案放到電腦
1. 打開 Claude 桌面版，切到 **Code**。
2. 環境選 **Local（本機）**，再選一個空資料夾，例如「文件」裡新開的 `遊戲`。不要選使用者資料夾本身，也不要選隱藏資料夾。
3. 貼上這句：

   > 把 https://github.com/xiaotommy65-cyber/worldkiln 複製到這個資料夾，完成後告訴我位置。

4. 之後每次都直接開啟複製下來的 `worldkiln` 資料夾。

## 三、打開
- **Windows**：雙擊 `start.bat`。
- **Mac**：雙擊 `start.command`。第一次若被擋下，按右鍵選「打開」。

瀏覽器會自動打開遊戲。右上角的「展示間」就是逐項看東西的地方。黑色視窗要留著，關掉它就停了。

### 展示間怎麼用
| 按鍵 | 作用 |
|---|---|
| ← → | 上一個、下一個（12 把武器、8 種星球、8 種恆星、3 種機體） |
| 空白鍵 | 武器再射一次；星體換角度 |
| 1、2、3 | 標記「留」「改」「丟」，再按一次取消 |
| 備註欄 | 寫哪裡要改，按 Enter 存起來 |
| H | 顯示或隱藏遊戲介面 |

看完跟 Claude 說「**看我的評語，照著改**」。評語在 `review/評語.md`，只留在你的電腦，不會上傳。
展示間不會動到你的遊戲進度。Claude 改完程式，網頁會自己更新。

## 四、給新對話的第一句話
新對話不記得雲端聊過的內容，但專案裡都寫好了。貼這句就能接上：

> 先讀 HANDOFF.md 和 CLAUDE.md，再讀 FEDERATION.md。用白話告訴我現在做到哪，然後從星際聯邦第一階段開始。

## 五、要知道的事
- **進度不共用**：電腦上的進度和網站、手機上的是分開的。
- **更新網站**：請 Claude「測試過就上線」。第一次會跳出 GitHub 登入視窗，用你的帳號登入。
- **雲端和桌機輪流用**：兩邊靠 GitHub 同步。換地方前說「先把東西推上去」，開始前說「先同步最新版」。
- **手機測試**：照舊開網站。

---

## 給 Claude 的桌機備註
- 開發時讓使用者開著 `start.bat`：它監看 `src/`，自動重組 `index.html` 並重新整理網頁，不必另外跑 `build.mjs --watch`。沒有它就自己跑 `node tools/build.mjs`。
- 給使用者看成果時，請他開展示間或遊戲，**不要貼一整排截圖**。直接給網址，例如 `http://localhost:5210/show#w:quake`：`w:` 武器、`p:` 星球、`s:` 恆星、`c:` 機體，代號在 `tools/scenes.mjs` 與 `WEAPONS`。新增內容會自動出現在展示間（武器），星球與恆星要在 `scenes.mjs` 加一列。
- 組裝成品與跑測試前安裝一次：`npm ci`，再 `npm run setup:test`。只有 `files` 分段另外需要 ffmpeg。沒安裝時 `start.bat` 照樣能開，但只給預覽，不會更新 `index.html`。
- 記憶體 8 GB 的電腦，測試要一段一段跑；`core` 和 `render` 同時跑曾讓瀏覽器當掉。
- 測試預設用軟體渲染，結果每台電腦一致。設環境變數 `GPU=1` 會打開視窗、改用真的顯示卡，拍圖鑑和量 `cost.mjs` 時用。PowerShell 寫法：`$env:GPU=1; node tools/cost.mjs low`。這個模式只在雲端的虛擬螢幕確認過能啟動，還沒在有顯示卡的電腦上跑過。
- Windows 的 Python 指令是 `python` 或 `py`，不是 `python3`；重做字型前先 `python -m pip install fonttools brotli`。
- `.gitattributes` 規定全部用 LF 換行。若 `build.mjs --check` 說不一致，先看是不是編輯器改了換行。
- 若一開始複製到沒有 `.gitattributes` 的版本再切分支，沒變動的檔案會留著 CRLF。確認 `git status` 沒有未提交的修改後，執行 `git rm -r -q --cached .` 再 `git reset --hard`，全部重新寫成 LF。
- 雲端環境已經內建 Playwright，**不要**在雲端跑 `npm install`，版本不同會找不到瀏覽器。只裝組裝要用的 esbuild：`npm ci --omit=dev`（還沒在雲端實際試過）。
