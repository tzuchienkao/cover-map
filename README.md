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

---

## 技術棧與架構

- **Frontend**：Vue 3 (`<script setup lang="ts">`) + Vite + Tailwind CSS + 原生 SVG（部署於 Cloudflare Pages）
- **Backend / BFF**：Cloudflare Workers (TypeScript) + Workers AI (`@cf/meta/llama-4-scout-17b-16e-instruct`)
- **Storage**：瀏覽器 `localStorage` + JSON 匯出／匯入（敏感保單資料不進伺服器資料庫）
- **Dev Environment**：Docker（`docker compose up`：前端 :5173、Worker :8787）+ Wrangler CLI

**設定**
- 前端：`VITE_WORKER_URL` 指定 Worker 網址（未設定時用 `http://localhost:8787`）
- Worker：`ADMIN_PASSCODE`（通關密碼，`wrangler secret put`）；選填 `ALLOWED_ORIGIN`（限定 CORS 網域）、`DEBUG=1`（錯誤回應附上 AI 原始輸出，只在開發環境使用）
- 測試：`cd frontend && npm test`、`cd worker && npm test`；AI 解析準確率：`cd worker && node eval/eval.mjs`

```text
cover-map/
├── docs/              # Mapfolio 系列共通設計與技術原則
├── frontend/          # Vue 3 前端（src/）與 Hi-fi 設計稿（mockups/）
├── worker/            # Cloudflare Worker BFF 與 AI 串接（eval/ 為解析準確率評估）
└── README.md
```
