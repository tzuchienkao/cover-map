# CoverMap｜保障圖鑑

> **Personal Insurance Coverage Map**  
> 整合跨保險公司的保單截圖，透過 AI 萃取核心保障額度並轉換為互動式「保障金字塔」，協助快速盤點保障缺口與調整目標。

---

## Product Series｜Mapfolio 拾財探集

> **探索、收集，拼出自己的財務樣貌。**

`CoverMap` 是 **Mapfolio 拾財探集** 系列的首發模組。本系列將個人理財健診拆解為可獨立運作的工具碎片，未來將整合為完整的個人財務版圖（**我的財務地圖 My Financial Map**）。

| 編號 | 模組名稱 | 定位 | 狀態 |
| :---: | :--- | :--- | :---: |
| **01** | **CoverMap 保障圖鑑** | 跨公司保單整合、保障金字塔與缺口總覽 | **進行中（本專案）** |
| **02** | **FlowMap 收支小帳本** | 個人現金流與收支結構盤點 | 規劃中 |
| **03** | **AssetMap 資產收藏冊** | 資產配置與投資組合總覽 | 規劃中 |
| **04** | **RetireMap 未來練習簿** | 退休目標與長期財務缺口推估 | 規劃中 |

---

## 核心功能規劃（MVP）

> **這一版只看商業保險**（跟保險公司買的保單，公司幫你保的團保也可以）。勞保、健保、車險、火險不放進來；勞保之後由 04 RetireMap 處理。

- **8 張保障卡**：醫療實支、住院日額、意外實支、意外失能、重大傷病、癌症一次金、失能長照、壽險。
- **跨公司截圖解析**：介面直接接收保單截圖（建議使用者上傳前自行遮蔽個資），交由邊緣 AI 萃取出簡化 JSON，不強求精算，專注快速抓出保障缺口。
- **互動式保障金字塔**：依目標門檻即時呈現綠／黃／紅狀態燈號。
- **點擊原地編輯（Click-to-Edit）**：點擊金字塔任一區塊即可修正數字、排除重複計算保單，並區分「AI 推估」與「人工核對」。
- **訪客 Demo 與權限分流**：預設提供範例保單供公開體驗（0 API 消耗），真實 AI 解析功能以 Passcode 鎖定僅限本人使用。

---

## 隱私與機敏資料

> **機敏資料需由使用者自行遮蔽，本介面不提供塗抹工具，亦不承擔遮蔽責任。**

- 上傳截圖前，請自行遮蔽姓名、身分證字號、保單號碼、生日、地址、電話等個資。
- 整理好的資料只存在使用者自己裝置的瀏覽器（`localStorage`），不進伺服器資料庫。
- 截圖只在 AI 解析時送出一次，不會留存；本機只記錄檔名，用來避免重複解析。

**使用統計（Google Analytics 4）**

- 只記「做了什麼操作」，不含保險公司、險種、金額、目標、筆記、截圖、檔名。網址也會先去掉參數再送出。
- **瀏覽與範例**：預設開啟，可隨時從頁尾「使用統計」關閉；關閉後完全不送，並刪除 `_ga` cookie。
- **資料管理功能**（備份、還原、清空、編輯）：在「我的資料」問過並同意後才記，且不記是哪一張卡。
- 事件清單見 [docs/covermap-design-plan.md](docs/covermap-design-plan.md) 的「使用統計」。

---

## 技術棧與架構

- **Frontend**：Vue 3 (`<script setup lang="ts">`) + Vite + Tailwind CSS + 原生 SVG（部署於 Cloudflare Pages）
- **Backend / BFF**：Cloudflare Workers (TypeScript) + Workers AI (`@cf/meta/llama-4-scout-17b-16e-instruct`)
- **Storage**：瀏覽器 `localStorage` + JSON 匯出／匯入（敏感保單資料不進伺服器資料庫）
- **Dev Environment**：Docker（`docker compose up`：前端 :5173、Worker :8787）+ Wrangler CLI

**啟動**
- 只看前端（範例、手動輸入，不需要帳號）：`docker compose up frontend`，打開 http://localhost:5173
- 前後端一起（AI 整理截圖，需要 Cloudflare 帳號）：
  1. `cp .env.example .env`，填入 `CLOUDFLARE_API_TOKEN` 與 `CLOUDFLARE_ACCOUNT_ID`
  2. 新增 `worker/.dev.vars`，寫入 `ADMIN_PASSCODE=自己設定的密碼`
  3. `docker compose up`
- 兩個檔案都已列入 `.gitignore`，不要提交

**設定**
- 前端：`VITE_WORKER_URL` 指定 Worker 網址（未設定時用 `http://localhost:8787`）
- 前端使用統計：`VITE_GA_ID`（GA4 評估 ID，`G-` 開頭；未設定時不載入 GA4，也不顯示相關介面）、`VITE_GA_DEBUG=1`（事件顯示在 GA4 DebugView）。只在正式環境設定，避免混入測試流量
- Worker：`ADMIN_PASSCODE`（通關密碼，`wrangler secret put`）；選填 `ALLOWED_ORIGIN`（限定 CORS 網域）、`DEBUG=1`（錯誤回應附上 AI 原始輸出，只在開發環境使用）
- 防止猜密碼：同一來源 10 分鐘內密碼錯 10 次就鎖 10 分鐘（`worker/src/passcode-guard.ts`，Durable Object 嚴格計數）；另有每 60 秒約 20 次的請求限制（`worker/wrangler.jsonc` 的 `ratelimits`，近似值）。這些限制以來源 IP 計算，擋不住大量不同 IP，所以通關密碼仍要夠長
- 測試：`cd frontend && npm test`、`cd worker && npm test`；AI 解析準確率：`cd worker && node eval/eval.mjs`

```text
cover-map/
├── docs/              # Mapfolio 系列共通設計與技術原則
├── frontend/          # Vue 3 前端（src/）與 Hi-fi 設計稿（mockups/）
├── worker/            # Cloudflare Worker BFF 與 AI 串接（eval/ 為解析準確率評估）
└── README.md
```
