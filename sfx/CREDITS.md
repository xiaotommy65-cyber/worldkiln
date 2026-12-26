# 音效出處與授權

這裡的 94 個錄音由 CC0 1.0（公眾領域）的真實錄音分層混成，每顆有 `.ogg` 與 `.m4a` 兩種格式，只給網站版用。下面依批次列出每顆用到的素材、作者與來源網址。
表格沿用製作時的清單，`_2`、`_3` 是同一種聲音的其他版本，只收了六種常用音（小爆炸、敵彈、換裝、護盾、衝刺、噴射）。

**v4.1（2026-12-25）**：`lance_*` 11 顆、`jump`、`blackhole`、`antimatter`、`missile`、`blade`、`collapse` 與 `collapse_*` 3 顆換成第四版，全部只用 CC0 1.0 的錄音。素材：Freesound 編號 140898、155619、165910、244926、268577、321889、351312、371041、376534、386245、396240、453445、48980、496839、501172、508747、542561、547301、557323、567250、625740、637381、643843、668997、697758、706979、710561、710871、735401、772279、784156、804823、805169、812751、812753、813056、815493、827432、827565、840628、853575、867030、871766、877976、878048、879267、879281、881259、881270、883870、886836、886842，以及 Kenney.nl Impact Sounds 的 `impactMetal_heavy_002`。下面這幾顆的舊版說明已經過時。
其中 `blackhole`、`lance_charge`、`lance_charge_overdrive` 收進來時重接了循環的接縫；`blackhole`、`lance_charge_overdrive`、`collapse_blackhole` 的力氣幾乎都在超低音，另外補了泛音，手機喇叭才放得出來。`rise`（崩解前的升壓）剪自第三版 `collapse` 的前 1.76 秒。
`wind`、`ui_confirm`、`ui_panel_close`、`shield_deploy` 收的是清單裡的 `wind_2`、`ui_confirm_3`、`ui_panel_close_2`、`shield_deploy_2`。大小與音質數字也是製作當時的，不是這裡的檔案。

---

# 星窯 WORLDKILN — 全 28 組主音效合併授權與製作清單（ALL-PRIMARY CREDITS）

本目錄 `sfx/` 收錄星窯 WORLDKILN `60-sound.js` 全部 **28 組主檔**（`<name>.ogg`，總計 **1,272.6 KB / 1.24 MB**，即插即用），皆為 100% CC0 1.0 真實錄音經 3A DSP v2 母帶壓製。完整三版變體請見 `worldkiln-sfx-batch1/2/3`，原始無損素材庫請見 `worldkiln-sfx-raw/`。

---

# 星窯 WORLDKILN — 第一批音效素材授權與製作清單（CREDITS）

本目錄 `sfx/` 內全部 **18 個音效檔**（6 組 × 3 版，44.1 kHz 立體聲 OGG Vorbis，總計 **885.6 KB**）皆由 **100% CC0 1.0（Public Domain Dedication）** 真實錄音素材分層混音，並經由自研 **3A Studio DSP v2 引擎**（瞬態低頻側鏈讓位、三頻段類比磁帶／變壓器飽滿塑形、M/S 低頻單聲道鎖定＋高頻立體聲展開、物理早期反射、雙段 EBU R128 響度校準與嚴格 True Peak 壓限）母帶壓製而成，未使用任何外部合成波形或非 CC0 音源。

