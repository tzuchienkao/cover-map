import { env as realEnv } from "cloudflare:workers";
import { runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import worker, { normalize, stripTrailingCommas, type Env } from "../src/index";
import { BLOCK_IDS, SYSTEM_PROMPT } from "../src/prompt";
import { clientKey } from "../src/client-key";
import { LOCK_MS, MAX_BODY_BYTES, MAX_IMAGES, MAX_WRONG_PASSCODES } from "../src/limits";

const IMG = "data:image/png;base64,AAAA";

function makeEnv(run: (...a: any[]) => any = async () => ({ response: "{}" }), extra: Partial<Env> = {}): Env {
  return { ADMIN_PASSCODE: "open-sesame", AI: { run } as unknown as Ai, RATE_LIMITER: { limit: async () => ({ success: true }) }, PASSCODE_GUARD: { getByName: () => ({ check: async () => 0 }) }, ...extra };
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

  it("超過次數回 429 RATE_LIMITED：密碼正確也不放行，並帶 CORS 標頭", async () => {
    const keys: string[] = [];
    const env = makeEnv(undefined, {
      ALLOWED_ORIGIN: "https://covermap.pages.dev",
      RATE_LIMITER: { limit: async ({ key }) => { keys.push(key); return { success: false }; } },
    });
    const req = post({ verify: true });
    req.headers.set("CF-Connecting-IP", "203.0.113.7");
    const res = await worker.fetch(req, env);
    expect(res.status).toBe(429);
    expect(await res.json()).toMatchObject({ code: "RATE_LIMITED" });
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("https://covermap.pages.dev");
    expect(keys).toEqual(["203.0.113.7"]);
  });

  it("瀏覽器的預檢請求不計入次數", async () => {
    let count = 0;
    const env = makeEnv(undefined, { RATE_LIMITER: { limit: async () => { count++; return { success: true }; } } });
    await worker.fetch(new Request("https://worker.test/", { method: "OPTIONS" }), env);
    expect(count).toBe(0);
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

  it("圖片太多或請求太大回 413 TOO_LARGE，且不呼叫 AI", async () => {
    let called = false;
    const env = makeEnv(async () => { called = true; return { response: "{}" }; });
    const many = await worker.fetch(post({ images: Array(MAX_IMAGES + 1).fill(IMG) }), env);
    expect(many.status).toBe(413);
    expect(await many.json()).toMatchObject({ code: "TOO_LARGE" });
    const big = await worker.fetch(post({ images: [IMG + "A".repeat(MAX_BODY_BYTES)] }), env);
    expect(big.status).toBe(413);
    expect(called).toBe(false);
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

describe("保障分類", () => {
  it("提示詞列出每一個分類", () => {
    for (const id of BLOCK_IDS) expect(SYSTEM_PROMPT).toMatch(new RegExp(`^\\d+\\. "${id}"`, "m"));
    expect(SYSTEM_PROMPT).toContain(`以下 ${BLOCK_IDS.length} 個固定分類`);
  });
  it("提示詞要求抄下「已包含一般身故」的註記", () => {
    expect(SYSTEM_PROMPT).toContain("已包含一般身故");
  });
  it("意外失能會保留下來", () => {
    const item = { company: "乙產險", name: "傷害保險", raw_text: "意外身故／失能保險金 100 萬元", amount: 100 };
    expect(normalize({ screenshot_type: "detail", blocks: [{ id: "accident_disability", items: [item] }] }).blocks).toEqual([
      { id: "accident_disability", uncertain: false, items: [item] },
    ]);
  });
});

describe("依原文檢查 AI 的金額與分類", () => {
  const run = (...blocks: [string, string, string, number][]) =>
    normalize({ blocks: blocks.map(([id, name, raw_text, amount]) => ({ id, items: [{ name, raw_text, amount }] })) }).blocks;
  const amountOf = (id: string, name: string, raw: string, amount: number) => run([id, name, raw, amount])[0].items[0].amount;

  it("有寫單位的金額由程式換算", () => {
    expect(amountOf("life", "身故保障", "NTD 2,250,000", 2250000)).toBe(225);
    expect(amountOf("life", "一般身故", "$720.14万", 720.14)).toBe(720.14);
    expect(amountOf("medical_expense", "每日病房", "每日病房費用 1,500 元", 1500)).toBe(0.15);
    expect(amountOf("hospital_daily", "日額", "$1,000元~2,000元", 2000)).toBe(1000);
    expect(amountOf("hospital_daily", "日額", "每日 0.2 萬", 0.2)).toBe(2000);
  });
  it("失能長照分得出年給付與月給付才換算", () => {
    expect(amountOf("long_term_care", "失能生活扶助保險金(分期-年)", "$3萬", 3)).toBe(2500);
    expect(amountOf("long_term_care", "長照", "每月 12,000 元", 1)).toBe(12000);
    expect(amountOf("long_term_care", "失能扶助", "NTD 50,000~50,000/次", 0)).toBe(0);
    expect(amountOf("long_term_care", "長照", "20,000 元", 7)).toBe(7);
  });
  it("看不準時保留 AI 的數字", () => {
    expect(amountOf("life", "壽險", "2,250,000", 225)).toBe(225);
    expect(amountOf("life", "壽險", "身故 100 萬，生存 50 萬", 100)).toBe(100);
    expect(amountOf("medical_expense", "住院醫療", "3 單位", 0)).toBe(0);
  });
  it("金額小得不像一次金時標成不確定", () => {
    expect(run(["life", "終身保險", "新台幣 500 元", 50])[0]).toMatchObject({ uncertain: true, items: [{ amount: 0.05 }] });
  });
  it("癌症卡不收身故、手術、住院", () => {
    expect(run(["cancer", "癌症住院手術", "$3萬", 3], ["cancer", "首次罹癌", "$6萬", 6])[0].items.map((i) => i.amount)).toEqual([6]);
    expect(run(["cancer", "癌症身故保險金", "NTD 2,250,000", 225])).toEqual([]);
    expect(run(["cancer", "癌症住院醫療險", "初次罹癌 10 萬", 10])).toHaveLength(1);
  });
  it("放進壽險的癌症身故不重複計算，意外身故請使用者確認", () => {
    const general: [string, string, string, number] = ["life", "一般身故保險金", "一般身故保險金 NTD 2,250,000", 225];
    const cancer: [string, string, string, number] = ["life", "癌症身故保險金", "癌症身故保險金 NTD 2,250,000", 225];
    const onlyGeneral = run(general, cancer)[0];
    expect(onlyGeneral).toMatchObject({ uncertain: false, items: [{ name: "一般身故保險金", amount: 225 }] });
    expect(onlyGeneral.items).toHaveLength(1);
    expect(run(cancer)[0]).toMatchObject({ uncertain: true, items: [{ amount: 225 }] });
    const withAccident = run(general, ["life", "意外身故保險金", "NTD 1,000,000", 100])[0];
    expect(withAccident.uncertain).toBe(true);
    expect(withAccident.items).toHaveLength(2);
  });
  it("已包含一般身故的意外身故不重複計算", () => {
    const accident: [string, string, string, number] = ["accident_disability", "意外身故保險金", "NTD 2,250,000 顯示金額已包含一般身故之保障額度", 225];
    expect(run(["life", "一般身故保險金", "NTD 2,250,000", 225], accident).map((b) => b.id)).toEqual(["life"]);
    // 看不到一般身故那一行，先留著請使用者確認
    expect(run(accident)[0]).toMatchObject({ id: "accident_disability", uncertain: true });
    // 沒有註記就是另外一筆
    expect(run(["life", "一般身故", "100 萬", 100], ["accident_disability", "意外身故", "100 萬", 100])).toHaveLength(2);
  });
});

describe("通關密碼錯誤次數", () => {
  const guards = (realEnv as any).PASSCODE_GUARD;
  const tryAs = (ip: string, passcode: string) => {
    const req = post({ verify: true }, passcode);
    req.headers.set("CF-Connecting-IP", ip);
    return worker.fetch(req, makeEnv(undefined, { PASSCODE_GUARD: guards }));
  };

  it("錯滿次數後鎖住，密碼正確也不放行；別的來源不受影響", async () => {
    for (let i = 0; i < MAX_WRONG_PASSCODES; i++) expect((await tryAs("198.51.100.1", "wrong")).status).toBe(401);
    const locked = await tryAs("198.51.100.1", "open-sesame");
    expect(locked.status).toBe(429);
    expect(await locked.json()).toMatchObject({ code: "PASSCODE_LOCKED" });
    expect((await tryAs("198.51.100.2", "open-sesame")).status).toBe(204);
  });

  it("同時送出也只放行到上限", async () => {
    const all = await Promise.all(Array.from({ length: 50 }, () => tryAs("198.51.100.3", "wrong")));
    expect(all.filter((r) => r.status === 401)).toHaveLength(MAX_WRONG_PASSCODES);
    expect(all.filter((r) => r.status === 429)).toHaveLength(50 - MAX_WRONG_PASSCODES);
  });

  it("密碼正確不計次，整理很多張也不會被鎖", async () => {
    for (let i = 0; i < MAX_WRONG_PASSCODES * 3; i++) expect((await tryAs("198.51.100.4", "open-sesame")).status).toBe(204);
  });

  it("鎖定期間再試不會延長；時間到就解鎖並清掉紀錄", async () => {
    const stub = guards.getByName("198.51.100.5");
    for (let i = 0; i < MAX_WRONG_PASSCODES; i++) await stub.check(false);
    const until = () => runInDurableObject(stub, async (_: any, s: any) => (await s.storage.get("wrong"))?.until);
    const before = await until();
    expect(before).toBeGreaterThan(Date.now() + LOCK_MS - 5000);
    expect(await stub.check(false)).toBeGreaterThan(0);
    expect(await until()).toBe(before);
    // 時間過了但清除還沒執行，也要放行
    await runInDurableObject(stub, (_: any, s: any) => s.storage.put("wrong", { count: MAX_WRONG_PASSCODES, until: Date.now() - 1 }));
    expect(await stub.check(true)).toBe(0);
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    expect(await until()).toBeUndefined();
  });

  it("無法確認次數時不放行", async () => {
    const broken = { getByName: () => ({ check: async () => { throw new Error("quota"); } }) };
    const res = await worker.fetch(post({ verify: true }), makeEnv(undefined, { PASSCODE_GUARD: broken }));
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ code: "GUARD_UNAVAILABLE" });
  });
});

describe("helpers", () => {
  it("clientKey：IPv4 用完整位址，IPv6 只取 /64", () => {
    expect(clientKey("203.0.113.7")).toBe("203.0.113.7");
    expect(clientKey("2001:db8:1:2:3:4:5:6")).toBe("2001:db8:1:2::/64");
    expect(clientKey("2001:0DB8:1:2::9")).toBe("2001:db8:1:2::/64");
    expect(clientKey("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(clientKey(null)).toBe("unknown");
  });

  it("stripTrailingCommas 不動字串內容", () => {
    expect(stripTrailingCommas('{"a":"限額 1,000, }","b":[1,2,],}')).toBe('{"a":"限額 1,000, }","b":[1,2]}');
    expect(stripTrailingCommas('{"a":"x\\", ]",}')).toBe('{"a":"x\\", ]"}');
  });

  it("normalize：amount 不合法給 0、items 缺少給空、合併同分類、相容陣列包裝", () => {
    const n = normalize([
      { screenshot_type: "summary", blocks: [{ id: "life", items: [{ name: "壽險", raw_text: "保額看不清楚", amount: "abc" }] }] },
      { blocks: [{ id: "life", status: "uncertain", items: [{ name: "定期", amount: 100 }] }, { id: "cancer" }] },
    ]);
    expect(n).toEqual({
      screenshot_type: "summary",
      blocks: [{ id: "life", uncertain: true, items: [
        { company: "", name: "壽險", raw_text: "保額看不清楚", amount: 0 },
        { company: "", name: "定期", raw_text: "", amount: 100 },
      ] }],
    });
  });
});
