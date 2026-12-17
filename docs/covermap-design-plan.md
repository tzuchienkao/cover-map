# CoverMap 保障圖鑑 — Design System 與網頁畫面設計工作規劃

> 依據：`mapfolio-system-logo.jpeg`、`docs/mapfolio-vision.md` §3 視覺識別規範、`README.md` MVP 範圍，以及 `frontend/` 現有原型（`App.vue`、`PyramidView.vue`、`EditBlockModal.vue`）。
> 狀態：**Hi-fi 設計稿定案（2026-12-10）** — P-1～P-6 精稿完成，下一步是 C 系列元件與 D-5 原型重構（見 §5 Step 2）。

---

## 0. 現況盤點與主要落差

| # | 觀察 | 影響 |
| :-- | :-- | :-- |
| G1 | 原型全面使用 Tailwind `emerald`（綠色）當主色，但 CoverMap 代表色是 **探索藍 `#477CF5`**；綠色在 VIS 中屬於 02 FlowMap。 | 品牌錯置，需整批換色。 |
| G2 | 語意燈號（綠／黃／紅）與系列模組色撞色：流動綠 `#369B76` ≈ 充足綠、收藏黃 `#C58B24` ≈ 警示黃。 | 在 My Financial Map 合流頁面會混淆「這是 FlowMap」還是「這是充足」。 |
| G3 | 品牌色對白底對比度不足以當內文字色：`#477CF5` 3.84:1、`#749BF7` 2.70:1（WCAG AA 內文需 4.5:1）。 | 需衍生 600／700 深階作為文字與連結色。 |
| G4 | `low` 與 `uncertain` 共用同一個 amber 樣式，使用者無法分辨「偏低」與「AI 不確定」。 | 狀態系統需拆成「達標程度」與「資料可信度」兩個維度。 |
| G5 | 卡片樣式在 `PyramidView.vue` 中重複 4 次（頂／中／底／側），無共用元件。 | 先抽元件，後續換 Token 才不會漏改。 |
| G6 | `mapfolio-vision.md` §3.4 TODO：Bento 網格、基準色票、字體、RWD 斷點尚未定義。 | 本規劃 Phase 1 直接補齊，並回寫至系列文件。 |
| G7 | ~~沒有 Logo 向量檔~~ → 已提供於 `frontend/public/brand/`，標準字也已補齊（見 §4）。 | 已解決。 |

---

## 1. 分層原則：系列共用 vs. CoverMap 專屬

Design System 分兩層，避免 02～04 模組重做：

```text
Mapfolio Foundation（系列共用，回寫 mapfolio-vision.md）
├── 基準色票：中性灰階、品牌海軍藍、星芒暖橘、4 個模組色階
├── 語意色：達標狀態、資料可信度、系統回饋（成功/錯誤/資訊）
├── 字體、字級、間距、圓角、陰影、Bento 網格、RWD 斷點
└── 共用元件：Pill Badge、Button、Card、Modal、Toast、Input、Header 殼層

CoverMap Module Layer（01 專屬）
├── module accent = 探索藍色階（以 CSS 變數 --mf-module-* 注入）
├── 保障金字塔版型（三層 + 責任支柱）
└── 專屬元件：CoverBlockCard、PolicyItemRow、TargetGauge、SourceTag
```

實作方式：Tailwind v4 `@theme` 定義 Token → CSS 變數；模組色透過 `[data-module="cover"]` 切換，未來 FlowMap 只需換一組變數。

### 1.1 品牌架構：產品為主角，拾財探集為背書與故事（2026-12-10 確認）

四個產品各自是**獨立的小工具**，按自己的節奏開發、單獨上線、單獨使用；「拾財探集」不是使用者必須先進入的平台，而是**等四個都完成後，串起它們的故事**。

| 層面 | 規範 |
| :-- | :-- |
| 品牌主從 | 背書品牌（endorsed brand）：**CoverMap 保障圖鑑**是主角；「拾財探集 Mapfolio · 01」只以小字背書（Pill Badge＋系列名）出現。 |
| Header | 左側用 CoverMap 書本徽章＋產品名作為主識別；系列 Logo 不放在主位。 |
| Landing（P-1） | 只講 CoverMap 的價值，不推銷系列；頁尾一行「拾財探集系列 01」即可。 |
| 系列導覽（P-7） | 降為低調入口（頁尾或選單內），未完成的模組顯示「規劃中」；不做通知訂閱。 |
| 視覺一致性 | 共用 Foundation Token、元件語彙、Pill Badge 與書本徽章造型，讓工具「放在一起時看得出是一家人」，但各自獨立時也完整。 |
| 技術獨立 | 每個工具可單獨部署；共用的只有 Token／元件（未來可抽成共用套件或複製一份），以及 `mapfolio:<module>:v1` 儲存命名與匯出 JSON 的 `series` / `module` 欄位。 |
| 故事收束 | 四個工具都完成後，再做「拾財探集」品牌頁／**我的財務地圖**：讀取各工具匯出的 JSON，把四個象限拼成完整的財務樣貌，對應主 Logo 的四色書本。 |

### 1.2 品牌理念：拾財探集（2026-12-10 整理）

> **拾財探集 · Collect · Explore · Connect**
> 探索自己的財務世界，收集每一塊重要拼圖。
> 從一個小工具開始，逐步認識自己的財務樣貌。

- **拾財：拾起財務**：拾起生活中零散的財務資訊，慢慢累積。
- **探集：探索與收集**：透過不同工具探索財務面向，收集屬於自己的資訊。

**三個設計理念**

