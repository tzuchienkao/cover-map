import { clientKey } from "./client-key";
import { MAX_BODY_BYTES, MAX_IMAGES } from "./limits";
import type { PasscodeGuard } from "./passcode-guard";

export { PasscodeGuard } from "./passcode-guard";

export interface Env {
  AI: Ai;
  ADMIN_PASSCODE: string; // 透過 wrangler secret put ADMIN_PASSCODE 設定
  /** 次數限制，設定在 wrangler.jsonc 的 ratelimits */
  RATE_LIMITER: { limit(opts: { key: string }): Promise<{ success: boolean }> };
  /** 通關密碼錯誤次數，每個來源一個物件 */
  PASSCODE_GUARD: { getByName(name: string): Pick<PasscodeGuard, "check"> };
  /** 允許的前端網域（W8），未設定時為 *（本機開發） */
  ALLOWED_ORIGIN?: string;
  /** "1" 時錯誤回應附上 AI 原始輸出片段（只在開發環境開，W7） */
  DEBUG?: string;
}

const MODEL = "@cf/meta/llama-4-scout-17b-16e-instruct";

export const BLOCK_IDS = [
  "long_term_care",
  "critical_illness",
  "cancer",
  "medical_expense",
  "hospital_daily",
  "accident_medical",
  "life",
] as const;
type BlockId = (typeof BLOCK_IDS)[number];

export type ErrorCode = "RATE_LIMITED" | "PASSCODE_LOCKED" | "GUARD_UNAVAILABLE" | "UNAUTHORIZED" | "BAD_REQUEST" | "NO_IMAGE" | "TOO_LARGE" | "AI_NO_JSON" | "AI_PARSE_FAILED" | "AI_CALL_FAILED";


// 回應格式（W1～W3）：只回每筆 amount 與每區塊 uncertain；總額、達標燈號、缺口文字都由前端計算
const SYSTEM_PROMPT = `你是一位台灣保單整理助手，請一律使用「繁體中文」。先判斷這張截圖屬於哪種頁面：
- "summary"：保險存摺總覽、各家保單合計頁、或綜合保障摘要頁。
- "detail"：單家保險公司的保單明細頁、主約/附約列表、或條款保障內容頁。

接著把圖片中的保障依以下 7 個固定分類放進 blocks 陣列（每個分類一個物件，有看到才輸出）：
1. "long_term_care"（失能／長照，單位 元/月）
2. "critical_illness"（重大傷病／重大疾病，單位 萬元）
3. "cancer"（癌症一次金，單位 萬元）
4. "medical_expense"（醫療實支實付，單位 萬元）
5. "hospital_daily"（疾病住院日額，單位 元/日）
6. "accident_medical"（意外實支實付，單位 萬元）
7. "life"（壽險／身故保障，單位 萬元）

輸出規則：
- 只輸出單行合法 JSON，不要換行、不要 Markdown 標記。
- 最外層只有 "screenshot_type" 與 "blocks"。每個 block 只有 "id"、"uncertain"、"items"；每筆 item 只有 "company"、"name"、"raw_text"、"amount"。
- 一行保障一筆 item，不要把兩行合成一筆。"raw_text" 照抄圖片上那一行的原文，保留數字與單位，不要自己改寫或加總。
- "amount" 是把那一行的數字換算成該分類單位的數值（例如單位為萬元時，2,250,000 元 = 225）；看不出金額或單位就填 0。
- 歸類到 "long_term_care" 時：月給付直接填元數；年給付請除以 12 換算成元/月並四捨五入取整數；一次金或「元/次」無法確定月領額度，填 0。
- 嚴禁自行放大單位或腦補類別：若圖片寫「500元」且未寫明身故或壽險，不可猜成「50萬元壽險」；醫療／住院類的小額數字或「3 單位」請放進對應醫療分類並保留原文。
- 「反灰」或「尚未保障」的項目代表沒有這項保障，不要輸出。
- 壽險不分傳統型或投資型，一般身故保障都放進 "life"。
- 對某個分類的歸類或金額沒有把握時，該 block 的 "uncertain" 填 true，否則填 false。
- 圖片中所有主約與附約請盡量完整擷取，不要遺漏畫面下方的險種。

輸出格式範例：
{"screenshot_type":"detail","blocks":[{"id":"hospital_daily","uncertain":false,"items":[{"company":"甲人壽","name":"住院醫療日額附約","raw_text":"住院日額 每日 1,000 元","amount":1000}]},{"id":"long_term_care","uncertain":true,"items":[{"company":"乙人壽","name":"長期照顧保險","raw_text":"長照保險金 年給付 41,600 元","amount":3467}]}]}`;

