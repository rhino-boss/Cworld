# Pikachu GBA 冒險錶面 v6

專案位置：`Workspace\Garmin\Face It\PikachuGBA_FR970\`（Garmin Connect IQ watch face，目標機型 Forerunner 970 / 965，圓形 454×454 AMOLED）

是原本 `PikachuGBA_FR970_v5` 的分支版本：功能、數值、美術規格全部沿用 v5 的設計說明，目前美術檔也先原樣複製過來，
所以這個資料夾現在就能直接編譯安裝、正常運作，不必等新圖才能測試。

## 這版（v6）在程式上新增的東西

v5 原本戰鬥中只有一句固定訊息（出現 → 戰敗），這版把它改成會隨著走路步數
一拍一拍推進的 GBA 式戰鬥對話：

- 每次步數在戰鬥中造成傷害，就跳一句新的攻擊訊息「PIKACHU used THUNDERBOLT!」，
  顯示約 1.25 秒後，沒有新攻擊就會淡回「WILD ○○ APPEARED!」。
- 1/8 機率觸發「CRITICAL HIT!」：對話框文字變成 CRITICAL HIT、敵方會閃電＋震動，
  畫面還會有兩次白色閃光（仿 GBA 的受擊閃爍）。
- 其餘狀態機（遭遇／逼近／戰鬥／擊倒下沉／結算／升級）與數值公式（Gen1 成長曲線、
  種族值換算 HP／經驗值）完全沿用 v5，沒有改動。

程式改動只在 `source/PikachuGBAView.mc`，新增的部分都集中在：
`triggerAttackTick()`、`onTimerTick()` 裡的計時器遞減、以及 `onUpdate()` 裡的
白色閃光疊加。

## 美術資源怎麼放

Gemini 畫好新圖後，直接覆蓋寫入 `resources/drawables/` 底下對應檔名即可
（檔名、尺寸、格式都要跟現有檔案一致），完整清單、每張圖的用途與尺寸見同資料夾的
[`ASSET_SPEC.md`](ASSET_SPEC.md)。原始生成圖（去背前）留底放 `art_source/`。

## 安裝 / 編譯

跟 v5 一樣，用 Connect IQ SDK 的 `monkeyc` 搭配上層 `developer_key` 簽名，
或直接在 VS Code 的 Connect IQ 擴充套件裡把這個資料夾打開、Build & Run 到
模擬器或實機。沒有新增任何 permission 或 product target。