1. **生活化、親切、容易上手**：讓不熟悉理財的人也願意開始整理財務。
2. **品牌感、抽象、有記憶點**：不一定直白描述功能，中文名稱本身要有特色。
3. **可以持續擴充的數位工具家族**：每個工具獨立好用，放在一起看得出是一家人。

#### 理念如何落到設計

| 理念 | 設計原則 | 具體做法 |
| :-- | :-- | :-- |
| 生活化、親切 | **像朋友幫你整理，不像金融報表** | 口語、問句、用「你」；少用術語，必要的專有名詞（例如實支實付）附白話說明；膠囊按鈕、較大圓角、淡色底；不放英文大寫標語。 |
| 生活化、親切 | **親切但不含糊** | 數字照樣精準（等寬數字、單位清楚）；遮蔽聲明、隱私承諾維持正式原文，不口語化。 |
| 品牌感、有記憶點 | **用隱喻，不用說明書** | 產品名沿用「物件化」命名：保障**圖鑑**、收支**小帳本**、資產**收藏冊**、未來**練習簿**，都是生活裡收集、記錄用的本子。 |
| 品牌感、有記憶點 | **重複出現的品牌符號** | 書本徽章、地圖網格底、暖橘四角星芒（重點標記）、虛線探索路徑；每個工具都使用，形成記憶點。 |
| 工具家族 | **同一套流程節奏** | 每個工具都走「Collect 收集 → Explore 看見 → Connect 串起」三段，使用者學會一個就會用下一個。 |
| 工具家族 | **共用 Foundation，換模組色** | Token、元件、Pill Badge、頁尾背書一致；只換 `data-module` 的代表色與專屬版型（見 §1、§1.1）。 |

#### Collect · Explore · Connect 對應到每個工具

| | Collect 拾起 | Explore 探索 | Connect 串起 |
| :-- | :-- | :-- | :-- |
| 01 CoverMap 保障圖鑑 | 截圖或手動輸入保單 | 保障金字塔：哪裡夠了、哪裡還缺 | 匯出 JSON，未來拼進「我的財務地圖」 |
| 02 FlowMap 收支小帳本 | 記下收入與支出 | 看錢從哪裡來、往哪裡去 | 同上 |
| 03 AssetMap 資產收藏冊 | 收集各項資產 | 看資產的組成與分布 | 同上 |
| 04 RetireMap 未來練習簿 | 輸入目標與假設 | 試算不同的未來 | 同上 |

#### 語氣與用詞（CoverMap 適用，02～04 可沿用句型）

| 情境 | 偏專業（避免） | 生活化（採用） |
| :-- | :-- | :-- |
| 主標語 | 把散落各家的保單，拼成一張保障金字塔 | 保了好幾張保單，到底保到哪裡？ |
| 主按鈕 | 免登入體驗 Demo | 先看看範例 |
| 隱私 | 資料僅儲存於本機瀏覽器 | 資料只放在你自己的手機或電腦裡 |
| 燈號（已採用） | 達標／偏低／缺口／待確認 | 夠了／有點少／還缺／再確認 |
| 進度（已採用） | 7 個區塊中 5 個已有資料 | 已收集 5／8 張 |

以上用詞隨風格方向 A 採用（見 §4「風格方向」），重畫 P-2～P-4 時套用。

---

## 2. 工作項目

### Phase 1 — Foundation Tokens（系列基準，約 2–3 天）

| ID | 工作項目 | 產出 | 備註 |
| :-- | :-- | :-- | :-- |
| F-1 | **模組色階展開**：將 4 個主色各展開 50–900 共 10 階，標定「Primary=500、Secondary=400、文字用=700」 | 色票表 + `@theme` 變數 | 確保 700 階對白底 ≥ 4.5:1 |
| F-2 | **品牌中性色**：從 Logo 標準字取樣「深海軍藍」作為文字主色，定義 slate 系中性灰 9 階（背景、框線、次要文字） | 色票表 | 需從 Logo 原檔確認 HEX |
| F-3 | **品牌點綴色**：「財」字暖橘星芒色，定義用途（僅限品牌記憶點、新功能提示，不作語意色） | 使用規則 | |
| F-4 | **語意色系統（雙維度）**：①達標燈號 sufficient / low / missing；②資料可信度 ai_estimated / uncertain / user_verified / demo | 語意 Token + 對照表 | 解決 G2、G4，見決策 Q1 |
| F-5 | **字體**：中文、英數、數字（tabular-nums）字族與 fallback；字級階層 display / h1–h3 / body / caption / number-xl | Type scale 表 | 見決策 Q2 |
| F-6 | **間距與圓角**：4px 基準間距；圓角 sm 8 / md 12 / lg 16 / xl 24 / pill 9999 | Token | 延續原型 `rounded-2xl` 調性 |
| F-7 | **陰影與層級**：卡片、懸浮、Modal、Toast 4 級 elevation | Token | |
| F-8 | **Bento Map 網格**：12 欄網格、gutter、卡片尺寸規格（1×1、2×1、2×2、全寬）、背景微網格紋理 28px | 網格規範圖 | 補 vision §3.4 |
| F-9 | **RWD 斷點**：mobile < 640 / tablet 640–1023 / desktop ≥ 1024 / wide ≥ 1280；各斷點金字塔排列方式 | 斷點表 | 見決策 Q4 |
| F-10 | **動態規範**：hover、點擊、燈號變化、數字跳動的 duration / easing；`prefers-reduced-motion` 降級 | Token | |
| F-11 | **深色模式**（可選） | 暗色 Token 對照 | 見決策 Q3 |

### Phase 2 — 品牌資產（約 1–2 天，可與 Phase 1 平行）