function corsHeaders(env: Env): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Admin-Passcode",
    Vary: "Origin",
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const cors = corsHeaders(env);
    const json = (data: unknown, status: number) =>
      new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", ...cors } });
    const fail = (code: ErrorCode, error: string, status: number, debug?: Record<string, unknown>) =>
      json(env.DEBUG === "1" && debug ? { code, error, ...debug } : { code, error }, status);

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "POST") return json({ error: "Method Not Allowed" }, 405);

    // 次數限制要在比對密碼之前：超過後就算猜對也不放行（W6）
    const client = clientKey(request.headers.get("CF-Connecting-IP"));
    const { success } = await env.RATE_LIMITER.limit({ key: client });
    if (!success) return fail("RATE_LIMITED", "試太多次了，請等一分鐘再試", 429);

    // Passcode：固定時間比較（W6）
    const passcode = request.headers.get("X-Admin-Passcode") ?? "";
    const correct = !!env.ADMIN_PASSCODE && (await safeEqual(passcode, env.ADMIN_PASSCODE));
    let lockedFor: number;
    try {
      lockedFor = await env.PASSCODE_GUARD.getByName(client).check(correct);
    } catch {
      // 無法確認錯誤次數時不放行，免得變成繞過限制的方法
      return fail("GUARD_UNAVAILABLE", "現在無法確認通關密碼", 503);
    }
    if (lockedFor > 0) return fail("PASSCODE_LOCKED", "密碼錯太多次了，請過 10 分鐘再試", 429);
    if (!correct) {
      return fail("UNAUTHORIZED", "通關密碼不正確", 401);
    }

    const declared = Number(request.headers.get("Content-Length") ?? 0);
    if (declared > MAX_BODY_BYTES) return fail("TOO_LARGE", "圖片太大了，請換一張小一點的截圖", 413);

    let body: { images?: unknown; verify?: unknown };
    try {
      const text = await request.text();
      if (text.length > MAX_BODY_BYTES) return fail("TOO_LARGE", "圖片太大了，請換一張小一點的截圖", 413);
      body = JSON.parse(text) as typeof body;
    } catch {
      return fail("BAD_REQUEST", "請求格式不正確", 400);
    }

    // 只驗證通關密碼，不呼叫 AI（W9）
    if (body?.verify === true) return new Response(null, { status: 204, headers: cors });

    const images = Array.isArray(body?.images) ? body.images.filter((u): u is string => typeof u === "string" && u.startsWith("data:image/")) : [];
    if (images.length === 0) return fail("NO_IMAGE", "請至少上傳一張圖片", 400);
    if (images.length > MAX_IMAGES) return fail("TOO_LARGE", `一次最多 ${MAX_IMAGES} 張圖片`, 413);

    let aiResult: any;
    try {
      aiResult = await env.AI.run(MODEL as any, {
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          {
            role: "user",
            content: [
              { type: "text", text: "請整理以下保單截圖，輸出約定的 JSON 格式：" },
              ...images.map((url) => ({ type: "image_url", image_url: { url } })),
            ],
          },
        ],
        max_tokens: 4096,
      } as any);
    } catch (err: any) {
      return fail("AI_CALL_FAILED", "AI 暫時不能用", 502, { detail: err?.message ?? String(err) });
    }

    // 相容 OpenAI 格式（choices）與傳統 Workers AI 格式（response）
    const msg = aiResult?.choices?.[0]?.message;
    const rawText: string =
      typeof msg?.content === "string" && msg.content.trim()
        ? msg.content
        : typeof aiResult?.response === "string"
          ? aiResult.response
          : aiResult?.response && typeof aiResult.response === "object"
            ? JSON.stringify(aiResult.response)
            : "";

    const cleaned = rawText.replace(/```json\s*/gi, "").replace(/```/g, "").trim();
    const candidate = extractFirstJson(cleaned);
    if (!candidate) {
      return fail("AI_NO_JSON", "AI 沒有回傳可用的結果", 502, { rawPreview: rawText.slice(0, 1500) });
    }

    let parsed: unknown;
    try {
      try {
        parsed = JSON.parse(candidate);
      } catch {
        parsed = JSON.parse(stripTrailingCommas(candidate));
      }
    } catch (err: any) {
      return fail("AI_PARSE_FAILED", "AI 回傳的結果讀不懂", 502, {
        detail: err?.message ?? String(err),
        rawLength: rawText.length,
        rawPreview: rawText.slice(0, 1500),
        rawTail: rawText.slice(-120),
      });
    }

    return json(normalize(parsed), 200);
  },
};

