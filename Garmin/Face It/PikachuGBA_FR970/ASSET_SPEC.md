# v6 美術資源規格 — 給 Gemini 的交付清單

程式（Monkey C / Connect IQ）已經完成，目前 v6 專案裡暫時沿用 v5 的全部美術檔，
所以即使還沒有新圖，`PikachuGBA_FR970` 這個專案現在就能直接編譯、安裝、執行。

**Gemini 生成新圖後，直接覆蓋寫入下面列出的路徑即可（檔名、尺寸、格式都要完全一致），
不用動到任何程式碼。**

放置位置（兩個資料夾）：

- 原始／未去背的生成圖放這裡做留底：
  `C:\Users\User\Rhin\TypeC\Workspace\Garmin\Face It\PikachuGBA_FR970\art_source\`
- 去背、裁切、校色完成後，實際會被手錶讀取的最終圖放這裡（檔名需完全一致）：
  `C:\Users\User\Rhin\TypeC\Workspace\Garmin\Face It\PikachuGBA_FR970\resources\drawables\`

錶款目標是 Forerunner 970 / 965，圓形 **454×454** AMOLED。

## 1. 背景（全螢幕，454×454，PNG，不透明）

| 檔名 | 用途 |
|---|---|
| `bg_day.png` | 待機／走路畫面－白天 |
| `bg_dusk.png` | 待機／走路畫面－黃昏 |
| `bg_night.png` | 待機／走路畫面－夜晚 |
| `bg_battle_day.png` | 戰鬥／結算畫面－白天 |
| `bg_battle_dusk.png` | 戰鬥／結算畫面－黃昏 |
| `bg_battle_night.png` | 戰鬥／結算畫面－夜晚 |

下雨時是在這些背景上方疊加程式畫的雨滴線條，不需要另外畫一張雨天背景。

## 2. 皮卡丘精靈圖（去背透明 PNG）

| 檔名 | 用途 | 現有尺寸（約） |
|---|---|---|
| `pika_walk_r1.png` ~ `pika_walk_r4.png` | 走路循環 4 幀（背面視角，面向右／前進方向） | 約 103×110（r4 目前只有 48×30，建議補成跟其他幀同尺寸比較好對齊） |
| `pika_back.png` | 戰鬥畫面用的背面立繪（走進戰鬥舞台＋待機） | 約 112×111 |

四幀走路圖的「地面基準線（腳底）」要對齊一致，程式是用圖片高度回推貼齊地面的，
尺寸差太多會有上下跳動感。

## 3. 野生寶可夢精靈圖（去背透明 PNG，約 100×100 上下）

| 檔名 | 對應寶可夢 |
|---|---|
| `enemy_bulbasaur.png` | 妙蛙種子 |
| `enemy_charmander.png` | 小火龍 |
| `enemy_squirtle.png` | 傑尼龜 |
| `enemy_gastly.png` | 鬼斯 |
| `enemy_snorlax.png` | 卡比獸 |

## 4. 像素字型（每個字一張去背透明 PNG，兩套配色）

程式用這些小圖拼字，取代系統字型。**只支援英文大寫 A–Z、數字 0–9、冒號、
驚嘆號、加號、百分比、斜線**；小寫會自動當成對應大寫畫出來，其他符號目前不支援
（戰鬥對話框文字也只能用這個字集，例如 "CRITICAL HIT!" 這種全大寫英文）。

兩套配色，白字版用在深色背景（走路場景、戰鬥對話框），深字版用在米白色狀態框：

- 一般大小字母：`letter_a.png` ~ `letter_z.png`（白字版）／`letter_a_dark.png` ~ `letter_z_dark.png`（深字版），約 17×18
- 一般大小數字＋冒號：`small_0.png` ~ `small_9.png`、`small_colon.png`（白字版）／對應 `_dark` 版，約 11×18
- 符號：`excl.png` / `plus.png` / `pct.png` / `slash.png`（白字版）／對應 `_dark` 版
- 時鐘專用大數字：`digit_0.png` ~ `digit_9.png`、`digit_colon.png`（約 38×64，一般時鐘）／`digit_big_0.png` ~ `digit_big_9.png`、`digit_big_colon.png`（約 54×92，走路畫面大時鐘）

如果要重新設計字體風格，上面每一個檔名都要重新出一張，數量多但每張都很小。

## 5. 圖示

| 檔名 | 用途 | 尺寸 |
|---|---|---|
| `launcher_icon.png` | 手錶錶面清單裡顯示的小圖示 | 48×48 |

心跳、腳步、電量圖示目前是程式直接畫像素色塊（沒有用圖檔），風格已經跟整體一致，
這次不需要額外出圖，除非你們想换成手繪圖示再告訴我，我再接上。

## 6. 這版不需要的新圖

對話框／訊息框（遭遇、攻擊、CRITICAL HIT、戰敗）目前都是程式畫的像素風格外框
＋上面第 4 項的像素字型拼字，**不需要額外的對話框圖片素材**。如果你們想要改成
有紋理的真實 GBA 對話框底圖（而不是純色圓角框），可以之後再出一張
`dialog_box.png`，我再接上去。