| ID | 工作項目 | 產出 |
| :-- | :-- | :-- |
| B-1 | Mapfolio 主 Logo、CoverMap 書本徽章重繪為 SVG（彩色、單色、反白三版） | `frontend/public/brand/*.svg` |
| B-2 | 圖鑑徽章簡化版（16/32/180px 可辨識）→ favicon、apple-touch-icon | favicon 組 |
| B-3 | 系列編號膠囊 Pill Badge 元件（vision §3.3：白底、1.5px 框線、半粗體） | `<MfPillBadge module="01">` |
| B-4 | OG 分享圖（1200×630），用於作品集連結預覽 | `og-cover.png` |
| B-5 | Logo 使用規範：最小尺寸、留白、禁止事項 | guideline 章節 |

### Phase 3 — 元件庫（約 3–4 天）

**共用元件（Mapfolio 層）**

| ID | 元件 | 狀態 / 變體 |
| :-- | :-- | :-- |
| C-1 | `MfButton` | primary / secondary / ghost / danger；sm / md；loading / disabled |
| C-2 | `MfCard`（Bento 板塊） | default / interactive / accent；尺寸對應 F-8 |
| C-3 | `MfStatusPill`（燈號膠囊） | 對應 F-4 達標燈號 |
| C-4 | `MfSourceTag`（可信度標籤） | AI 推估 / 待確認 / 已核對 / 範例 |
| C-5 | `MfInput` / `MfNumberInput` / `MfFileDrop` | 含單位後綴、錯誤態、拖放上傳 |
| C-6 | `MfModal` / `MfDrawer` | 桌機 Modal、手機 Bottom Sheet |
| C-7 | `MfToast` / `MfBanner` | success / error / info，取代目前的頂部狀態列 |
| C-8 | `MfAppHeader` | 系列 Logo + 模組徽章 + Pill + 操作區 |
| C-9 | `MfEmptyState` | 插圖 + CTA |

**CoverMap 專屬元件**

| ID | 元件 | 說明 |
| :-- | :-- | :-- |
| C-10 | `CoverBlockCard` | 抽出 `PyramidView` 重複的 4 份卡片；含層級標籤、燈號、目前值／目標、缺口摘要 |
| C-11 | `TargetGauge` | 目前值 / 目標 進度條或環形，視覺化缺口比例 |
| C-12 | `PolicyItemRow` | 明細列：公司、險種、原文、金額、納入開關、來源截圖、移動分類 |
| C-13 | `CoverPyramid` 版型 | 三層金字塔 + 右側責任支柱；含 RWD 重排 |
| C-14 | `GapSummaryPanel` | 全局總覽：達標數、缺口數、待確認數、最大缺口提示 |

### Phase 4 — 網頁畫面設計（約 4–5 天）

| ID | 畫面 / 流程 | 重點 |
| :-- | :-- | :-- |
| P-1 | **首次進入（Landing / Onboarding）** | 一句話說明價值、「免登入體驗 Demo」主 CTA、隱私承諾（資料只存瀏覽器） |
| P-2 | **保障金字塔主畫面（Dashboard）** | 總覽面板 + 金字塔 + 責任支柱；Demo 模式需有明顯「範例資料」浮水印/標籤 |
| P-3 | **區塊原地編輯（Click-to-Edit）** | 明細列表、納入/排除、修正金額、調整目標、移動分類；手機用 Bottom Sheet |
| P-4 | **AI 截圖解析流程** | Passcode 驗證 → 拖放上傳 → 遮蔽個資提醒 → 逐張解析進度 → 結果差異預覽（新增了哪些項目）→ 確認寫入 |
| P-5 | **資料管理** | 匯出 / 匯入 JSON、清空確認、localStorage 狀態提示 |
| P-6 | **空狀態 / 錯誤 / 載入** | 尚無資料、解析失敗、Passcode 錯誤、離線 |
| P-7 | **系列導覽（預留）** | 01～04 模組切換入口，02～04 顯示「規劃中」 |
| P-8 | **RWD 版本** | 上述 P-2～P-4 的 mobile / tablet 版 |

### Phase 5 — 文件化與落地（約 2 天）

| ID | 工作項目 | 產出 |
| :-- | :-- | :-- |
| D-1 | 回寫 `mapfolio-vision.md` §3.4，關閉 TODO | 系列文件更新 |
| D-2 | 撰寫 `docs/covermap-design-system.md`（Token、元件、使用規範） | Guideline 文件 |
| D-3 | 線上 Style Guide 頁（`/styleguide` 路由或獨立 artifact），展示色票、字級、元件所有狀態 | 可分享的活文件 |
| D-4 | 無障礙檢查：對比度、鍵盤操作、focus ring、燈號不只靠顏色（加圖示/文字） | 檢查清單 |
| D-5 | 原型重構：以新 Token 與元件替換 `App.vue` / `PyramidView.vue` / `EditBlockModal.vue` | 程式碼 PR |

---

## 3. 建議執行順序與分工

（依 Q5「先出設計稿」調整）

```text
Step 1:  F-1~F-10 Token  ─┬─ 平行 ─ B-1~B-5 品牌 SVG
                          └─ 平行 ─ P-1~P-6 Lo-fi 線框（確認流程，不依賴色票）
Step 2:  P-1~P-8 Hi-fi 設計稿（HTML + Tailwind 可點擊稿）→ 使用者確認
Step 3:  C-1~C-14 依定稿抽元件 → D-5 重構原型
Step 4:  D-1~D-4 文件與無障礙檢查
```