/** 長度不同時仍跑完整比較，避免從回應時間推測密碼 */
async function safeEqual(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(a)),
    crypto.subtle.digest("SHA-256", enc.encode(b)),
  ]);
  const x = new Uint8Array(ha);
  const y = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

const toNumber = (v: unknown): number => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(/,/g, "")) : NaN;
  return Number.isFinite(n) ? n : 0;
};
const toText = (v: unknown): string => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");

/** 把模型輸出整理成固定格式：未知分類丟掉、同分類合併、amount 一定是有限數字 */
export function normalize(parsed: unknown) {
  // 相容模型把結果包成陣列 [{ blocks: [...] }]
  const entries = Array.isArray(parsed) ? parsed : [parsed];
  const type = entries.find((e: any) => e?.screenshot_type)?.screenshot_type === "summary" ? "summary" : "detail";
  const byId = new Map<BlockId, { id: BlockId; uncertain: boolean; items: { company: string; name: string; raw_text: string; amount: number }[] }>();

  for (const entry of entries as any[]) {
    for (const b of Array.isArray(entry?.blocks) ? entry.blocks : []) {
      if (!(BLOCK_IDS as readonly string[]).includes(b?.id)) continue;
      const id = b.id as BlockId;
      const block = byId.get(id) ?? { id, uncertain: false, items: [] };
      // v1 prompt 用 status: "uncertain"，一併相容
      if (b.uncertain === true || b.uncertain === "true" || b.status === "uncertain") block.uncertain = true;
      for (const it of Array.isArray(b.items) ? b.items : []) {
        if (!it || typeof it !== "object") continue;
        const item = { company: toText(it.company), name: toText(it.name), raw_text: toText(it.raw_text), amount: toNumber(it.amount) };
        if (!item.name && !item.raw_text) continue;
        block.items.push(item);
      }
      byId.set(id, block);
    }
  }
  return { screenshot_type: type, blocks: [...byId.values()].filter((b) => b.items.length > 0 || b.uncertain) };
}

/** 只移除字串外的尾隨逗號，不動 raw_text 等字串內容 */
export function stripTrailingCommas(raw: string): string {
  let out = "";
  let inString = false;
  let escaped = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (inString) {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }
    if (ch === ",") {
      let j = i + 1;
      while (j < raw.length && /\s/.test(raw[j])) j++;
      if (raw[j] === "}" || raw[j] === "]") continue;
    }
    out += ch;
  }
  return out;
}

export function extractFirstJson(raw: string): string {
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
      if (ch === "{" || ch === "[") depth++;
      else if (ch === "}" || ch === "]") {
        depth--;
        if (depth === 0) return raw.slice(start, i + 1);
      }
    }
  }
  return "";
}