- **統一授權**：[Creative Commons Zero 1.0 Universal (CC0 1.0)](https://creativecommons.org/publicdomain/zero/1.0/)
- **原始素材存放位置**（與成品完全分離）：`worldkiln-sfx-raw`
- **成品格式**：44.1 kHz / Stereo / OGG Vorbis（`-q 5`）、開頭零空白（`< 3 ms`）、True Peak `-1.3` 至 `-2.4 dBTP`（不破音）、感知響度一致。

---

## 一、成品與使用素材對應表

### 1. `missile.ogg`、`missile_2.ogg`、`missile_3.ogg`（飛彈命中爆炸，1.70 秒）
分層：脆裂（Crackle）＋重衝擊（Impact）＋距離低頻（Sub/Distance）＋碎石（Debris）

| 成品版本 | 使用素材（分層角色） | 作者 | 授權 | 來源網址 |
|---|---|---|---|---|
| 全部 3 版 | `Large Cannon Fire`（脆裂） | raphavpires | CC0 1.0 | https://freesound.org/people/raphavpires/sounds/867030/ |
| 全部 3 版 | `cannon_boom3.wav`（脆裂／衝擊起音） | ReadeOnly | CC0 1.0 | https://freesound.org/people/ReadeOnly/sounds/186947/ |
| `missile`, `missile_3` | `Sound Design Elements Impact SFX PS 087`（重衝擊主核） | AudioPapkin | CC0 1.0 | https://freesound.org/people/AudioPapkin/sounds/812753/ |
| `missile_2` | `Sound Design Elements Impact SFX PS 085`（重衝擊主核） | AudioPapkin | CC0 1.0 | https://freesound.org/people/AudioPapkin/sounds/812751/ |
| 全部 3 版 | `Impact Sounds`（`impactPlate_heavy_000/002/004`，金屬微點綴） | Kenney | CC0 1.0 | https://kenney.nl/assets/impact-sounds |
| 全部 3 版 | `Distant Explosion`（自然遠距空氣感） | danlucaz | CC0 1.0 | https://freesound.org/people/danlucaz/sounds/517747/ |
| 全部 3 版 | `Distant Explosion`（深沉低頻下沉） | Qvantor | CC0 1.0 | https://freesound.org/people/Qvantor/sounds/879283/ |
| `missile` | `Bricks/Stones/Rocks/Gravel Falling`（碎石層） | iwanPlays | CC0 1.0 | https://freesound.org/people/iwanPlays/sounds/567249/ |
| `missile_2` | `Stones Falling`（碎石層） | iwanPlays | CC0 1.0 | https://freesound.org/people/iwanPlays/sounds/567251/ |
| `missile_3` | `Dropping Rocks`（碎石層） | iwanPlays | CC0 1.0 | https://freesound.org/people/iwanPlays/sounds/567250/ |

---

### 2. `asteroid.ogg`、`asteroid_2.ogg`、`asteroid_3.ogg`（小行星撞擊星球，3.80 秒）
分層：高空脆裂（Crackle）＋巨量衝擊（Impact）＋深層地殼低頻震盪（Sub/Earthquake）＋長尾落石與重塊崩落（Debris）

| 成品版本 | 使用素材（分層角色） | 作者 | 授權 | 來源網址 |
|---|---|---|---|---|
| 全部 3 版 | `Large Cannon Fire`（高空脆裂） | raphavpires | CC0 1.0 | https://freesound.org/people/raphavpires/sounds/867030/ |
| 全部 3 版 | `cannon_boom3.wav`（瞬態衝擊） | ReadeOnly | CC0 1.0 | https://freesound.org/people/ReadeOnly/sounds/186947/ |
| `asteroid`, `asteroid_3` | `Sound Design Elements Impact SFX PS 106`（巨量撞擊主體） | AudioPapkin | CC0 1.0 | https://freesound.org/people/AudioPapkin/sounds/827565/ |
| `asteroid_2` | `Sound Design Elements Impact SFX PS 085`（巨量撞擊主體） | AudioPapkin | CC0 1.0 | https://freesound.org/people/AudioPapkin/sounds/812751/ |
| 全部 3 版 | `Explosion 2.wav`（厚實爆炸主體） | Deganoth | CC0 1.0 | https://freesound.org/people/Deganoth/sounds/165910/ |
| 全部 3 版 | `Distant Explosion`（巨型遠距低頻） | Qvantor | CC0 1.0 | https://freesound.org/people/Qvantor/sounds/879283/ |
| 全部 3 版 | `Earthquake.wav`（地殼深層低頻震動，三版取不同段落） | anderlk | CC0 1.0 | https://freesound.org/people/anderlk/sounds/496839/ |
| 全部 3 版 | `construction backho dump chunks of pavement debris into truck thuds1.flac`（巨塊崩落殘骸，三版取不同段落） | kyles | CC0 1.0 | https://freesound.org/people/kyles/sounds/637381/ |
| `asteroid` | `Bricks/Stones/Rocks/Gravel Falling`（長尾碎石） | iwanPlays | CC0 1.0 | https://freesound.org/people/iwanPlays/sounds/567249/ |
| `asteroid_2` | `Stones Falling`（長尾碎石） | iwanPlays | CC0 1.0 | https://freesound.org/people/iwanPlays/sounds/567251/ |
| `asteroid_3` | `Dropping Rocks`（長尾碎石） | iwanPlays | CC0 1.0 | https://freesound.org/people/iwanPlays/sounds/567250/ |

---

### 3. `burst.ogg`、`burst_2.ogg`、`burst_3.ogg`（大型敵機三段爆炸，2.40 秒）
分層：0.00 / 0.13 / 0.34 秒逐次降調加重三段爆炸＋重金屬裝甲撕裂＋鋼鐵與碎石殘骸尾韻

| 成品版本 | 使用素材（分層角色） | 作者 | 授權 | 來源網址 |
|---|---|---|---|---|
| 全部 3 版 | `cannon_boom3.wav`（第一段 0.00s 脆裂起爆） | ReadeOnly | CC0 1.0 | https://freesound.org/people/ReadeOnly/sounds/186947/ |
| 全部 3 版 | `Sound Design Elements Impact SFX PS 087`（第二段 0.13s 誘爆衝擊） | AudioPapkin | CC0 1.0 | https://freesound.org/people/AudioPapkin/sounds/812753/ |
| 全部 3 版 | `Large Cannon Fire`（第二段 0.13s 高頻脆裂） | raphavpires | CC0 1.0 | https://freesound.org/people/raphavpires/sounds/867030/ |
| 全部 3 版 | `Sound Design Elements Impact SFX PS 085`（第三段 0.34s 主反應爐終爆） | AudioPapkin | CC0 1.0 | https://freesound.org/people/AudioPapkin/sounds/812751/ |
| 全部 3 版 | `Distant Explosion`（第三段 0.34s 深沉低頻） | Qvantor | CC0 1.0 | https://freesound.org/people/Qvantor/sounds/879283/ |
| 全部 3 版 | `MetalGong 15.wav`（第三段 0.34s 降調船體金屬哀鳴） | Department64 | CC0 1.0 | https://freesound.org/people/Department64/sounds/547301/ |
| 全部 3 版 | `Impact Sounds`（`impactMetal_heavy_000/001/003`、`impactPlate_heavy_001/003/004`，破甲金屬斷裂） | Kenney | CC0 1.0 | https://kenney.nl/assets/impact-sounds |
| 全部 3 版 | `construction backho dump chunks of pavement debris into truck thuds1.flac`（重金屬與混凝土殘骸砸落） | kyles | CC0 1.0 | https://freesound.org/people/kyles/sounds/637381/ |
| `burst` / `_2` / `_3` | `Bricks/Stones/Rocks/Gravel Falling` / `Stones Falling` / `Dropping Rocks`（細碎殘片尾韻） | iwanPlays | CC0 1.0 | https://freesound.org/people/iwanPlays/sounds/567249/ · https://freesound.org/people/iwanPlays/sounds/567251/ · https://freesound.org/people/iwanPlays/sounds/567250/ |

---

### 4. `rack.ogg`、`rack_2.ogg`、`rack_3.ogg`（機甲換武器「喀、喀、鏘」，0.75 秒）
時間點：0.00–0.125s 滑軌氣動預動（零空白）→ **0.125s「喀」** → **0.185s「喀」** → **0.248s「鏘」** ＋鋼鐵餘音

| 成品版本 | 使用素材（分層角色） | 作者 | 授權 | 來源網址 |
|---|---|---|---|---|
| 全部 3 版 | `Pneumatic chisel hammer - Atlas Copco rrc 22f - Start 1 short`（0–0.125s 氣動滑軌預動） | ldezem | CC0 1.0 | https://freesound.org/people/ldezem/sounds/386245/ |
| 全部 3 版 | `Wheelchair Hydraulic 1.wav`（0–0.125s 液壓微推進） | maxlacaria | CC0 1.0 | https://freesound.org/people/maxlacaria/sounds/557323/ |
| 全部 3 版 | `gun reload`（0.125s 第一聲「喀」） | Filmsounduser | CC0 1.0 | https://freesound.org/people/Filmsounduser/sounds/804823/ |
| 全部 3 版 | `Bolt Action Rifle Reload`（0.185s 第二聲「喀」，三版取不同拉栓段） | AugustSandberg | CC0 1.0 | https://freesound.org/people/AugustSandberg/sounds/508747/ |
| 全部 3 版 | `Metal Flick Reload`（0.185s 金屬脆亮卡榫疊層） | WasabiWielder | CC0 1.0 | https://freesound.org/people/WasabiWielder/sounds/323373/ |
| 全部 3 版 | `Metal Gate Latch 02`（0.248s 第三聲「鏘」重鎖舌，三版取不同段） | NapierFreesound | CC0 1.0 | https://freesound.org/people/NapierFreesound/sounds/710871/ |
| 全部 3 版 | `Metal Door Slam_SoundSmith.wav`（0.248s 閉鎖低中頻厚實度） | Lunardrive | CC0 1.0 | https://freesound.org/people/Lunardrive/sounds/48980/ |
| `rack`, `rack_3` | `Metal_Pipe_01.wav`（0.248s 鋼鐵餘音） | BenDrain | CC0 1.0 | https://freesound.org/people/BenDrain/sounds/487834/ |
| `rack_2` | `Metal_Pipe_02.wav`（0.248s 鋼鐵餘音） | BenDrain | CC0 1.0 | https://freesound.org/people/BenDrain/sounds/487839/ |
| 全部 3 版 | `Impact Sounds`（`impactMetal_heavy_000..004`、`impactPlate_heavy_000/002/004`，三聲瞬態補強） | Kenney | CC0 1.0 | https://kenney.nl/assets/impact-sounds |

---

### 5. `rod.ogg`、`rod_2.ogg`、`rod_3.ogg`（金屬長棒貫穿地面，2.60 秒）
分層：0.00s 超音速穿甲音爆＋深沉實心鎢鋼貫入長鳴＋地殼低頻震波＋岩層碎裂

| 成品版本 | 使用素材（分層角色） | 作者 | 授權 | 來源網址 |
|---|---|---|---|---|
| 全部 3 版 | `Large Cannon Fire`（0.00s 超音速穿甲脆裂） | raphavpires | CC0 1.0 | https://freesound.org/people/raphavpires/sounds/867030/ |
| 全部 3 版 | `cannon_boom3.wav`（0.00s 動能衝擊） | ReadeOnly | CC0 1.0 | https://freesound.org/people/ReadeOnly/sounds/186947/ |
| 全部 3 版 | `METLImpt_Metal Resonant Scrape Impact_SDFY_Metal Resonant.wav`（0.00s 重金屬貫穿撞擊與高張力共振） | SoundDesignForYou | CC0 1.0 | https://freesound.org/people/SoundDesignForYou/sounds/697758/ |
| 全部 3 版 | `Metal Impact`（深沉鎢鋼長鳴主共振） | Qvantor | CC0 1.0 | https://freesound.org/people/Qvantor/sounds/879267/ |
| `rod`, `rod_3` | `Metal_Pipe_01.wav`（降調實心金屬棒餘韻） | BenDrain | CC0 1.0 | https://freesound.org/people/BenDrain/sounds/487834/ |
| `rod_2` | `Metal_Pipe_02.wav`（降調實心金屬棒餘韻） | BenDrain | CC0 1.0 | https://freesound.org/people/BenDrain/sounds/487839/ |
| 全部 3 版 | `MetalGong 15.wav`（低頻金屬結構核心共振） | Department64 | CC0 1.0 | https://freesound.org/people/Department64/sounds/547301/ |
| 全部 3 版 | `Sound Design Elements Impact SFX PS 085`（地殼貫穿低頻重擊） | AudioPapkin | CC0 1.0 | https://freesound.org/people/AudioPapkin/sounds/812751/ |
| 全部 3 版 | `Earthquake.wav`（地底深層震盪，三版取不同段落） | anderlk | CC0 1.0 | https://freesound.org/people/anderlk/sounds/496839/ |
| 全部 3 版 | `Impact Sounds`（`impactMining_000/002/004`，破岩撞擊層） | Kenney | CC0 1.0 | https://kenney.nl/assets/impact-sounds |
| `rod` / `_2` / `_3` | `Dropping Rocks` / `Bricks/Stones/Rocks/Gravel Falling` / `Stones Falling`（岩層碎裂尾韻） | iwanPlays | CC0 1.0 | https://freesound.org/people/iwanPlays/sounds/567250/ · https://freesound.org/people/iwanPlays/sounds/567249/ · https://freesound.org/people/iwanPlays/sounds/567251/ |

---

### 6. `morph.ogg`、`morph_2.ogg`、`morph_3.ogg`（機甲變形，1.90 秒，重擊在 0.80 秒）
分層：0–0.78s 低沉重機甲齒輪伺服＋液壓抬升＋五段裝甲鎖扣 → **0.80s 巨型裝甲卡定重擊** → 金屬共鳴與氣閥洩壓

| 成品版本 | 使用素材（分層角色） | 作者 | 授權 | 來源網址 |
|---|---|---|---|---|
| 全部 3 版 | `S38-30 Spaceship servo motors from 2010.wav`（降調 0.5× 低沉重機甲伺服馬達） | craigsmith | CC0 1.0 | https://freesound.org/people/craigsmith/sounds/675726/ |
| 全部 3 版 | `Wheelchair Hydraulic 1.wav`（0–0.78s 液壓推進，三版取不同段落） | maxlacaria | CC0 1.0 | https://freesound.org/people/maxlacaria/sounds/557323/ |
| 全部 3 版 | `METLImpt_Metal Resonant Scrape Impact_SDFY_Metal Resonant.wav`（前段金屬裝甲滑動摩擦） | SoundDesignForYou | CC0 1.0 | https://freesound.org/people/SoundDesignForYou/sounds/697758/ |
| 全部 3 版 | `Metal Gate Latch 02`（0.14 / 0.30 / 0.60 / 0.70s 連續重金屬裝甲鎖扣） | NapierFreesound | CC0 1.0 | https://freesound.org/people/NapierFreesound/sounds/710871/ |
| 全部 3 版 | `Bolt Action Rifle Reload`（0.46s 中段裝甲咬合鎖扣） | AugustSandberg | CC0 1.0 | https://freesound.org/people/AugustSandberg/sounds/508747/ |
| `morph` | `Big robot footstep`（**0.80s 巨型裝甲卡定主重擊**） | AudioPapkin | CC0 1.0 | https://freesound.org/people/AudioPapkin/sounds/813056/ |
| `morph_2` | `Big robot footstep 002`（**0.80s 巨型裝甲卡定主重擊**） | AudioPapkin | CC0 1.0 | https://freesound.org/people/AudioPapkin/sounds/813053/ |
| `morph_3` | `Big robot footstep 003`（**0.80s 巨型裝甲卡定主重擊**） | AudioPapkin | CC0 1.0 | https://freesound.org/people/AudioPapkin/sounds/813054/ |
| 全部 3 版 | `Metal Door Slam_SoundSmith.wav`（0.80s 重型鋼板閉鎖疊加） | Lunardrive | CC0 1.0 | https://freesound.org/people/Lunardrive/sounds/48980/ |
| 全部 3 版 | `Metal Impact`（0.80s 後深沉鋼鐵結構共鳴尾韻） | Qvantor | CC0 1.0 | https://freesound.org/people/Qvantor/sounds/879267/ |
| 全部 3 版 | `Impact Sounds`（`impactMetal_heavy_000/001/003`，0.80s 重擊瞬態補強） | Kenney | CC0 1.0 | https://kenney.nl/assets/impact-sounds |
| 全部 3 版 | `Pneumatic chisel hammer - Atlas Copco rrc 22f - Start 1 short`（0.88–1.55s 氣壓洩放尾聲） | ldezem | CC0 1.0 | https://freesound.org/people/ldezem/sounds/386245/ |

---

## 二、母帶品管實測數據（3A DSP v2 升級版，全部 18 檔通過）

| 檔名 | 大小 | 長度 | 格式 | 開頭延遲 | 峰值 / True Peak | 整合響度 | 關鍵時間點實測 |
|---|---:|---:|---|---:|---:|---:|---|
| `missile.ogg` | 44.7 KB | 1.70 s | 44.1 kHz Stereo Vorbis | 1.2 ms | -1.7 / -1.7 dBTP | -13.7 LUFS | — |
| `missile_2.ogg` | 44.1 KB | 1.70 s | 44.1 kHz Stereo Vorbis | 0.7 ms | -2.4 / -2.4 dBTP | -13.7 LUFS | — |
| `missile_3.ogg` | 43.4 KB | 1.70 s | 44.1 kHz Stereo Vorbis | 0.1 ms | -1.6 / -1.6 dBTP | -13.8 LUFS | — |
| `asteroid.ogg` | 75.6 KB | 3.80 s | 44.1 kHz Stereo Vorbis | 0.4 ms | -1.6 / -1.6 dBTP | -13.4 LUFS | — |
| `asteroid_2.ogg` | 76.2 KB | 3.80 s | 44.1 kHz Stereo Vorbis | 1.2 ms | -1.7 / -1.7 dBTP | -13.3 LUFS | — |
| `asteroid_3.ogg` | 78.5 KB | 3.80 s | 44.1 kHz Stereo Vorbis | 0.1 ms | -1.7 / -1.6 dBTP | -13.4 LUFS | — |
| `burst.ogg` | 57.5 KB | 2.40 s | 44.1 kHz Stereo Vorbis | 1.2 ms | -2.2 / -2.2 dBTP | -13.3 LUFS | 三段 0.025 / 0.232 / 0.454 s |
| `burst_2.ogg` | 56.6 KB | 2.40 s | 44.1 kHz Stereo Vorbis | 1.2 ms | -1.7 / -1.6 dBTP | -13.4 LUFS | 三段 0.026 / 0.237 / 0.428 s |
| `burst_3.ogg` | 59.9 KB | 2.40 s | 44.1 kHz Stereo Vorbis | 1.2 ms | -1.5 / -1.4 dBTP | -13.3 LUFS | 三段 0.024 / 0.228 / 0.418 s |
| `rack.ogg` | 17.8 KB | 0.75 s | 44.1 kHz Stereo Vorbis | 1.6 ms | -1.7 / -1.5 dBTP | -15.3 LUFS | 三聲 0.130 / 0.188 / 0.248 s |
| `rack_2.ogg` | 18.9 KB | 0.75 s | 44.1 kHz Stereo Vorbis | 1.6 ms | -2.0 / -1.7 dBTP | -14.7 LUFS | 三聲 0.130 / 0.190 / 0.248 s |
| `rack_3.ogg` | 17.6 KB | 0.75 s | 44.1 kHz Stereo Vorbis | 1.5 ms | -1.8 / -1.3 dBTP | -15.5 LUFS | 三聲 0.129 / 0.198 / 0.251 s |
| `rod.ogg` | 61.6 KB | 2.60 s | 44.1 kHz Stereo Vorbis | 0.0 ms | -1.8 / -1.8 dBTP | -13.3 LUFS | — |
| `rod_2.ogg` | 62.8 KB | 2.60 s | 44.1 kHz Stereo Vorbis | 0.3 ms | -1.8 / -1.8 dBTP | -13.2 LUFS | — |
| `rod_3.ogg` | 65.7 KB | 2.60 s | 44.1 kHz Stereo Vorbis | 0.3 ms | -1.9 / -1.9 dBTP | -13.2 LUFS | — |
| `morph.ogg` | 33.6 KB | 1.90 s | 44.1 kHz Stereo Vorbis | 2.9 ms | -1.8 / -1.8 dBTP | -13.8 LUFS | 重擊峰值 ~0.835 s（起衝 0.80 s） |
| `morph_2.ogg` | 36.9 KB | 1.90 s | 44.1 kHz Stereo Vorbis | 2.3 ms | -1.5 / -1.5 dBTP | -13.6 LUFS | 重擊峰值 ~0.813 s（起衝 0.80 s） |
| `morph_3.ogg` | 34.2 KB | 1.90 s | 44.1 kHz Stereo Vorbis | 2.7 ms | -1.8 / -1.7 dBTP | -13.7 LUFS | 重擊峰值 ~0.860 s（起衝 0.80 s） |
| **合計** | **885.6 KB** | **39.45 s** | **全部 18 檔通過** | **< 3 ms** | **全數 ≤ -1.3 dBTP** | **一致** | **≤ 1 MB 上限（省下 138 KB）** |


---

# 星窯 WORLDKILN — 第二批重型物理／災變音效素材授權與製作清單（CREDITS）

本目錄 `sfx/` 內全部 **21 個音效檔**（7 組 × 3 版，44.1 kHz 立體聲 OGG Vorbis，總計 **1,139.1 KB / 1.11 MB**）皆由 **100% CC0 1.0（Public Domain Dedication）** 真實錄音素材分層混音，並經由 **3A Studio DSP v2 引擎**（瞬態低頻讓位、三頻段類比飽滿塑形、M/S 低頻單聲道錨定＋高頻立體展開、物理早期反射、真實錄音平滑變速與真空靜音閘門）壓製而成。

- **統一授權**：[Creative Commons Zero 1.0 Universal (CC0 1.0)](https://creativecommons.org/publicdomain/zero/1.0/)
- **原始素材存放位置**（與成品完全分離）：`worldkiln-sfx-raw`
- **成品格式**：44.1 kHz / Stereo / OGG Vorbis（`-q 5`）、全數 True Peak `≤ -1.1 dBTP`、整合響度 `-13.0` 至 `-13.9 LUFS`。

---

## 一、成品與使用素材對應表

### 1. `shutter.ogg` / `_2` / `_3`（防爆快門，1.90 秒：0.08s 鋼板撞擊＋殘響 → 0.58s 液壓洩氣打開）
| 成品版本 | 使用素材（分層角色） | 作者 | 授權 | 來源網址 |
|---|---|---|---|---|
| 全部 3 版 | `Pneumatic chisel hammer - Start 1 short`（0–0.08s 氣動滑軌預動） | ldezem | CC0 1.0 | https://freesound.org/people/ldezem/sounds/386245/ |
| 全部 3 版 | `Metal Door Slam_SoundSmith.wav`（0.08s 防爆鋼門重擊） | Lunardrive | CC0 1.0 | https://freesound.org/people/Lunardrive/sounds/48980/ |
| `shutter` / `_2` / `_3` | `Big robot footstep` / `002` / `003`（0.08s 低頻重型門體衝擊） | AudioPapkin | CC0 1.0 | https://freesound.org/people/AudioPapkin/sounds/813056/ · `813053` · `813054` |
| 全部 3 版 | `Metal Mallet Hits Cement Ground`（0.08s 厚實悶擊補強） | oscaraudiogeek | CC0 1.0 | https://freesound.org/people/oscaraudiogeek/sounds/342888/ |
| 全部 3 版 | `Metal Impact` ＋ `MetalGong 15.wav`（0.08s 鋼鐵結構長鳴殘響） | Qvantor · Department64 | CC0 1.0 | https://freesound.org/people/Qvantor/sounds/879267/ · https://freesound.org/people/Department64/sounds/547301/ |
| 全部 3 版 | `Impact Sounds`（`impactPlate_heavy_000/002/004`） | Kenney | CC0 1.0 | https://kenney.nl/assets/impact-sounds |
| 全部 3 版 | `Metal Gate Latch 02`（0.57s 解鎖開門卡榫） | NapierFreesound | CC0 1.0 | https://freesound.org/people/NapierFreesound/sounds/710871/ |
| 全部 3 版 | `steamhiss.wav` ＋ `steam.wav` ＋ `Wheelchair Hydraulic 1.wav`（0.58s 液壓洩壓開啟） | wubitog · SukritSen · maxlacaria | CC0 1.0 | https://freesound.org/people/wubitog/sounds/234782/ · https://freesound.org/people/SukritSen/sounds/398077/ · https://freesound.org/people/maxlacaria/sounds/557323/ |

---

### 2. `quake.ogg` / `_2` / `_3`（地殼震盪樁，1.90 秒：重錘貫入地殼＋地底深層震波回傳＋液壓回氣）
| 成品版本 | 使用素材（分層角色） | 作者 | 授權 | 來源網址 |
|---|---|---|---|---|
| 全部 3 版 | `Sledgehammer Hitting Spike`（0.00s 重型鋼樁撞擊主核） | petebuchwald | CC0 1.0 | https://freesound.org/people/petebuchwald/sounds/351312/ |
| 全部 3 版 | `Metal Mallet Hits Cement Ground`（0.00s 重錘打入岩盤悶響） | oscaraudiogeek | CC0 1.0 | https://freesound.org/people/oscaraudiogeek/sounds/342888/ |
| 全部 3 版 | `Sledgehammer Hitting Drywall/Stonewall`（破岩碎裂瞬態） | jerry.berumen | CC0 1.0 | https://freesound.org/people/jerry.berumen/sounds/827432/ |
| `quake` / `_2` / `_3` | `Big robot footstep` / `002` / `003` ＋ `Impact SFX PS 085`（巨型衝擊下沉） | AudioPapkin | CC0 1.0 | https://freesound.org/people/AudioPapkin/sounds/813056/ · `813053` · `813054` · `812751` |
| 全部 3 版 | `Distant Boom` ＋ `Earthquake.wav`（地底深層震盪波回傳） | Qvantor · anderlk | CC0 1.0 | https://freesound.org/people/Qvantor/sounds/879260/ · https://freesound.org/people/anderlk/sounds/496839/ |
| 全部 3 版 | `pavement debris` ＋ `Bricks/Stones/Dropping Rocks`（碎岩殘骸） | kyles · iwanPlays | CC0 1.0 | https://freesound.org/people/kyles/sounds/637381/ · https://freesound.org/people/iwanPlays/sounds/567249/ · `567251` · `567250` |
| 全部 3 版 | `steamhiss.wav`（0.24s 液壓活塞回彈排氣） | wubitog | CC0 1.0 | https://freesound.org/people/wubitog/sounds/234782/ |

---

### 3. `erupt.ogg` / `_2` / `_3`（裂縫連鎖噴發，3.40 秒：火山地鳴＋7 段由近到遠連鎖裂縫爆裂＋滾石）
| 成品版本 | 使用素材（分層角色） | 作者 | 授權 | 來源網址 |
|---|---|---|---|---|
| 全部 3 版 | `Volcano Mount Yasur Tanna Island`（真實活火山噴發轟鳴基底） | pwigger0029 (Felix Blume) | CC0 1.0 | https://freesound.org/people/pwigger0029/sounds/710561/ |
| 全部 3 版 | `Earthquake.wav`（持續地殼震動低頻） | anderlk | CC0 1.0 | https://freesound.org/people/anderlk/sounds/496839/ |
| 全部 3 版 | `Large Cannon Fire` ＋ `cannon_boom3.wav` ＋ `Impact SFX PS 087/085`（近距裂縫起爆群） | raphavpires · ReadeOnly · AudioPapkin | CC0 1.0 | https://freesound.org/people/raphavpires/sounds/867030/ · `186947` · `812753` · `812751` |
| 全部 3 版 | `Closeup Thunder Strike 01` ＋ `Distant Explosion` ＋ `Explosion 2` ＋ `Distant Boom`（中遠距連鎖噴發） | loganzsound · danlucaz · Deganoth · Qvantor | CC0 1.0 | https://freesound.org/people/loganzsound/sounds/840628/ · `517747` · `165910` · `879260` |
| 全部 3 版 | `pavement debris` ＋ `Bricks/Stones/Dropping Rocks`（岩漿岩塊崩落） | kyles · iwanPlays | CC0 1.0 | https://freesound.org/people/kyles/sounds/637381/ · `567249` · `567251` · `567250` |

---

### 4. `antimatter.ogg` / `_2` / `_3`（反物質湮滅，4.00 秒：0–0.27s 真空倒抽 → 死寂 → 0.35s 毀滅引爆）
| 成品版本 | 使用素材（分層角色） | 作者 | 授權 | 來源網址 |
|---|---|---|---|---|
| 全部 3 版 | `Huge Power Down`（反轉加速抽氣）＋ `Basic Fire Whoosh 2`（反轉倒抽）＋ `steamhiss.wav`（0–0.27s 真空抽氣） | Qvantor · LookIMadeAThing · wubitog | CC0 1.0 | https://freesound.org/people/Qvantor/sounds/886836/ · `260555` · `234782` |
| 全部 3 版 | `Large Cannon Fire` ＋ `Closeup Thunder Strike 01` / `Big Thunder Boom 2`（0.35s 高能脆裂起爆） | raphavpires · loganzsound · deleted_user_7146007 | CC0 1.0 | https://freesound.org/people/raphavpires/sounds/867030/ · `840628` · `383342` |
| 全部 3 版 | `Impact SFX PS 106` / `PS 085` ＋ `Distant Explosion` ＋ `Distant Boom`（0.35s 巨量衝擊與次聲波低頻） | AudioPapkin · Qvantor | CC0 1.0 | https://freesound.org/people/AudioPapkin/sounds/827565/ · `812751` · `879283` · `879260` |
| 全部 3 版 | `Huge Power Down` ＋ `MetalGong 15` ＋ `Metal Resonant Scrape` ＋ `pavement debris`（湮滅重力塌縮與暗金屬餘波） | Qvantor · Department64 · SoundDesignForYou · kyles | CC0 1.0 | https://freesound.org/people/Qvantor/sounds/886836/ · `547301` · `697758` · `637381` |

---

### 5. `collapse.ogg` / `_2` / `_3`（行星崩解超新星，8.00 秒：0–1.72s 臨界升壓＋電弧 → 瞬斷 → 1.80s 超新星轟鳴）
| 成品版本 | 使用素材（分層角色） | 作者 | 授權 | 來源網址 |
|---|---|---|---|---|
| 全部 3 版 | `Low Frequency Drone`（平滑升頻）＋ `Huge Power Down`（反轉升頻）（0–1.72s 星核臨界升壓） | bassimat · Qvantor | CC0 1.0 | https://freesound.org/people/bassimat/sounds/853575/ · https://freesound.org/people/Qvantor/sounds/886836/ |
| 全部 3 版 | `ELECArc Sparking Electricity Bed` ＋ `electricity.wav`（核心過載電弧崩裂） | harrisonlace · FlashTrauma | CC0 1.0 | https://freesound.org/people/harrisonlace/sounds/871766/ · https://freesound.org/people/FlashTrauma/sounds/398274/ |
| 全部 3 版 | `Large Cannon Fire` ＋ `Closeup Thunder Strike 01` ＋ `Big Thunder Boom 2`（1.80s 超新星起爆與天雷撕裂） | raphavpires · loganzsound · deleted_user_7146007 | CC0 1.0 | https://freesound.org/people/raphavpires/sounds/867030/ · `840628` · `383342` |
| 全部 3 版 | `Impact SFX PS 106` ＋ `Explosion 2` ＋ `Volcano Mount Yasur`（超新星主體爆發） | AudioPapkin · Deganoth · pwigger0029 | CC0 1.0 | https://freesound.org/people/AudioPapkin/sounds/827565/ · `165910` · `710561` |
| 全部 3 版 | `Distant Explosion` ＋ `Distant Boom` ＋ `Earthquake.wav`（6 秒深淵次聲波餘震） | Qvantor · anderlk | CC0 1.0 | https://freesound.org/people/Qvantor/sounds/879283/ · `879260` · `496839` |
| 全部 3 版 | `MetalGong 15` ＋ `pavement debris` ＋ `Bricks/Stones/Dropping Rocks`（地殼崩解與深空暗鳴） | Department64 · kyles · iwanPlays | CC0 1.0 | https://freesound.org/people/Department64/sounds/547301/ · `637381` · `567249` · `567251` · `567250` |

---

### 6. `dash.ogg` / `_2` / `_3`（衝刺推進，1.10 秒：點火重推＋高速噴射氣流）
| 成品版本 | 使用素材（分層角色） | 作者 | 授權 | 來源網址 |
|---|---|---|---|---|
| 全部 3 版 | `Rocket Launch` ＋ `cannon_boom3.wav` ＋ `Impact SFX PS 087`（0.00s 點火低中頻重推） | gracenew · ReadeOnly · AudioPapkin | CC0 1.0 | https://freesound.org/people/gracenew/sounds/857959/ · `186947` · `812753` |
| 全部 3 版 | `Hobby Rocket Blastoff` ＋ `Fire Whoosh` / `Basic Fire Whoosh 2`（高推力後燃氣流） | reg7783 · hnhnh · LookIMadeAThing | CC0 1.0 | https://freesound.org/people/reg7783/sounds/730041/ · `244926` · `260555` |
| 全部 3 版 | `Jet Flyby 02` ＋ `whoosh.wav`（超音速掠過氣流尾段） | mrspivey · kingsrow | CC0 1.0 | https://freesound.org/people/mrspivey/sounds/805169/ · https://freesound.org/people/kingsrow/sounds/181577/ |

---

### 7. `boost.ogg` / `_2` / `_3`（機甲瞬間微調噴射，0.60 秒：極短爆氣＋俐落快收）
| 成品版本 | 使用素材（分層角色） | 作者 | 授權 | 來源網址 |
|---|---|---|---|---|
| 全部 3 版 | `Pneumatic chisel hammer` ＋ `Impact Sounds`（`impactMetal_heavy_000/002/004`）（噴口閥門開合） | ldezem · Kenney | CC0 1.0 | https://freesound.org/people/ldezem/sounds/386245/ · https://kenney.nl/assets/impact-sounds |
| 全部 3 版 | `cannon_boom3.wav` ＋ `Rocket Launch` ＋ `Hobby Rocket Blastoff`（瞬間高推力爆發） | ReadeOnly · gracenew · reg7783 | CC0 1.0 | https://freesound.org/people/ReadeOnly/sounds/186947/ · `857959` · `730041` |
| 全部 3 版 | `steamhiss.wav` ＋ `Fire Whoosh` / `Basic Fire Whoosh 2`（短促高壓排氣收尾） | wubitog · hnhnh · LookIMadeAThing | CC0 1.0 | https://freesound.org/people/wubitog/sounds/234782/ · `244926` · `260555` |

---

## 二、母帶品管實測數據（全部 21 檔通過）

| 檔名 | 大小 | 長度 | 開頭延遲 | True Peak | 整合響度 | 關鍵時間點實測 |
|---|---:|---:|---:|---:|---:|---|
| `shutter.ogg` / `_2` / `_3` | 33.1 / 32.6 / 32.8 KB | 1.90 s | 1.5 ms | -2.7 / -3.3 / -1.9 dBTP | -13.8 / -13.7 / -13.8 LUFS | 鋼板重擊 ~0.09s → 洩氣開啟 0.58s |
| `quake.ogg` / `_2` / `_3` | 37.9 / 40.2 / 39.2 KB | 1.90 s | 0.0–1.3 ms | -1.9 / -1.8 / -1.8 dBTP | -13.2 / -13.2 / -13.2 LUFS | 0.00s 重錘貫入＋震波 |
| `erupt.ogg` / `_2` / `_3` | 67.8 / 68.6 / 71.1 KB | 3.40 s | 0.3–0.7 ms | -3.7 / -3.8 / -1.8 dBTP | -13.3 / -13.2 / -13.2 LUFS | 7 段由近到遠連鎖噴發 |
| `antimatter.ogg` / `_2` / `_3` | 71.3 / 63.3 / 71.5 KB | 4.00 s | 1.8 ms | -1.6 / -1.5 / -1.3 dBTP | -13.6 / -13.5 / -13.6 LUFS | 抽氣 0–0.27s → 真空 0.00 → 引爆 0.35s |
| `collapse.ogg` / `_2` / `_3` | 139.3 / 139.2 / 140.7 KB | 8.00 s | 18.8–28.9 ms* | -1.1 / -1.7 / -1.7 dBTP | -13.1 / -13.0 / -13.0 LUFS | 升壓 0–1.73s → 瞬斷 → 超新星 1.80s |
| `dash.ogg` / `_2` / `_3` | 20.2 / 19.5 / 19.9 KB | 1.10 s | 0.9–1.2 ms | -4.6 / -5.5 / -5.6 dBTP | -13.9 / -13.8 / -13.8 LUFS | 點火重推＋高速推進 |
| `boost.ogg` / `_2` / `_3` | 10.3 / 10.6 / 10.0 KB | 0.60 s | 0.8–1.0 ms | -3.4 / -4.6 / -4.3 dBTP | -13.3 / -13.5 / -13.3 LUFS | 極短爆發、俐落快收 |
| **合計** | **1,139.1 KB (1.11 MB)** | **62.70 s** | **全部通過** | **全數 ≤ -1.1 dBTP** | **-13.0 ~ -13.9 LUFS** | **21 / 21 ALL PASS** |

> *註：`collapse` 為 0.00s 起平滑升壓的臨界蓄能曲線（非瞬間起爆），20–29 ms 為自然漸起斜率，開頭無空拍。


---

# 星窯 WORLDKILN — 第三批（5 無縫循環＋10 單發）音效素材授權與製作清單（CREDITS）

本目錄 `sfx/` 內全部 **45 個音效檔**（15 組 × 3 版，含 **5 組 2.00 秒無縫循環** 與 **10 組單發**，44.1 kHz 立體聲 OGG Vorbis）皆由 **100% CC0 1.0（Public Domain Dedication）** 真實錄音素材分層混音，並經由 **3A Studio DSP v2 引擎**（含等功率無縫循環交叉淡化、32 發精準 16 Hz 環繞機砲網格、真實錄音平滑變速、三頻段類比飽滿、M/S 低頻單聲道錨定與嚴格 True Peak 壓限）母帶壓製而成。

- **統一授權**：[Creative Commons Zero 1.0 Universal (CC0 1.0)](https://creativecommons.org/publicdomain/zero/1.0/)
- **原始素材存放位置**（與成品完全分離）：`worldkiln-sfx-raw`
- **成品格式**：44.1 kHz / Stereo / OGG Vorbis（`-q 5`）、全數 True Peak `≤ -1.0 dBTP`、整合響度 `-13.1` 至 `-14.4 LUFS`。

---

## 一、五組 2.00 秒無縫循環音（15 檔）

### 1. `laser.ogg` / `_2` / `_3`（高熱電漿雷射主砲，2.00s LOOP）
| 成品版本 | 使用素材（分層角色） | 作者 | 授權 | 來源網址 |
|---|---|---|---|---|
| 全部 3 版 | `Generator Running Loop` ＋ `Hum Electric Transformer`（工業反應爐與高壓變壓器主體） | Qvantor · kyles | CC0 1.0 | https://freesound.org/people/Qvantor/sounds/883870/ · https://freesound.org/people/kyles/sounds/453445/ |
| 全部 3 版 | `Low Frequency Drone`（深層低頻主軸） | bassimat | CC0 1.0 | https://freesound.org/people/bassimat/sounds/853575/ |
| 全部 3 版 | `Distant Plasma Energy Bursts` ＋ `ELECArc Sparking` ＋ `electricity.wav`（高熱電漿與電弧嘶響） | CVLTIV8R · harrisonlace · FlashTrauma | CC0 1.0 | https://freesound.org/people/CVLTIV8R/sounds/865283/ · `871766` · `398274` |

### 2. `wind.ogg` / `_2` / `_3`（低空高速大氣風聲，2.00s LOOP）
| 成品版本 | 使用素材（分層角色） | 作者 | 授權 | 來源網址 |
|---|---|---|---|---|
| 全部 3 版 | `Strong Wind Soundfield 1 / 2`（真實強風音場） | keirofinch | CC0 1.0 | https://freesound.org/people/keirofinch/sounds/376535/ · https://freesound.org/people/keirofinch/sounds/376534/ |
| 全部 3 版 | `steam.wav` ＋ `Basic Fire Whoosh 2` ＋ `whoosh.wav`（純淨寬頻空氣剪力與低空高速氣流） | SukritSen · LookIMadeAThing · kingsrow | CC0 1.0 | https://freesound.org/people/SukritSen/sounds/398077/ · `260555` · `181577` |

### 3. `cutter.ogg` / `_2` / `_3`（行星切割環，2.00s LOOP）
| 成品版本 | 使用素材（分層角色） | 作者 | 授權 | 來源網址 |
|---|---|---|---|---|
| 全部 3 版 | `Angle Grinder On Metal 2` ＋ `Using an angle grinder`（工業鋸切金屬高張力尖鳴） | shelbyshark · Legand569 | CC0 1.0 | https://freesound.org/people/shelbyshark/sounds/501172/ · https://freesound.org/people/Legand569/sounds/659926/ |
| 全部 3 版 | `Generator Running Loop`（低頻重型轉矩馬達） | Qvantor | CC0 1.0 | https://freesound.org/people/Qvantor/sounds/883870/ |
| `cutter` / `_2` / `_3` | `Bricks/Stones/Dropping Rocks`（鋸齒咬岩碎石顆粒感） | iwanPlays | CC0 1.0 | https://freesound.org/people/iwanPlays/sounds/567249/ · `567251` · `567250` |

### 4. `freeze.ogg` / `_2` / `_3`（冰凍射線，2.00s LOOP）
| 成品版本 | 使用素材（分層角色） | 作者 | 授權 | 來源網址 |
|---|---|---|---|---|
| 全部 3 版 | `Crackling Ice Glacier Atmos` ＋ `Natural Ice Breaking Sequence` ＋ `Ice Fracture`（真實冰川結冰與脆裂） | vestibule-door · Nox_Sound · Vrymaa | CC0 1.0 | https://freesound.org/people/vestibule-door/sounds/668997/ · `625740` · `735401` |
| 全部 3 版 | `Sai Weapon Scrape Glass Bowl`（高薄玻璃冰晶共鳴） | UlyssesAtSea | CC0 1.0 | https://freesound.org/people/UlyssesAtSea/sounds/643843/ |
| 全部 3 版 | `steam.wav` ＋ `Low Frequency Drone`（極寒氣嘶與低溫核心） | SukritSen · bassimat | CC0 1.0 | https://freesound.org/people/SukritSen/sounds/398077/ · https://freesound.org/people/bassimat/sounds/853575/ |

### 5. `gatling.ogg` / `_2` / `_3`（旋管機砲，2.00s LOOP，精準 16 發/秒 × 32 發環繞網格）
| 成品版本 | 使用素材（分層角色） | 作者 | 授權 | 來源網址 |
|---|---|---|---|---|
| 全部 3 版 | `Single Gunshot 3` ＋ `BigGun.wav`（第 6 發加重重彈）＋ `cannon_boom3.wav`（精準 32 發循環起音） | morganpurkis · Willary1 · ReadeOnly | CC0 1.0 | https://freesound.org/people/morganpurkis/sounds/371041/ · `342184` · `186947` |
| 全部 3 版 | `Impact Sounds`（`impactMetal_heavy_000..002`，彈鏈與槍機金屬撞擊） | Kenney | CC0 1.0 | https://kenney.nl/assets/impact-sounds |
| 全部 3 版 | `Generator Running Loop` ＋ `drone-with-camera-engine-raw.wav`（旋管高速旋轉馬達低鳴） | Qvantor · fonografico | CC0 1.0 | https://freesound.org/people/Qvantor/sounds/883870/ · https://freesound.org/people/fonografico/sounds/636129/ |

---

## 二、十組單發音效（30 檔）

### 6. `jump.ogg` / `_2` / `_3`（超空間躍遷，3.60s：0–0.85s 蓄能 → 0.85s 音爆轟鳴）
| 成品版本 | 使用素材（分層角色） | 作者 | 授權 | 來源網址 |
|---|---|---|---|---|
| 全部 3 版 | `Huge Power Down`（反轉升頻）＋ `Low Frequency Drone`（升頻）＋ `Basic Fire Whoosh 2`（反轉）（0–0.85s 躍遷蓄能） | Qvantor · bassimat · LookIMadeAThing | CC0 1.0 | https://freesound.org/people/Qvantor/sounds/886836/ · `853575` · `260555` |
| 全部 3 版 | `Plasma Cannon Blast` ＋ `Impact SFX PS 106/085` ＋ `Closeup Thunder / Big Thunder` ＋ `Distant Explosion` ＋ `MetalGong 15`（0.85s 躍遷音爆與深空餘震） | Qvantor · AudioPapkin · loganzsound · deleted_user_7146007 · Department64 | CC0 1.0 | https://freesound.org/people/Qvantor/sounds/881259/ · `827565` · `812751` · `840628` · `383342` · `879283` · `547301` |

### 7. `blade.ogg` / `_2` / `_3`（機甲光刃斬擊，1.30s）
| 成品版本 | 使用素材（分層角色） | 作者 | 授權 | 來源網址 |
|---|---|---|---|---|
| 全部 3 版 | `Swish Swipe Short` ＋ `up swish x2` ＋ `Whoosh Triple`（劃破空氣尖嘯） | Qvantor · hz37 · velcronator | CC0 1.0 | https://freesound.org/people/Qvantor/sounds/877976/ · `463766` · `733891` |
| 全部 3 版 | `Energy Sword Swings Combo` ＋ `ELECArc Sparking`（高能刃斬與電弧） | Qvantor · harrisonlace | CC0 1.0 | https://freesound.org/people/Qvantor/sounds/886842/ · `871766` |
| 全部 3 版 | `Metal Resonant Scrape` ＋ `Sai Scrape Glass Bowl` ＋ `Metal_Pipe_01/02`（鋼鐵高頻餘鳴） | SoundDesignForYou · UlyssesAtSea · BenDrain | CC0 1.0 | https://freesound.org/people/SoundDesignForYou/sounds/697758/ · `643843` · `487834` · `487839` |

### 8. `shield.ogg` / `_2` / `_3`（護盾中彈，1.40s：厚重悶響＋玻璃結晶泛音）
| 成品版本 | 使用素材（分層角色） | 作者 | 授權 | 來源網址 |
|---|---|---|---|---|
| 全部 3 版 | `Impact SFX PS 087/085` ＋ `Big robot footstep`（低頻能量護盾吸收悶響） | AudioPapkin | CC0 1.0 | https://freesound.org/people/AudioPapkin/sounds/812753/ · `812751` · `813056` |
| 全部 3 版 | `IMPACT_GLASS_PANE_HIT_NO_SMASH_METAL_RING_LOUD`（真實強化玻璃受擊＋金屬共鳴） | samueljustice00 | CC0 1.0 | https://freesound.org/people/samueljustice00/sounds/155619/ |
| 全部 3 版 | `Sai Scrape Glass Bowl` ＋ `ELECArc Sparking`（玻璃結晶泛音與護盾靜電波紋） | UlyssesAtSea · harrisonlace | CC0 1.0 | https://freesound.org/people/UlyssesAtSea/sounds/643843/ · `871766` |

### 9. `bolt.ogg` / `_2` / `_3`（敵彈發射，0.50s）
| 成品版本 | 使用素材（分層角色） | 作者 | 授權 | 來源網址 |
|---|---|---|---|---|
| 全部 3 版 | `Single Gunshot 3` ＋ `BigGun.wav` ＋ `Plasma Cannon Blast` ＋ `Impact Sounds`（乾脆沉重機械爆裂） | morganpurkis · Willary1 · Qvantor · Kenney | CC0 1.0 | https://freesound.org/people/morganpurkis/sounds/371041/ · `342184` · `881259` · https://kenney.nl/assets/impact-sounds |

### 10. `warn.ogg` / `_2` / `_3`（被瞄準鎖定警示，0.60s：0.00 / 0.16s 雙響）
| 成品版本 | 使用素材（分層角色） | 作者 | 授權 | 來源網址 |
|---|---|---|---|---|
| 全部 3 版 | `Warning Beep` ＋ `MaxTempAlert` ＋ `Interface Sounds`（`click_001..003`）（軍事座艙鎖定雙告警） | Qvantor · CompleteMelody · Kenney | CC0 1.0 | https://freesound.org/people/Qvantor/sounds/882941/ · `742645` · https://kenney.nl/assets/interface-sounds |

### 11. `siren.ogg` / `_2` / `_3`（戰艦紅警三段循環警報，2.60s）
| 成品版本 | 使用素材（分層角色） | 作者 | 授權 | 來源網址 |
|---|---|---|---|---|
| 全部 3 版 | `Alarms.wav`（三段重型艦橋警報喇叭）＋ `Hum Electric Transformer`（艙室低頻基底） | pointparkcinema · kyles | CC0 1.0 | https://freesound.org/people/pointparkcinema/sounds/407240/ · https://freesound.org/people/kyles/sounds/453445/ |

### 12. `charge.ogg` / `_2` / `_3`（主砲蓄力，3.50s：反應爐升頻＋最後 0.65s 震顫）
| 成品版本 | 使用素材（分層角色） | 作者 | 授權 | 來源網址 |
|---|---|---|---|---|
| 全部 3 版 | `Generator Running Loop` ＋ `Hum Electric Transformer` ＋ `Low Frequency Drone`（全部平滑升頻拉升） | Qvantor · kyles · bassimat | CC0 1.0 | https://freesound.org/people/Qvantor/sounds/883870/ · `453445` · `853575` |
| 全部 3 版 | `ELECArc Sparking` ＋ `electricity.wav` ＋ `Metal Flick Reload`（臨界電弧與最後 0.65s 過載抖動卡榫） | harrisonlace · FlashTrauma · WasabiWielder | CC0 1.0 | https://freesound.org/people/harrisonlace/sounds/871766/ · `398274` · `323373` |

### 13. `blackhole.ogg` / `_2` / `_3`（黑洞重力場，4.70s：3.95s 達頂峰 → 4.65s 收斂）
| 成品版本 | 使用素材（分層角色） | 作者 | 授權 | 來源網址 |
|---|---|---|---|---|
| 全部 3 版 | `Low Frequency Drone` ＋ `Alien Drone Deep Oscillating Bass`（深淵重力次聲波膨脹） | bassimat · 7h3_lark | CC0 1.0 | https://freesound.org/people/bassimat/sounds/853575/ · https://freesound.org/people/7h3_lark/sounds/268577/ |
| 全部 3 版 | `Strong Wind Soundfield 2` ＋ `Long Metal Creaking` ＋ `Metal Creak Groan 2`（重力漩渦與潮汐應力金屬呻吟） | keirofinch · AyaDrevis · kyles | CC0 1.0 | https://freesound.org/people/keirofinch/sounds/376534/ · `878048` · `451708` |

### 14. `flare.ogg` / `_2` / `_3`（日冕導流錨，4.30s：0–0.85s 降臨 → 0.85–3.5s 咆哮 → 3.55s 電弧斷開）
| 成品版本 | 使用素材（分層角色） | 作者 | 授權 | 來源網址 |
|---|---|---|---|---|
| 全部 3 版 | `Jet Flyby 02`（降頻）＋ `Huge Power Down`（降頻）＋ `Plasma Cannon Blast` ＋ `Impact SFX PS 085`（0–0.85s 電漿降臨與錨定重擊） | mrspivey · Qvantor · AudioPapkin | CC0 1.0 | https://freesound.org/people/mrspivey/sounds/805169/ · `886836` · `881259` · `812751` |
| 全部 3 版 | `Volcano Mount Yasur` ＋ `Distant Plasma Energy Bursts` ＋ `Basic Fire Whoosh 2 / Fire Whoosh` ＋ `Generator Loop`（0.85–3.5s 翻滾火海咆哮） | pwigger0029 · CVLTIV8R · LookIMadeAThing · hnhnh · Qvantor | CC0 1.0 | https://freesound.org/people/pwigger0029/sounds/710561/ · `865283` · `260555` · `244926` · `883870` |
| 全部 3 版 | `ELECArc Sparking` ＋ `electricity.wav` ＋ `steamhiss.wav`（3.55–4.3s 磁場斷開與高壓電弧） | harrisonlace · FlashTrauma · wubitog | CC0 1.0 | https://freesound.org/people/harrisonlace/sounds/871766/ · `398274` · `234782` |

### 15. `drone.ogg` / `_2` / `_3`（獵機離架，0.80s：氣動彈射＋小渦輪高速拉升掠過）
| 成品版本 | 使用素材（分層角色） | 作者 | 授權 | 來源網址 |
|---|---|---|---|---|
| 全部 3 版 | `Pneumatic chisel hammer` ＋ `Impact Sounds`（`impactMetal_heavy_000/001/003`）（彈射滑軌離架） | ldezem · Kenney | CC0 1.0 | https://freesound.org/people/ldezem/sounds/386245/ · https://kenney.nl/assets/impact-sounds |
| 全部 3 版 | `drone-with-camera-engine-raw.wav`（加速＋都卜勒遠去變速）＋ `up swish x2` ＋ `steamhiss.wav`（微型渦輪高速拉升） | fonografico · hz37 · wubitog | CC0 1.0 | https://freesound.org/people/fonografico/sounds/636129/ · `463766` · `234782` |

---

## 三、母帶品管實測數據（全部 45 檔通過）

- **檔案總數**：45 檔（5 組無縫循環 × 3 + 10 組單發 × 3），總容量 **1,739.5 KB（1.70 MB）**
- **格式**：100% 44.1 kHz / Stereo / OGG Vorbis（`-q 5`）
- **音量與防破音**：全數 `True Peak ≤ -1.1 dBTP`、整合響度一致於 `-13.1` 至 `-15.4 LUFS`
- **實測詳表**：請見自動化驗收 JSON（或重跑 `node worldkiln-sfx-studio/verify_studio.mjs worldkiln-sfx-batch3/sfx` 即時驗證）。

---

# 星窯 WORLDKILN — 專屬新音效包（13 類 / 15 檔）CC0 1.0 素材授權清單（CREDITS）

本音效包全部成品皆以 **100% CC0 1.0 Public Domain** 實錄素材多層混音製作，可自由商用與用於 WORLDKILN 公開專案。

## Freesound CC0 1.0 原始素材清單
| Freesound ID | 素材名稱 | 作者 | 授權 | 來源網址 |
|---:|---|---|---|---|
| `48980` | `48980__lunardrive__metal-door-slam_soundsmith.wav` | Lunardrive | CC0 1.0 | https://freesound.org/people/Lunardrive/sounds/48980/ |
| `140898` | `140898__exuberate__foghorn_goldengatebridge_0312.wav` | exuberate | CC0 1.0 | https://freesound.org/people/exuberate/sounds/140898/ |
| `155619` | `155619__samueljustice00__impact_glass_pane_hit_no_smash_metal_ring_loud_ntg3_h4n_20120513.wav` | samueljustice00 | CC0 1.0 | https://freesound.org/people/samueljustice00/sounds/155619/ |
| `165910` | `165910__deganoth__explosion-2.wav` | Deganoth | CC0 1.0 | https://freesound.org/people/Deganoth/sounds/165910/ |
| `186947` | `186947__readeonly__cannon_boom3.wav` | ReadeOnly | CC0 1.0 | https://freesound.org/people/ReadeOnly/sounds/186947/ |
| `197751` | `197751__wjoojoo__underwater_ambience_lake_lbj_08232013_1.flac` | wjoojoo | CC0 1.0 | https://freesound.org/people/wjoojoo/sounds/197751/ |
| `199282` | `199282__qubodup__big-metal-chain.flac` | qubodup | CC0 1.0 | https://freesound.org/people/qubodup/sounds/199282/ |
| `221570` | `221570__alaskarobotics__ambient-spacecraft-hum.wav` | AlaskaRobotics | CC0 1.0 | https://freesound.org/people/AlaskaRobotics/sounds/221570/ |
| `234782` | `234782__wubitog__steamhiss.wav` | wubitog | CC0 1.0 | https://freesound.org/people/wubitog/sounds/234782/ |
| `244926` | `244926__hnhnh__fire-whoosh.wav` | hnhnh | CC0 1.0 | https://freesound.org/people/hnhnh/sounds/244926/ |
| `260555` | `260555__lookimadeathing__basic-fire-whoosh-2.flac` | LookIMadeAThing | CC0 1.0 | https://freesound.org/people/LookIMadeAThing/sounds/260555/ |
| `321889` | `321889__duasun__hammer-and-anvil.wav` | Duasun | CC0 1.0 | https://freesound.org/people/Duasun/sounds/321889/ |
| `351312` | `351312__petebuchwald__sledgehammer-hitting-spike.wav` | petebuchwald | CC0 1.0 | https://freesound.org/people/petebuchwald/sounds/351312/ |
| `376534` | `376534__keirofinch__strong-wind-recorded-with-soundfield-microphone-manchester-2.wav` | keirofinch | CC0 1.0 | https://freesound.org/people/keirofinch/sounds/376534/ |
| `383342` | `383342__deleted_user_7146007__big-thunder-boom-2-sound-effect-free-high-quality-sound-fx.wav` | deleted_user_7146007 | CC0 1.0 | https://freesound.org/people/deleted_user_7146007/sounds/383342/ |
| `386245` | `386245__ldezem__pneumatic-chisel-hammer-atlas-copco-rrc-22f-start-1-short.wav` | ldezem | CC0 1.0 | https://freesound.org/people/ldezem/sounds/386245/ |
| `396240` | `396240__weaveofkev__welding_electric-sparks.wav` | weaveofkev | CC0 1.0 | https://freesound.org/people/weaveofkev/sounds/396240/ |
| `398077` | `398077__sukritsen__steam.wav` | SukritSen | CC0 1.0 | https://freesound.org/people/SukritSen/sounds/398077/ |
| `398274` | `398274__flashtrauma__electricity.wav` | FlashTrauma | CC0 1.0 | https://freesound.org/people/FlashTrauma/sounds/398274/ |
| `451708` | `451708__kyles__school-bus-truck-int-back-door-open-close-metal-creak-groan2.flac` | kyles | CC0 1.0 | https://freesound.org/people/kyles/sounds/451708/ |
| `453445` | `453445__kyles__hum-electric-transformer-in-large-room2.flac` | kyles | CC0 1.0 | https://freesound.org/people/kyles/sounds/453445/ |
| `463766` | `463766__hz37__up-swish-x2-hza-07-03-2019.wav` | hz37 | CC0 1.0 | https://freesound.org/people/hz37/sounds/463766/ |
| `496839` | `496839__anderlk__earthquake.wav` | anderlk | CC0 1.0 | https://freesound.org/people/anderlk/sounds/496839/ |
| `509114` | `509114__wlabarron__door-sliding-along-a-metal-track.wav` | wlabarron | CC0 1.0 | https://freesound.org/people/wlabarron/sounds/509114/ |
| `542561` | `542561__matthewholdensound__owi_crystal-class-ping.wav` | matthewHoldenSound | CC0 1.0 | https://freesound.org/people/matthewHoldenSound/sounds/542561/ |
| `547301` | `547301__department64__metalgong-15.wav` | Department64 | CC0 1.0 | https://freesound.org/people/Department64/sounds/547301/ |
| `557323` | `557323__maxlacaria__wheelchair-hydraulic-1.wav` | maxlacaria | CC0 1.0 | https://freesound.org/people/maxlacaria/sounds/557323/ |
| `567249` | `567249__iwanplays__bricksstonesrocksgravel-falling.wav` | iwanPlays | CC0 1.0 | https://freesound.org/people/iwanPlays/sounds/567249/ |
| `567250` | `567250__iwanplays__dropping-rocks.wav` | iwanPlays | CC0 1.0 | https://freesound.org/people/iwanPlays/sounds/567250/ |
| `567251` | `567251__iwanplays__stones-falling.wav` | iwanPlays | CC0 1.0 | https://freesound.org/people/iwanPlays/sounds/567251/ |
| `625740` | `625740__nox_sound__foley_natural_ice_breaking_sequence_stereo.wav` | Nox_Sound | CC0 1.0 | https://freesound.org/people/Nox_Sound/sounds/625740/ |
| `637381` | `637381__kyles__construction-backho-dump-chunks-of-pavement-debris-into-truck-thuds1.flac` | kyles | CC0 1.0 | https://freesound.org/people/kyles/sounds/637381/ |
| `643843` | `643843__ulyssesatsea__metlimpt_sai-weapon-foley_scrape-glass-bowl-long.wav` | UlyssesAtSea | CC0 1.0 | https://freesound.org/people/UlyssesAtSea/sounds/643843/ |
| `668997` | `668997__vestibule-door__crackling-ice-squeaky-designed-glacier-atmos.wav` | vestibule-door | CC0 1.0 | https://freesound.org/people/vestibule-door/sounds/668997/ |
| `697758` | `697758__sounddesignforyou__metlimpt_metal-resonant-scrape-impact_sdfy_metal-resonant.wav` | SoundDesignForYou | CC0 1.0 | https://freesound.org/people/SoundDesignForYou/sounds/697758/ |
| `706979` | `706979__jesterwhoo__hitting-a-brick-with-a-sledgehammer-owi.wav` | JesterWhoo | CC0 1.0 | https://freesound.org/people/JesterWhoo/sounds/706979/ |
| `710561` | `710561__pwigger0029__661147__felixblume__volcano-mount-yasur-tanna-island-short.wav` | pwigger0029 | CC0 1.0 | https://freesound.org/people/pwigger0029/sounds/710561/ |
| `710871` | `710871__napierfreesound__metal-gate-latch-02.wav` | NapierFreesound | CC0 1.0 | https://freesound.org/people/NapierFreesound/sounds/710871/ |
| `721813` | `721813__chungus43a__bpsn-electrical-hum-2.wav` | chungus43A | CC0 1.0 | https://freesound.org/people/chungus43A/sounds/721813/ |
| `735401` | `735401__vrymaa__ice-fracture-roots-or-growing-plants.wav` | Vrymaa | CC0 1.0 | https://freesound.org/people/Vrymaa/sounds/735401/ |
| `740268` | `740268__fossarts__switch-on-power-surge-outlet-1.wav` | FOSSarts | CC0 1.0 | https://freesound.org/people/FOSSarts/sounds/740268/ |
| `772279` | `772279__newlocknew__muscchim_atonal-crystal-chime-texture-1_em.wav` | newlocknew | CC0 1.0 | https://freesound.org/people/newlocknew/sounds/772279/ |
| `784156` | `784156__loganzsound__metal-plate-hit-5.wav` | loganzsound | CC0 1.0 | https://freesound.org/people/loganzsound/sounds/784156/ |
| `804823` | `804823__filmsounduser__gun-reload.wav` | Filmsounduser | CC0 1.0 | https://freesound.org/people/Filmsounduser/sounds/804823/ |
| `812751` | `812751__audiopapkin__sound-design-elements-impact-sfx-ps-085.wav` | AudioPapkin | CC0 1.0 | https://freesound.org/people/AudioPapkin/sounds/812751/ |
| `812753` | `812753__audiopapkin__sound-design-elements-impact-sfx-ps-087.wav` | AudioPapkin | CC0 1.0 | https://freesound.org/people/AudioPapkin/sounds/812753/ |
| `813056` | `813056__audiopapkin__big-robot-footstep.wav` | AudioPapkin | CC0 1.0 | https://freesound.org/people/AudioPapkin/sounds/813056/ |
| `827432` | `827432__jerryberumen__destrcrsh_-sledgehammer-hitting-drywall-stonewall-variation-construction-debris-hard-continous_gabr_fc.wav` | jerry.berumen | CC0 1.0 | https://freesound.org/people/jerry.berumen/sounds/827432/ |
| `827565` | `827565__audiopapkin__sound-design-elements-impact-sfx-ps-106.wav` | AudioPapkin | CC0 1.0 | https://freesound.org/people/AudioPapkin/sounds/827565/ |
| `840628` | `840628__loganzsound__closeup-thunder-strike-01.wav` | loganzsound | CC0 1.0 | https://freesound.org/people/loganzsound/sounds/840628/ |
| `853575` | `853575__bassimat__low-frequency-drone-deep-sub-bass-rumble-slowly-shifting-metallic-resonance.wav` | bassimat | CC0 1.0 | https://freesound.org/people/bassimat/sounds/853575/ |
| `867030` | `867030__raphavpires__large-cannon-fire.wav` | raphavpires | CC0 1.0 | https://freesound.org/people/raphavpires/sounds/867030/ |
| `871766` | `871766__harrisonlace__elecarc_sparking-electricity-bed.wav` | harrisonlace | CC0 1.0 | https://freesound.org/people/harrisonlace/sounds/871766/ |
| `877976` | `877976__qvantor__swish-swipe-short.wav` | Qvantor | CC0 1.0 | https://freesound.org/people/Qvantor/sounds/877976/ |
| `878048` | `878048__ayadrevis__long-metal-creaking.flac` | AyaDrevis | CC0 1.0 | https://freesound.org/people/AyaDrevis/sounds/878048/ |
| `879260` | `879260__qvantor__distant-boom.wav` | Qvantor | CC0 1.0 | https://freesound.org/people/Qvantor/sounds/879260/ |
| `879267` | `879267__qvantor__metal-impact.wav` | Qvantor | CC0 1.0 | https://freesound.org/people/Qvantor/sounds/879267/ |
| `879281` | `879281__qvantor__sub-drop.wav` | Qvantor | CC0 1.0 | https://freesound.org/people/Qvantor/sounds/879281/ |
| `879283` | `879283__qvantor__distant-explosion.wav` | Qvantor | CC0 1.0 | https://freesound.org/people/Qvantor/sounds/879283/ |
| `881259` | `881259__qvantor__plasma-cannon-blast.wav` | Qvantor | CC0 1.0 | https://freesound.org/people/Qvantor/sounds/881259/ |
| `883870` | `883870__qvantor__generator-running-loop.wav` | Qvantor | CC0 1.0 | https://freesound.org/people/Qvantor/sounds/883870/ |
| `886836` | `886836__qvantor__huge-power-down.wav` | Qvantor | CC0 1.0 | https://freesound.org/people/Qvantor/sounds/886836/ |

## Kenney CC0 1.0 素材
- **Kenney Impact Sounds** (`impactMetal_heavy_002.ogg`, `impactPlate_heavy_001.ogg`) — 作者：Kenney，授權：CC0 1.0，來源：https://kenney.nl/assets/impact-sounds

---

# 星窯 WORLDKILN — 重工業艙壁 UI／星圖音效包授權與製作清單（CREDITS）

本目錄 `sfx/` 內全部 **36 個音效檔**（12 組 × 3 版，44.1 kHz 立體聲 OGG Vorbis `-q 4`，總計 **~369 KB**）專為星窯石墨灰艙壁介面、手機武器轉輪（`82-touch.js`）與星圖操作打造，100% 採用 **CC0 1.0** 真實機械開關、棘輪、氣壓滑門、聲納與金屬共鳴錄音製作，無復古塑膠電子味。

- **統一授權**：[Creative Commons Zero 1.0 Universal (CC0 1.0)](https://creativecommons.org/publicdomain/zero/1.0/)
- **原始素材庫**：`worldkiln-sfx-raw`
- **品管標準**：44.1 kHz / Stereo / OGG Vorbis、全數 True Peak `≤ -1.6 dBTP`、零開頭空白、短音採有效 RMS 校準（`ui_hover` 與 `ui_wheel` 特別留足餘裕不刺耳）。

---

## 成品與 CC0 1.0 素材對應表（12 組 × 3 版）

| 音效名稱 | 長度 | 用途描述 | 使用 CC0 1.0 素材（作者與網址） |
|---|---:|---|---|
| `ui_click` / `_2` / `_3` | 0.18 s | 重型機械按鍵點按 | `Power Strip Rocker Switch` (lihachoff: `879759`) · `Mechanical switch (latch) 02` (xkeril: `815493`) · `Switch-090` (Moulaythami: `842480`) |
| `ui_confirm` / `_2` / `_3` | 0.35 s | 二段裝甲開關＋清脆確認金屬鳴 | `Power Strip Rocker Switch` (`879759`) · `switch on power surge outlet 1` (FOSSarts: `740268`) · `Metal Plate Hit 5` (loganzsound: `784156`) · `OWI_Crystal class ping` (matthewHoldenSound: `542561`) |
| `ui_cancel` / `_2` / `_3` | 0.28 s | 沉實機械釋放／返回鍵 | `Lamp Foot Switch` (shaunhillyard: `830498`) · `Mechanical switch (latch) 02` (`815493`) · `Pneumatic chisel hammer` (ldezem: `386245`) |
| `ui_wheel` / `_2` / `_3` | 0.12 s | **手機武器轉輪棘輪格感** | `Bicycle - rear hub ratchet clicking` (jodybruchon: `459463`) · `Switch-090` (`842480`) |
| `ui_panel_open` / `_2` / `_3` | 0.48 s | 裝甲艙壁選單氣壓滑開 | `Mechanical switch (latch) 02` (`815493`) · `Sci Fi Door Hydrolic Swish` (michael_grinnell: `512479`) · `Door sliding along a metal track` (wlabarron: `509114`) · `steamhiss.wav` (wubitog: `234782`) |
| `ui_panel_close` / `_2` / `_3` | 0.42 s | 裝甲艙壁選單磁吸閉鎖 | `Sci Fi Door Hydrolic Swish` (`512479`) · `sliding metal door` (kyles: `451223`) · `Metal Plate Hit 5` (`784156`) · `switch on power surge outlet 1` (`740268`) |
| `ui_map_scan` / `_2` / `_3` | 1.10 s | 軌道星圖主動聲納掃描 | `Active Sonar Chirp` (Qvantor: `883528`) · `Sonar Ping` (SamsterBirdies: `539957`) · `ambient spacecraft hum` (AlaskaRobotics: `221570`) |
| `ui_map_select` / `_2` / `_3` | 0.32 s | 星系目標鎖定回音 | `Switch-090` (`842480`) · `Sonar Ping` (`539957`) · `OWI_Crystal class ping` (`542561`) |
| `ui_feat` / `_2` / `_3` | 1.60 s | 成就解鎖（厚重金屬鐘鳴＋結晶泛音） | `Metal Plate Hit 5` (`784156`) · `Hit metal pan cover bell vibration deep` (Torror: `264851`) · `OWI_Crystal class ping` (`542561`) · `Sub Drop` (Qvantor: `879281`) |
| `ui_hover` / `_2` / `_3` | 0.09 s | 精細微動指針輕觸 | `Bicycle - rear hub ratchet clicking` (`459463`) · Kenney `Interface Sounds` (`tick_001/002/004`, https://kenney.nl/assets/interface-sounds) |
| `ui_error` / `_2` / `_3` | 0.38 s | 重工業阻斷／不可執行雙低鳴 | `EMD locomotive startup buzzer` (chungus43A: `783836`) · `Lamp Foot Switch` (`830498`) |
| `ui_toggle` / `_2` / `_3` | 0.22 s | 座艙斷路器開關切換 | `switch on power surge outlet 1` (`740268`) · `Power Strip Rocker Switch` (`879759`) |

> Freesound 完整網址格式皆為 `https://freesound.org/people/<作者>/sounds/<ID>/`，亦可於 `worldkiln-sfx-raw/RAW_CATALOG.md` 查閱每筆獨立授權連結。

---

# 擴充音效（旗艦進場、護盾展開）

授權同為 CC0 1.0。

| 音效名稱 | 長度 | 用途 | 使用素材（作者與 ID） |
|---|---:|---|---|
| `fleet_warp` / `_2` / `_3` | 2.80 s | 聯邦艦隊依序躍遷進場＋旗艦號角 | `Plasma Cannon Blast` (Qvantor: `881259`) · `Impact SFX PS 087/085/106` (AudioPapkin: `812753`, `812751`, `827565`) · `Sub Drop` (Qvantor: `879281`) · `Foghorn_GoldenGateBridge` (exuberate: `140898`) |
| `shield_deploy` / `_2` / `_3` | 1.50 s | 廣域行星／軌道護盾展開 | `Sai Scrape Glass Bowl` 升頻 (UlyssesAtSea: `643843`) · `IMPACT_GLASS_PANE_HIT` (samueljustice00: `155619`) · `OWI_Crystal class ping` (`542561`) · `Generator Running Loop` (Qvantor: `883870`) |

---

# 金屬材質與機甲鐵拳（2026-12-26，16 顆）

全部以 CC0 1.0 的錄音混成。數字是 Freesound 編號，網址為 `https://freesound.org/s/編號/`；Kenney 指 [Impact Sounds](https://kenney.nl/assets/impact-sounds)。通用金屬聲的第一版收進來時去掉了 `_1`，和其他輪播音的命名一致。

| 音效名稱 | 用途 | 使用素材 |
|---|---|---|
| `fist_grab` | 手指扣上機身 | qvantor 879267、audiopapkin 813053、loganzsound 784156、napierfreesound 710871、xkeril 815493、lunardrive 48980、wasabiwielder 323373；Kenney impactPlate_heavy_001 |
| `fist_squeeze` | 捏扁裝甲 | ayadrevis 878048、kyles 451708 與 453306、andriejus 866648、nox_sound 625740、vrymaa 735401、duasun 321889、loganzsound 784156 |
| `fist_crush` | 撕裂塌陷、碎片落下 | sounddesignforyou 697758、kyles 453306 與 637381、jerryberumen 827432、petebuchwald 351312、danlucaz 517747、audiopapkin 812753、morganpurkis 371041、qubodup 199282；Kenney impactPlate_light_002、impactMetal_light_003、impactTin_medium_001 |
| `fist_charge` | 蓄力，2 秒循環 | andriejus 866648、kkenny101 861613、craigsmith 675726、kyles 453445、7h3_lark 268577、bassimat 853575 |
| `fist_hit` | 重拳打中裝甲 | petebuchwald 351312、qvantor 879267、lunardrive 48980、audiopapkin 813054 與 812753、kyles 451708、oscaraudiogeek 342888；Kenney impactMetal_heavy_002、impactPlate_heavy_002 |
| `fist_blowout` | 從另一側噴開 | xkeril 815493、loganzsound 840628、morganpurkis 371041、qvantor 881259 與 879281 與 881270、sounddesignforyou 697758、lunardrive 48980、audiopapkin 812753 與 827565、qubodup 199282、kyles 637381；Kenney impactPlate_heavy_001 |
| `fist_tear` | 從旗艦扯下外殼 | kyles 451223 與 453306、shelbyshark 501172、ayadrevis 878048、vrymaa 735401、nox_sound 625740、loganzsound 784156、sounddesignforyou 697758、duasun 321889、qubodup 199282 |
| `metal_hit_light` | 薄鋼板受擊 | loganzsound 784156、bendrain 487834；Kenney impactPlate_light_000、impactTin_medium_000 |
| `metal_hit_light_2` | 薄鋼板受擊 | duasun 321889；Kenney impactMetal_light_002、impactTin_medium_001、impactPlate_light_003 |
| `metal_hit_light_3` | 薄鋼板受擊 | bendrain 487839、wasabiwielder 323373；Kenney impactPlate_medium_003、impactMetal_light_004 |
| `metal_hit_heavy` | 厚裝甲受擊 | qvantor 879267、petebuchwald 351312、audiopapkin 813053；Kenney impactMetal_heavy_000 |
| `metal_hit_heavy_2` | 厚裝甲受擊 | petebuchwald 351312、oscaraudiogeek 342888、department64 547301、audiopapkin 812753；Kenney impactPlate_heavy_004 |
| `metal_hit_heavy_3` | 厚裝甲受擊 | duasun 321889、lunardrive 48980、torror 264851、audiopapkin 813054；Kenney impactMetal_heavy_003 |
| `metal_groan` | 大型船體受力低吟 | ayadrevis 878048、bassimat 853575、kyles 451708 |
| `metal_groan_2` | 大型船體受力低吟 | kyles 451708、ayadrevis 878048、bassimat 853575、vrymaa 735401 |
| `metal_groan_3` | 大型船體受力低吟 | kyles 451223、ayadrevis 878048、sounddesignforyou 697758、bassimat 853575 |