可平行的獨立工作（適合派發子代理人）：
- **Agent A — Token & 色階**：F-1～F-4、F-10，含對比度驗證腳本。
- **Agent B — 品牌 SVG**：B-1～B-4。
- **Agent C — 頁面線框**：P-1～P-6 Lo-fi（不依賴最終色票）。

Token 定案前不開始 Hi-fi；設計稿定案前不開始 C 系列元件與 D-5 重構。

---

## 4. 決策紀錄

### 已確認（2026-12-10）

| # | 決策 | 對規劃的影響 |
| :-- | :-- | :-- |
| Q1 | **燈號維持綠／黃／紅** | F-4 燈號色不刻意避開模組色相，但①燈號色值不得與模組主色相同（如充足綠不可用 `#369B76`）；②一律搭配圖示＋文字（✓ / ! / ×）；③「待確認」仍拆到可信度維度（虛線框＋AI 標籤），與「偏低」黃色分開。 |
| Q3 | **MVP 僅交付淺色** | F-11 降為「Token 命名預留暗色擴充」，不設計暗色畫面。 |
| Q4 | **桌機優先** | 畫面以 ≥1280 寬設計為主稿；mobile 版保證可瀏覽與編輯（Bottom Sheet），不另做手機專屬流程。 |
| Q5 | **先出設計稿再寫碼，設計需以可實作為前提** | 執行順序調整為：Token → Hi-fi 設計稿（P 系列）確認 → 元件實作（C 系列）→ 重構（D-5）。設計稿只使用 Tailwind 可表達的間距／圓角／色階、原生 SVG 可繪製的圖形，並以 HTML + Tailwind 製作可點擊稿，確認後可直接轉 Vue 元件。 |

| Q2 | **字體：Noto Sans TC + Inter，數字開啟 `tabular-nums`** | F-5 定案：`font-family: "Inter", "Noto Sans TC", system-ui, sans-serif`（Inter 負責英數、Noto Sans TC 負責中文）；金額、目標值、表格數字一律加 `tabular-nums`。由 Google Fonts 載入，Noto Sans TC 只取 400/500/700 三個字重，控制載入量。 |
| Q6 | **向量檔已提供於 `public/brand/`** | B-1 從「重繪」改為「整合」，見下方「品牌資產現況」。 |

### 線框 Open Questions 定案（2026-12-10，依建議）

| # | 問題 | 決策 |
| :-- | :-- | :-- |
| OQ1 | 已有存檔時是否略過 Landing | 有存檔就直接進入主畫面 |
| OQ2 | Demo 模式下執行 AI 解析 | 取代範例資料 |
| OQ3 | 區塊總額可否手動覆寫 | 不可，只由明細加總；修改某筆明細金額時，該筆標為「已核對」 |
| OQ4 | 截圖縮圖是否存入 localStorage | 不存，只存檔名＋hash |
| OQ5 | 「待確認」金額是否計入總額 | 計入，但卡片以虛線框標示 |
| OQ6 | 目標門檻 | 先用固定預設值，引導式目標之後再做 |
| OQ7 | 編輯時金字塔是否即時預覽 | 即時預覽 |
| OQ8 | Passcode 記憶範圍 | 只記在目前分頁（sessionStorage） |
| OQ9 | 匯入 JSON | 先只做取代，合併之後再做 |
| OQ10 | 是否顯示達成率 % | 顯示，讓單位不同的區塊也能比較 |
| OQ11 | 02～04 是否提供「通知我」 | 不提供，維持資料只存本機的承諾 |
| OQ12 | 收哪些保險（2026-12-15） | 只收商業保險（含團保），不收車險、火險（2026-12-16 補充）；跟產險公司買的意外險、健康險照樣收。勞保由 04 RetireMap 處理，畫面上不預告 |
| OQ13 | 意外失能（2026-12-15） | 新增第 8 張卡，建議值暫定 200 萬元（通用起始值，不是精算結果） |

### 待確認提示規則（2026-12-10，採 A＋C）

目前 Worker 只在**區塊**層級回傳 `status: "uncertain"`，沒有逐筆標記，也沒有原因文字。因此 P-3 的提示不顯示任何 AI 自由生成的原因，改用以下做法：

**A. 前端規則判斷（逐筆）**：只用已有欄位（`raw_text`、`amount`、`screenshot_type`、區塊單位）比對，命中就把該筆標為「待確認」，並用固定句型說明。

| 規則 | 判斷條件 | 提示句型 |
| :-- | :-- | :-- |
| R1 金額不符 | 從 `raw_text` 解析出帶單位的數字（元／萬元），換算成區塊單位後，沒有任何一個和 `amount` 相符（容許 1% 誤差）；解析不到數字時略過此規則 | 截圖寫「{原文數字}」，但算成 {amount}，請看一下哪個才對。 |
| R2 無法判斷金額 | `amount` 為 0（還沒收集的卡片也會標「再確認」） | 看不出金額或單位，請自己填一下。 |
| R3 需依條款換算 | `raw_text` 含「單位」「元/次」「/次」，或區塊單位為元/月而原文含「年給付」「每年」 | 截圖寫的是「{關鍵字}」，要照條款換算成 {區塊單位}。 |
| R4 可能重複 | 同一區塊內，同一家公司的總覽頁（summary）與明細頁（detail）項目同時被納入；或兩筆的公司、險種、金額都相同。公司名稱不明時當成可能相同 | 總覽頁和明細頁可能算了兩次，請看看要不要拿掉一筆。 |

**C. 通用退路（區塊）**：AI 將區塊標為待確認，但沒有任何一筆命中規則時，顯示「AI 對這張卡有些地方不太確定，請打開原始截圖看一下每一筆金額。」

