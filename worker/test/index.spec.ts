import { describe, expect, it } from "vitest";
import worker, { normalize, stripTrailingCommas, type Env } from "../src/index";

const IMG = "data:image/png;base64,AAAA";

function makeEnv(run: (...a: any[]) => any = async () => ({ response: "{}" }), extra: Partial<Env> = {}): Env {
  return { ADMIN_PASSCODE: "open-sesame", AI: { run } as unknown as Ai, ...extra };
}
function post(body: unknown, passcode = "open-sesame") {
  return new Request("https://worker.test/", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Admin-Passcode": passcode },
    body: JSON.stringify(body),
  });
}

describe("worker", () => {
  it("OPTIONS 回 204 與 CORS；設定 ALLOWED_ORIGIN 時只允許該網域", async () => {
    const res = await worker.fetch(new Request("https://worker.test/", { method: "OPTIONS" }), makeEnv(undefined, { ALLOWED_ORIGIN: "https://covermap.pages.dev" }));
    expect(res.status).toBe(204);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("https://covermap.pages.dev");
  });

  it("通關密碼錯誤回 401 UNAUTHORIZED", async () => {
    const res = await worker.fetch(post({ verify: true }, "wrong"), makeEnv());
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("verify 回 204，且不呼叫 AI", async () => {
    let called = false;
    const res = await worker.fetch(post({ verify: true }), makeEnv(async () => { called = true; }));
    expect(res.status).toBe(204);
    expect(called).toBe(false);
  });

  it("沒有圖片回 400 NO_IMAGE", async () => {
    const res = await worker.fetch(post({ images: [] }), makeEnv());
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: "NO_IMAGE" });
  });

  it("AI 失敗回 AI_CALL_FAILED，非 DEBUG 不附細節", async () => {
    const res = await worker.fetch(post({ images: [IMG] }), makeEnv(async () => { throw new Error("quota"); }));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ code: "AI_CALL_FAILED", error: "AI 暫時不能用" });
  });

  it("沒有 JSON 回 AI_NO_JSON；DEBUG 時才附原始輸出", async () => {
    const run = async () => ({ response: "抱歉我看不懂" });
    const plain = await (await worker.fetch(post({ images: [IMG] }), makeEnv(run))).json();
    expect(plain).toEqual({ code: "AI_NO_JSON", error: "AI 沒有回傳可用的結果" });
    const debug = await (await worker.fetch(post({ images: [IMG] }), makeEnv(run, { DEBUG: "1" }))).json();
    expect(debug).toMatchObject({ code: "AI_NO_JSON", rawPreview: "抱歉我看不懂" });
  });

  it("截斷的 JSON 回 AI_NO_JSON；括號完整但不合法回 AI_PARSE_FAILED", async () => {
    const cut = await worker.fetch(post({ images: [IMG] }), makeEnv(async () => ({ response: '{"blocks":[{"id":"life","items":[{"name":"a"' })));
    expect((await cut.json<any>()).code).toBe("AI_NO_JSON");
    const bad = await worker.fetch(post({ images: [IMG] }), makeEnv(async () => ({ response: '{"blocks" [1 2]}' })));
    expect(bad.status).toBe(502);
    expect((await bad.json<any>()).code).toBe("AI_PARSE_FAILED");
  });

  it("正常回應經過正規化", async () => {
    const out = '```json\n{"screenshot_type":"detail","blocks":[{"id":"hospital_daily","uncertain":true,"items":[{"company":"甲","name":"日額","raw_text":"1,000 元/日","amount":"1,000"},]},{"id":"pets","items":[]}],}\n```';
    const res = await worker.fetch(post({ images: [IMG] }), makeEnv(async () => ({ choices: [{ message: { content: out } }] })));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      screenshot_type: "detail",
      blocks: [{ id: "hospital_daily", uncertain: true, items: [{ company: "甲", name: "日額", raw_text: "1,000 元/日", amount: 1000 }] }],
    });
  });
});

describe("helpers", () => {
  it("stripTrailingCommas 不動字串內容", () => {
    expect(stripTrailingCommas('{"a":"限額 1,000, }","b":[1,2,],}')).toBe('{"a":"限額 1,000, }","b":[1,2]}');
    expect(stripTrailingCommas('{"a":"x\\", ]",}')).toBe('{"a":"x\\", ]"}');
  });

  it("normalize：amount 不合法給 0、items 缺少給空、合併同分類、相容陣列包裝", () => {
    const n = normalize([
      { screenshot_type: "summary", blocks: [{ id: "life", items: [{ name: "壽險", raw_text: "600 萬", amount: "abc" }] }] },
      { blocks: [{ id: "life", status: "uncertain", items: [{ name: "定期", amount: 100 }] }, { id: "cancer" }] },
    ]);
    expect(n).toEqual({
      screenshot_type: "summary",
      blocks: [{ id: "life", uncertain: true, items: [
        { company: "", name: "壽險", raw_text: "600 萬", amount: 0 },
        { company: "", name: "定期", raw_text: "", amount: 100 },
      ] }],
    });
  });
});
