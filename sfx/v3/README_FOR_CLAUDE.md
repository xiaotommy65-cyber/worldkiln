# WORLDKILN SFX v3 全套整合包（給小克 / Claude 交接用）

這包是 **DSP v3 純淨母帶版** 全 55 顆音效（100% CC0 1.0 授權實錄素材，皆含 `ogg` + iOS `m4a`、`CREDITS.md`、`SPECS.json`、`SPECS.md`）。

## 壓縮包內容

1. **`01_core_28/`（核心 28 顆 — 直接覆蓋現有 `sfx/`）**
   - 全部 28 顆已由 DSP v2 升級至 **v3 純淨母帶**（移除舊版前級過推失真與 4-tap 梳狀假反射、高頻打開至 15.5 kHz、低頻保留厚重透明動態）。
   - 壓縮規格：Vorbis `-q 4` + iOS AAC `128k`（OGG 約 1,049 KB / M4A 約 1,077 KB）。
   - 5 顆循環音皆精準為 `88,200` 取樣（2.0000 秒，無縫循環；m4a `elst` priming `1,024`）。
   - 峰值上限 ≤ `0.889`（無破音）。

2. **`02_special_15/`（你點名的 13 類專屬音效，共 15 顆）**
   - `lance_charge`（2.0000 秒 / `88,200` 取樣無縫循環，升調至 1.8× 仍滑順）
   - `lance_lock_1`、`lance_lock_2`、`lance_lock_3`（三段逐段加重）
   - `lance_throw`、`lance_blast`
   - `flag_cannon`、`flag_sink`
   - `moon_break`、`moon_impact`
   - `storm_thunder`、`ice_crack`、`tidal_wave`、`crystal_chime`、`city_blackout`
   - 壓縮規格：OGG 約 580 KB / M4A 約 607 KB，峰值上限 ≤ `0.889`。

3. **`03_ui_12/`（UI 艙壁機械操作音效，共 12 顆）**
   - 壓縮規格：OGG 約 113 KB / M4A 約 91 KB，峰值上限 ≤ `0.852`。

---

## 建議同步調整 `src/js/60-sound.ts`（解決混響糊音 & 連射破音斷續）

實測線上版後，發現聲音糊與連射破音/吃音主要來自 `60-sound.ts` 的混音鏈，建議一併優化：

1. **實錄音效（`'file'`）繞過 2.4 秒白噪音假混響**
   - 目前 `60-sound.ts` 把所有實錄音效都送進 2.4 秒未濾波白噪音 `ConvolverNode`（`wet = 0.22`），會把剛修乾淨的瞬態糊成浴室嘶嘶聲。建議只留給 `'synth'` 備援使用，`'file'` 直接乾聲進母線。
2. **放鬆母線壓縮器 + 加 0ms 軟削波保護 + 調降 `BALANCE`**
   - 目前 `BALANCE`（最高 `1.65×`）乘上呼叫端 `gain`（`1.1–1.3`）直接硬撞 `DynamicsCompressor(threshold: -14, ratio: 5)`。
   - 建議改為：`DynamicsCompressor(threshold: -6, ratio: 2.5, release: 0.12)`，並在末端串一顆 0ms 延遲的 `WaveShaperNode` 軟削波（`|x| <= 0.85` 線性、以上用 `tanh` 柔順壓在 `0.96` 內）；`BALANCE` 改為小/中型武裝 `0.55–0.85`、大型爆炸 `1.0`。
3. **連射防破音與防吃音（冷卻 + 同音上限 + 柔順搶軌）**
   - 非循環音加上「同 cue 重觸發冷卻 `40–55 ms`」，避免連點或齊射同幀疊爆。
   - 同一個 cue 最多同時 `3` 軌，超過時對最舊那軌做 `25 ms` 淡出搶軌（voice stealing）。
   - 總同時發聲上限建議 `14–16` 軌，超過時搶掉最舊的非 `prio` / 非 `loop` 軌（不要直接靜音丟棄玩家剛開火的新聲音）。
4. **選配**：在真人配樂上線前，可先將 `61-music.ts` 預設音量微調至約 `0.45`（或搭配 `sfx.duck()`），讓新音效更有空間感。