其他規則：
- 「我看過了，沒問題」：把該區塊所有待確認的明細與區塊可信度改為「已核對」。
- 修改某筆金額：該筆標為「已核對」，並重新跑一次規則。
- 實作影響：`PolicyItem` 需新增逐筆可信度欄位（例如 `verified: boolean`），規則結果可即時計算、不必存檔。
- B 方案（請 AI 逐筆標記並附原因）列為後續，需先用 `worker/eval` 驗證品質；若採用，顯示時須標示「AI 說明，僅供參考」。

### 風格方向（2026-12-10）

比較頁（保留作為紀錄）：`frontend/mockups/direction-explore.html`（A 圖鑑收集冊／B 拼圖金字塔／C 溫和儀表板）、`frontend/mockups/a-styles.html`（A1 手帳貼紙／A2 圖鑑卡牌／A3 探索路徑）。

**定案：A2 圖鑑卡牌 × A1 手帳點綴，卡片排成金字塔**（精稿：`frontend/mockups/p2-collection.html`）

| 項目 | 規則 |
| :-- | :-- |
| 卡片主體（A2） | 每個區塊是一張編號收集卡（No.01～08）：上方狀態色塊＋圖示、名稱、一句白話說明、金額、三點程度。 |
| 手帳點綴（A1） | 只用在固定位置：卡片頂端紙膠帶、±0.5～1° 微傾斜（滑過時擺正）、右下角印章式燈號、標題手寫感底線。不另加其他裝飾。 |
| 頁面底襯 | 主內容區用滿版白色半透明底襯（`bg-surface/50` ＋ 下緣細線），格線淡淡透出；不用暖色底頁。P-1 桌機主視覺高度＝一屏減去頁首與 7rem，讓下一區露出。  |
| 排版 | 卡片本身排成金字塔：頂 1 張／中 2 張／底 4 張，寬度比例 1：2：4；手機底層改成 2×2，頂層與中層維持 34%／68% 寬；壽險是右側責任支柱（手機改成最下方橫卡）。不畫三角形底圖。 |
| 分層名稱 | 用「什麼時候用得到」：需要人照顧時／生大病時／看病或受傷時／留給家人的。 |
| 還缺的區塊 | 斜紋底＋問號的空卡「還沒收集」，點擊看怎麼補。 |
| 再確認 | 卡片外加虛線框，色塊右上角標「再確認」（手機只顯示「?」）。 |
| 收集進度 | 標題「收集到 n / 8 張」，8 格進度條，缺的那格是虛線。 |
| 燈號用詞 | 夠了／有點少／還缺／再確認（顏色與圖示不變）。 |

- **不做下載圖片**：原本的 P-9（輸出拼圖金字塔 PNG）取消，主畫面本身已是金字塔。
- **既有精稿**：舊版 `p2-dashboard.html` 保留為資訊結構參考；P-1、P-3～P-6 已全部依此風格完成（見 §5 Step 2）。

### 機敏資料遮蔽聲明（必放文案）

> **機敏資料需由使用者自行遮蔽，本介面不提供塗抹工具，亦不承擔遮蔽責任。**

出現位置：
- **P-4 步驟②上傳區**：聲明放在拖放區上方，勾選「我已自行遮蔽機敏資料，並了解上述聲明」後才能上傳（線框已更新）。
- **P-1 Landing**：只放在頁尾（緊接「資料放哪裡？」區塊下方），不在隱私區重複一次。
- **README / 頁尾**：放上同一段文字。
- 範圍：不設計任何圖片編輯、塗抹或自動遮蔽功能；「看遮蔽範例」只是說明圖，不是工具。

### 品牌資產現況（`frontend/public/brand/`）

| 檔案 | 內容 |
| :-- | :-- |
| `logo-mapfolio-icon.svg` | Mapfolio 主圖形（僅圖形，不含「拾財探集 / Mapfolio」標準字） |
| `logo-mapfolio-wordmark.svg` | 「拾財探集 / Mapfolio」標準字（含星芒點綴與分隔線） |
| `icon-01-covermap.svg` ～ `icon-04-retiremap.svg` | 四個模組的書本圖鑑徽章（240×240） |
| `tokens.css` | 各模組 primary / secondary / deep / page-edge，以及 ink-navy `#1E293B`、accent-star `#F59E42`、divider `#C7D2FE`、surface-white |

由此帶來的調整：
- **F-1 色階**：以 `tokens.css` 為基準擴充，不另取色。`deep` 色階對白底的對比度：cover `#3B6CE0` 4.76、flow `#2B8463` 4.58、retire `#8464C4` 4.56，都可以當文字色；asset `#B37B1B` 只有 3.64，需要再加深一階才能當文字色（CoverMap MVP 不受影響）。
- **F-2 / F-3**：深海軍藍 = `--mapfolio-ink-navy`，暖橘星芒 = `--mapfolio-accent-star`，已定案。
- **B-1**：`public/brand/` 目前位於 repo 根目錄，但 Vite 只會提供 `frontend/public/` 底下的靜態檔，需要把檔案移到 `frontend/public/brand/`（或另設 `publicDir`）。資料夾目前尚未進版控。
- **B-1b（已完成）**：「拾財探集 / Mapfolio」標準字已補上 `logo-mapfolio-wordmark.svg`（780×300，含「財」字星芒與左右長春花分隔線）。依 §1.1 品牌架構，標準字只用於系列背書位置（頁尾、未來的拾財探集品牌頁），CoverMap Header 仍以產品徽章＋產品名為主。
  - 備用色已統一以 Token 為準（2026-12-10）：ink-navy `#1B2A48`→`#1E293B`、accent-star `#FB9241`→`#F59E42`、divider `#C0C5E8`→`#C7D2FE`。所有品牌 SVG 的備用色現在都和 `tokens.css` 一致，用 `<img>` 引用時顏色也正確。
  - 規則：之後新增或修改品牌 SVG，`var(--mapfolio-*, #備用色)` 的備用色必須和 Token 相同。
