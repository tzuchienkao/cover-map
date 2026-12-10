export interface Env {
  AI: Ai;
  ADMIN_PASSCODE: string; // 透過 wrangler secret put ADMIN_PASSCODE 設定
}

const MODEL = "@cf/meta/llama-4-scout-17b-16e-instruct";

const BLOCK_META: Record<string, { label: string; unit: string }> = {
  long_term_care: { label: "(失能)長照", unit: "元/月" },
  critical_illness: { label: "重大傷病 / 重疾", unit: "萬元" },
  cancer: { label: "癌症一次金", unit: "萬元" },
  medical_expense: { label: "醫療實支實付雜費", unit: "萬元" },
  hospital_daily: { label: "疾病住院日額", unit: "元/日" },
  accident_medical: { label: "意外實支實付", unit: "萬元" },
  life: { label: "壽險 / 身故保障", unit: "萬元" },
};

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*", // 上線後可改成你的 Cloudflare Pages 網域
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-Admin-Passcode",
};

const SYSTEM_PROMPT = `你是一位台灣保單健診助手，請一律使用「繁體中文」，先判斷這張截圖屬於哪種頁面：
- "summary"：保險存摺總覽、各家保單合計頁、或綜合保障摘要頁。
- "detail"：單家保險公司的保單明細頁、主約/附約列表、或條款保障內容頁。

接著將圖片中的保險項目依以下 7 個固定分類拆分成多個物件放進 blocks 陣列中（每個分類一個獨立物件，有看到才輸出，不要把所有項目塞進同一個物件）：
1. "long_term_care"（(失能)長照，單位 "元/月"）
2. "critical_illness"（重大傷病 / 重疾，單位 "萬元"）
3. "cancer"（癌症一次金，單位 "萬元"）
4. "medical_expense"（醫療實支實付雜費，單位 "萬元"）
5. "hospital_daily"（疾病住院日額，單位 "元/日"）
6. "accident_medical"（意外實支實付，單位 "萬元"）
7. "life"（壽險 / 身故保障，單位 "萬元"）

輸出規則：
- 必須輸出單行合法純 JSON（不要換行、不要 Markdown 標記、不要保留範例佔位文字）。
- 最外層必須包含 "screenshot_type"（只能填 "summary" 或 "detail"）與 "blocks" 陣列。
- 圖片中出現的所有主約與附約請盡量完整擷取，不要遺漏畫面下方的險種。
- 嚴禁自行放大單位或腦補類別：若圖片寫「500元」且未寫明「身故」或「壽險」，不可猜成「50萬元壽險」；醫療／住院／終身健康險的小額數字（如 500 元）或「3 單位」請歸入對應醫療分類（或標為 "uncertain" 並保留原數字／原文字），交由使用者確認。
- 每個區塊的 "current_value" 與每筆 item 的 "amount" 請依圖片數字換算成該分類單位（例如單位為萬元時，2,250,000 元 = 225；無法確定則填 0）；"status" 只能填 "sufficient"、"uncertain"、"low" 或 "missing"。
- 歸類到 "long_term_care"（單位 "元/月"）時：若圖片寫「月給付／每月」直接填入元數；若寫「年給付／每年給付」（例如 4.16 萬元/年 或 41,600 元/年），請除以 12 換算成「元/月」（約 3467，四捨五入取整數）；若為「一次金／元/次」無法確定月領額度，請填 0 並將狀態標為 "uncertain"。
- 若看到「反灰」或「尚未保障」，代表無該項保障，請計為 0。
- 壽險不須區分傳統型或投資型，直接合併計算一般身故保障。

輸出格式範例：
{"screenshot_type":"summary","blocks":[{"id":"life","label":"壽險 / 身故保障","unit":"萬元","current_value":971.51,"status":"sufficient","gap_summary":"一般身故保障約 971.51 萬元","items":[{"company":"總覽","name":"一般身故","raw_text":"971.51萬元","amount":971.51,"included":true}]},{"id":"long_term_care","label":"(失能)長照","unit":"元/月","current_value":3474,"status":"low","gap_summary":"長照與失能合計約 3,474 元/月","items":[{"company":"總覽","name":"長照與失能","raw_text":"974+2500元/月","amount":3474,"included":true}]}]}`;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // 1. 處理瀏覽器 CORS 預檢請求
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (request.method !== "POST") {
      return jsonResponse({ error: "Method Not Allowed" }, 405);
    }

    // 2. Passcode 權限驗證
    const passcode = request.headers.get("X-Admin-Passcode");
    if (!env.ADMIN_PASSCODE || passcode !== env.ADMIN_PASSCODE) {
      return jsonResponse({ error: "Unauthorized: Passcode 錯誤" }, 401);
    }

    try {
      // 3. 讀取前端傳來的圖片陣列 (data:image/jpeg;base64,...)
      const body = (await request.json()) as { images?: string[] };
      const images = body?.images ?? [];

      if (!Array.isArray(images) || images.length === 0) {
        return jsonResponse({ error: "請至少上傳一張圖片" }, 400);
      }

      // 4. 組裝多圖輸入內容並呼叫 Workers AI
      const userContent = [
        { type: "text", text: "請解析以下保單截圖並輸出約定的 JSON 格式：" },
        ...images.map((url) => ({
          type: "image_url",
          image_url: { url },
        })),
      ];

      const aiResult: any = await env.AI.run(MODEL, {
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: userContent },
        ],
        max_tokens: 4096,
      });

      // 相容 OpenAI 格式 (choices) 與傳統 Workers AI 格式 (response)
      const msg = aiResult?.choices?.[0]?.message;
      const rawText: string =
        (typeof msg?.content === "string" && msg.content.trim()
          ? msg.content
          : typeof aiResult?.response === "string"
            ? aiResult.response
            : "") || "";

      // 5. 清洗 Markdown 標記，並用括號配對擷取第一段完整 JSON（避免 lastIndexOf("}") 吃到多餘結尾或第二段物件）
      const cleaned = rawText
        .replace(/```json\s*/gi, "")
        .replace(/```/g, "")
        .trim();

      const jsonCandidate = extractFirstJson(cleaned);

      if (!jsonCandidate) {
        return jsonResponse(
          {
            error: "AI 未回傳有效 JSON 物件",
            isStream: aiResult instanceof ReadableStream,
            aiResultPreview: JSON.stringify(aiResult).slice(0, 1000),
          },
          502
        );
      }

      try {
        let parsed: any;
        try {
          parsed = JSON.parse(jsonCandidate);
        } catch {
          // 若模型多打了尾隨逗號（trailing comma），清掉後再試一次
          parsed = JSON.parse(jsonCandidate.replace(/,\s*([}\]])/g, "$1"));
        }

        // 相容模型把結果包成陣列 [{ blocks: [...] }] 的情況
        const normalized = Array.isArray(parsed)
          ? {
              screenshot_type:
                parsed.find((entry: any) => entry?.screenshot_type)?.screenshot_type ??
                "detail",
              blocks: parsed.flatMap((entry: any) =>
                Array.isArray(entry?.blocks) ? entry.blocks : []
              ),
            }
          : parsed;

        if (normalized && normalized.screenshot_type !== "summary") {
          normalized.screenshot_type = "detail";
        }

        // 用固定字典覆寫 label 與 unit，避免模型產生錯字或簡體字
        if (Array.isArray(normalized?.blocks)) {
          normalized.blocks = normalized.blocks.map((block: any) => {
            const meta = BLOCK_META[block?.id];
            return meta
              ? { ...block, label: meta.label, unit: meta.unit }
              : block;
          });
        }

        return jsonResponse(normalized, 200);
      } catch (parseErr: any) {
        return jsonResponse(
          {
            error: "JSON 解析失敗",
            detail: parseErr?.message ?? String(parseErr),
            rawLength: rawText.length,
            rawPreview: rawText.slice(0, 1500),
            rawTail: rawText.slice(-120),
          },
          502
        );
      }
    } catch (err: any) {
      return jsonResponse(
        { error: "AI 呼叫失敗", detail: err?.message ?? String(err) },
        502
      );
    }
  },
};

function extractFirstJson(raw: string): string {
  const start = raw.search(/[\{\[]/);
  if (start === -1) return "";

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < raw.length; i++) {
    const ch = raw[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === "\\" && inString) {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (!inString) {
      if (ch === "{" || ch === "[") {
        depth++;
      } else if (ch === "}" || ch === "]") {
        depth--;
        if (depth === 0) {
          return raw.slice(start, i + 1);
        }
      }
    }
  }

  return "";
}

function jsonResponse(data: unknown, status: number): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...CORS_HEADERS,
    },
  });
}