- **B-2**：已測試（2026-12-10）。16px 仍可辨識為「藍色書本＋白色盾牌」，淺色與深色分頁列都清楚；盾牌內的勾在 16px 會消失，可接受，暫不另做簡化版。32px 以上細節完整。apple-touch-icon（180px PNG）與 OG 圖（B-4）實作時再輸出。
- **Token 命名**：沿用既有的 `--mapfolio-*` 前綴，在 Tailwind `@theme` 中對映成 utility（例如 `bg-cover-primary`）。

---

### Worker 對齊待辦（2026-12-10 檢查 `worker/src/index.ts`）

依分工：設計這邊先調整畫面與文件；Worker 的修改列為待辦，進入實作階段時再改，改完需用 `worker/eval` 重跑驗證。

**2026-12-11 Step 3 處理狀態**：W1～W5、W7、W9、W10 已完成；W6 已改固定時間比較，嘗試次數限制於 2026-12-12 用 Worker 的 Rate Limiting Binding 完成（同一來源每 60 秒約 20 次，超過回 429 `RATE_LIMITED`。線上實測換連線就不會累計，所以再用 Durable Object `PasscodeGuard` 嚴格計算密碼錯誤：10 分鐘內錯 10 次就鎖 10 分鐘，回 429 `PASSCODE_LOCKED`；免費方案的 WAF 規則無法指定主機名稱，所以不用）；W8 前端已改用 `VITE_WORKER_URL`，Worker 可用 `ALLOWED_ORIGIN` 限定網域（未設定時為 `*`）。錯誤回應的 AI 原始輸出片段只在 `DEBUG=1` 時附上。

| # | 現況 | 與設計的關係 | 待辦 |
| :-- | :-- | :-- | :-- |
| W1 | prompt 要求 AI 回傳區塊總額 `current_value`，前端在明細沒有金額時會退回使用它 | 衝突：OQ3「總額只由明細加總」、系列文件 §2.1「AI 不計算總額」 | prompt 拿掉 `current_value`，只要求每筆 `amount`；無法判斷填 0（交給規則 R2）。前端移除退回邏輯 |
| W2 | AI 產生缺口文字 `gap_summary` | 衝突：P-3 定案缺口文字由系統產生 | prompt 拿掉 `gap_summary`，縮短回應、降低 JSON 截斷風險 |
| W3 | AI 回傳達標 `status`（sufficient／low／missing／uncertain），但 AI 不知道使用者目標 | 達標應由前端依目標計算；可信度與達標分開 | prompt 改為每區塊 `uncertain: boolean` |
| W4 | prompt 範例把兩行合成一筆（`raw_text: "974+2500元/月"`） | 會讓規則 R1 誤報「金額不符」 | prompt 要求一行保障一筆 item，`raw_text` 照抄原文（保留數字與單位），並更新範例 |
| W5 | 反灰／尚未保障項目「計為 0」，但仍可能輸出 | 原文帶數字時會誤觸規則 R2 | prompt 改為這類項目不輸出 |
| W6 | 沒有嘗試次數記錄與頻率限制；Passcode 不是固定時間比較 | P-6 無法顯示剩餘次數（線框已拿掉）；公開端點有暴力嘗試風險 | 上線前接 Cloudflare Rate Limiting 或 KV，並改用固定時間比較 |
| W7 | 錯誤只回中文訊息，沒有固定代碼；並附 AI 原始輸出片段（`rawPreview` 等） | P-6 需依錯誤類型顯示不同狀態 | 加 `code` 欄位（見下表）；原始輸出片段只在開發環境回傳 |
| W8 | 前端讓使用者自填 Worker 網址；CORS 為 `*` | P-4 已拿掉網址欄位 | 前端改用 `VITE_WORKER_URL`；上線前 CORS 限定 Pages 網域 |
| W9 | 只有解析端點，沒有單純驗證 Passcode 的方式 | P-4 Step 1「驗證並繼續」需要先確認 Passcode | 新增驗證用請求（例如 `{ "verify": true }` 回 204），或暫時以空圖片請求判斷 401／400 |
| W10 | README 寫 `gemma-4-26b-a4b-it`，程式碼用 `llama-4-scout-17b-16e-instruct` | 文件不一致 | 確認實際使用的模型後統一 |

**錯誤代碼與畫面對應（W7）**

| code | HTTP | 情境 | P-6 畫面 |
| :-- | :-- | :-- | :-- |
| `UNAUTHORIZED` | 401 | Passcode 錯誤 | C · Passcode 錯誤 |
| `NO_IMAGE` | 400 | 沒有附圖片 | 前端擋掉，正常不會出現 |
| `AI_NO_JSON` | 502 | AI 沒有回傳 JSON | B · 單張失敗（可重試／略過） |
| `AI_PARSE_FAILED` | 502 | AI 回傳的 JSON 無法解析（常見於截斷） | B · 單張失敗 |
| `PASSCODE_LOCKED` | 429 | 同一來源 10 分鐘內密碼錯 10 次，鎖 10 分鐘（密碼正確也不放行） | C · 通關密碼頁，提示過 10 分鐘再試 |
| `GUARD_UNAVAILABLE` | 503 | 無法讀取密碼錯誤次數，先不放行 | B · 服務層失敗 |
| `RATE_LIMITED` | 429 | 同一來源 60 秒內超過 20 次 | C · 通關密碼頁，或 B · 整批暫停；提示等一分鐘再試 |
| `AI_CALL_FAILED` | 502 | 呼叫 Workers AI 失敗（服務忙碌、額度用完） | B · 服務層失敗 |
| （fetch 例外） | — | 網路中斷、Worker 無回應 | B · 服務層失敗；離線時另顯示 Toast |

調整後的 Worker 回應格式（草案）：

```json
{
  "screenshot_type": "detail",
  "blocks": [
    {
      "id": "hospital_daily",
      "uncertain": true,
      "items": [
        { "company": "乙產險", "name": "健康保險", "raw_text": "病房費限額 2,000元/日", "amount": 1000 }
      ]
    }
  ]
}
```

`label`／`unit` 仍由 Worker 依固定字典覆寫；`included` 由前端決定（預設納入，總覽頁與明細頁重複時自動排除）。

---

## 5. 進度紀錄

### Step 1（2026-12-10）
- [x] 品牌檔搬移：`public/brand/` → `frontend/public/brand/`（Vite 可直接以 `/brand/*.svg` 引用）；favicon 暫用 `icon-01-covermap.svg`。
- [x] F-1～F-10 Token：`frontend/src/styles/tokens.css`（Tailwind v4 `@theme`），由 `src/style.css` 引入。
  - 模組色階 `cover / flow / asset / retire` 50–900；`module-*` 依 `<body data-module="cover">` 切換。
  - 語意色：`ok / low / gap`（燈號，含 `-text / -bg / -line`）、`src-ai / src-uncertain / src-verified / src-demo`（可信度）。
  - 中性：`ink / ink-muted / ink-subtle / canvas / surface / line / line-strong / divider / star`。
  - 字級 `text-display / text-number-lg / text-number-md / text-caption`；圓角 `rounded-control / card / panel`；陰影 `shadow-card / hover / toast / overlay`；`ease-standard`、`--duration-*`（支援 reduced-motion）。
  - `--mapfolio-*` 變數對映回 Token，inline SVG 與 `public/brand/tokens.css` 數值一致。
- [x] 字體：Google Fonts 載入 Inter（400–700）＋ Noto Sans TC（400/500/700）。
- [x] Token 預覽頁：`frontend/styleguide.html`（dev server 開 `/styleguide.html`），對比度由頁面即時計算。
- [x] P-1～P-6 Lo-fi 線框：`design/wireframes/index.html`（含 11 項 Open Questions，見檔案底部）。
- 注意：`cover-600` 疊在 `cover-50` 底上只有 4.36:1，淺色底上的小字請用 `module-700`。
- 原型仍使用 `emerald` 類別，依 Q5 待設計稿定案後於 D-5 統一替換。

### Step 2 Hi-fi 設計稿（2026-12-10）

風格：A2 圖鑑卡牌 × A1 手帳點綴、金字塔排版、滿版白色半透明底襯（見 §4「風格方向」）。卡片、金字塔、進度格與範例資料集中在 `frontend/mockups/shared/cards.js`，各頁共用同一個 CoverCard。

- [x] P-1 首頁：`p1-landing.html`（採提案 2「空格等你收集」；三案比較保留在 `p1-proposals.html`）
- [x] P-2 圖鑑主畫面：`p2-collection.html`（「加入保單」→ P-4、「我的資料」→ P-5；範例模式 `?demo` 顯示「範例」印章橫幅與「開始收集我的」→ P-4）
- [x] P-3 卡片編輯：`p3-edit.html`（A+C 再確認提示）
- [x] P-4 加入保單（AI 解析 5 步）：`p4-ai-parse.html`（範例數字與 P-2 一致：4/7 → 6/7）
- [x] P-5 我的資料：`p5-data.html`（抽屜、匯入預覽、清空確認）
- [x] P-6 空狀態／錯誤／載入：`p6-states.html`（錯誤狀態標註 Worker 錯誤代碼）
- [x] P-8 RWD：各頁皆含手機版（375 寬，無橫向捲動）；平板沿用桌機版排列
- [x] B-2 favicon 16 / 32px 辨識度測試（見 §4 品牌資產）
- [x] README 加上機敏資料遮蔽聲明
- [ ] P-7 系列導覽：預留，等 02 FlowMap 開始時再設計
- 已取消：P-9 金字塔圖片下載
- 舊稿：`p2-dashboard.html`、`direction-explore.html`、`a-styles.html` 保留為決策紀錄

下一步（Step 3）：依精稿抽 C 系列 Vue 元件（CoverCard、CoverPyramid、StampBadge、StarHeading 等）→ D-5 重構原型；同時處理 Worker 對齊待辦 W1～W10，改完以 `worker/eval` 重跑驗證。

### Step 3 實作（2026-12-11）

精稿實作成 Vue 3 App（`frontend/src/`），舊原型（`App.vue`、`EditBlockSheet` 前身、`PyramidView`）不再沿用。

- [x] 路由（一般網址，2026-12-12 起不用 `#`；舊的 `/#/…` 連結會自動轉換）：`/` P-1（已有自己的資料就直接轉到圖鑑）、`/collection` P-2（`?demo` 範例模式）、`/add` P-4；P-3（`?edit=<blockId>`）與 P-5（`?data=1`）是圖鑑上的疊層，可用上一頁關閉
- [x] 資料模型 v2（`src/types/cover.ts`）：存檔只存明細、目標、`uncertain`／`verified` 旗標與筆記；加總、燈號、差多少即時計算。讀檔時自動轉換 v1 格式
- [x] 純邏輯 `src/domain/`（vitest 14 個測試）：`status`（燈號、三點程度）、`rules`（再確認 R1～R4＋退路 C）、`merge`（總覽頁／明細頁去重、合併／取代）、`schema`（匯入驗證）、`sample`（範例資料，數字與精稿一致）
- [x] 狀態 `src/stores/cover.ts`：記憶體裡的響應式文件為唯一來源，localStorage `mapfolio:cover:v1` 延遲 300ms 自動儲存；範例不寫入 localStorage；通關密碼放 sessionStorage
- [x] 元件：CoverCard（`<article>`＋蓋滿的按鈕、`aria-label` 唸出重點，傾斜與紙膠帶依卡片編號固定）、CoverPyramid、EditBlockSheet、DataDrawer、ClearConfirmDialog（每次開啟重設）、OfflineToast 等
- [x] P-4 逐張送出、逐張進度；單張沒讀到可再試／跳過；服務層失敗整批暫停且圖鑑不變；之前整理過的截圖（檔案雜湊相同）自動跳過
- [x] 正式版 CSS 只掃描 `src` 與 `index.html`；設計稿與 styleguide 改用 `mockups/mockups.css`
- [x] 設計稿 hash 防呆：不認得的 hash 回到預設，P-4 步驟限制在 1～5
- 前端環境變數：`VITE_WORKER_URL`（未設定時用 `http://localhost:8787`）
- [x] P-6D 開頁骨架：直接寫在 `index.html` 的 `#app` 裡，Vue 程式下載完成前顯示（網路慢時不會是空白頁）；超過 200ms 才開始閃
- [x] 收進圖鑑後，有更新的卡亮一下（約 3 秒，並用 live region 告知讀螢幕使用者）；「減少動態效果」時改為靜態外框

### 使用統計 GA4（2026-12-12）

程式在 `frontend/src/analytics/`：`events.ts` 是事件名稱與參數的唯一來源，參數只能是列舉值或布林；`page.ts` 把網址換成固定路徑、來源網址只留網域；`consent.ts` 把選擇存在 `mapfolio:analytics:v1`（不進備份檔，清空圖鑑也不影響）。

| 層 | 預設 | 事件（參數） |
| :-- | :-- | :-- |
| 瀏覽與範例 | 開，可關閉 | `page_view`（`/`、`/collection`、`/collection/demo`、`/add`）、`demo_start`（`entry`）、`demo_card_open`（`card_id`）、`demo_edit_save`（`card_id`、`changed`）、`add_click`（`entry`） |
| 資料管理 | 關，同意才開 | `data_open`（`entry`）、`backup_export`（`trigger`）、`backup_restore`（`result`）、`targets_reset`、`data_clear`（`with_backup`）、`own_edit_save`（`changed`、`manual_add`） |

- 不送：保險公司、險種、金額、目標、筆記、截圖文字、檔名、通關密碼、收集張數、錯誤原文；自己的圖鑑不送是哪一張卡。
- 歐洲經濟區與英國預設不寫 cookie，但 Google 仍會收到不含 cookie 的訊號。這只降低風險，不等於合規；若主打這些地區要改成全部先問。
- 「加入保單」各步驟的流失分析不在這次範圍。

**GA 後台設定（上線前）**
- [ ] 「加強型評估」全部關閉。其中「瀏覽器記錄事件」不受 `send_page_view: false` 影響，會重複計算頁面
- [ ] 關閉 Google 信號，選定資料保留期間
- [ ] 登錄事件範圍自訂維度：`entry`、`card_id`、`changed`、`trigger`、`result`、`with_backup`、`manual_add`
- [ ] Cloudflare Pages 只在正式環境設定 `VITE_GA_ID`
- [ ] 用 `VITE_GA_DEBUG=1` 在 DebugView 確認事件，再把 `demo_start`、`demo_card_open`、`add_click` 標為重要事件

### 意外失能卡與商業保險範圍（2026-12-15）

- [x] 新增 `accident_disability`（No.04 意外失能，萬元），排在「意外實支」旁邊；其他卡片編號依位置往後移。編號只用來顯示，不存進資料
- [x] 舊資料與舊備份讀進來時自動補一張空卡，其他內容不變；已經放錯卡的意外險不會自動搬，用編輯頁的「改放」處理
- [x] AI 分類：意外身故／失能放意外失能，不放壽險；意外醫療仍放意外實支，每月給的失能金仍放失能長照；勞保、健保、車險、火險不輸出
- [x] 「長照」改名「失能長照」，說明改成「要人照顧時每月領多少」：這張卡同時收失能和長照的每月給付，原名看不出來
- [x] 卡片總數一律由 `BLOCK_DEFINITIONS` 算出，畫面不再寫死數字
- [x] 首頁、圖鑑標題、加入保單、自己加一筆都說明只看商業保險
- [x] 能從原文確定的事改由 Worker 程式決定（`worker/src/amounts.ts`）：有寫單位的金額重新換算、癌症卡不收身故／手術／住院、壽險卡不重複計算癌症身故、註明「已包含一般身故」的不重複計算；看不準的保留 AI 數字，交給「再確認」提醒
- [x] `worker/eval` 新增「不該出現」檢查（`absent: true`），多抓也會扣分
- [x] 用含意外險的截圖跑 `worker/eval`（9 張）：意外失能分類正確；已知限制是沒寫明險種的小額主約仍可能放錯卡，會標成「再確認」
- 設計稿（`frontend/mockups/`）保留 7 張卡的版本作為紀錄，不同步修改
