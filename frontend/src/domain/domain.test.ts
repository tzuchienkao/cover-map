import { describe, expect, it } from "vitest";
import { BLOCK_DEFINITIONS, BLOCK_IDS, createEmptyDocument, PILLAR, TIERS, type CoverBlock, type PolicyItem } from "../types/cover";
import { applyImport, type ParsedFileResult } from "./merge";
import { blockRules, FALLBACK_MESSAGE, parseNumbers } from "./rules";
import { createSampleDocument } from "./sample";
import { ImportError, parseDocument } from "./schema";
import { formatShort, levelOf, summarize, toneOf, viewBlock } from "./status";

const item = (p: Partial<PolicyItem>): PolicyItem => ({
  id: p.id ?? "i1", company: "甲人壽", name: "附約", raw_text: "", amount: 0, included: true, verified: false, ...p,
});
const block = (id: CoverBlock["id"], items: PolicyItem[], extra: Partial<CoverBlock> = {}): CoverBlock => ({
  id, target: 3000, uncertain: false, verified: false, items, note: "", ...extra,
});

describe("幣別寫在前面的金額", () => {
  const rulesFor = (raw_text: string, amount: number) => blockRules(block("life", [item({ raw_text, amount })])).map((h) => h.rule);
  it("NTD、$ 當成元換算：沒換算的會提醒，換算對的不會", () => {
    expect(rulesFor("NTD 2,250,000", 2250000)).toEqual(["R1"]);
    expect(rulesFor("NTD 2,250,000", 225)).toEqual([]);
    expect(rulesFor("$720.14萬", 720.14)).toEqual([]);
    expect(rulesFor("新台幣 1,000,000 元", 100)).toEqual([]);
  });
});

describe("卡片定義", () => {
  it("每張卡都排在版面上，編號從 1 開始不重複", () => {
    const placed = [...TIERS.flatMap((t) => t.ids), PILLAR.id];
    expect([...placed].sort()).toEqual([...BLOCK_IDS].sort());
    expect(placed.map((id) => BLOCK_DEFINITIONS[id].no).sort((a, b) => a - b)).toEqual(BLOCK_IDS.map((_, i) => i + 1));
    for (const t of TIERS) for (const id of t.ids) expect(BLOCK_DEFINITIONS[id].tier).toBe(t.tier);
  });
});

describe("status", () => {
  it("燈號與三點程度", () => {
    expect(toneOf(0, 100)).toBe("gap");
    expect(toneOf(100, 100)).toBe("ok");
    expect(toneOf(99, 100)).toBe("low");
    expect(levelOf(50, 100)).toBe(2);
    expect(levelOf(49, 100)).toBe(1);
    expect(levelOf(120, 100)).toBe(3);
  });
  it("只加總算進去的明細，差多少不為負", () => {
    const v = viewBlock(block("hospital_daily", [item({ amount: 1000 }), item({ id: "i2", amount: 500, included: false })]));
    expect(v.current).toBe(1000);
    expect(v.gap).toBe(2000);
    expect(v.pct).toBe(33);
  });
  it("還沒達標時不會顯示 100%", () => {
    expect(viewBlock(block("life", [item({ amount: 498 })], { target: 500 })).pct).toBe(99);
    expect(viewBlock(block("life", [item({ amount: 500 })], { target: 500 })).pct).toBe(100);
  });
  it("短格式", () => {
    expect(formatShort(30, "萬元")).toBe("30 萬");
    expect(formatShort(12000, "元/月")).toBe("1.2 萬/月");
    expect(formatShort(2000, "元/日")).toBe("2,000/日");
  });
  it("範例資料：7/8、2·5·1，只有住院日額要再確認", () => {
    const doc = createSampleDocument();
    expect(summarize(doc)).toMatchObject({ total: 8, collected: 7, ok: 2, low: 5, gap: 1, missingNos: [6] });
    const recheck = doc.blocks.filter((b) => blockRules(b).length > 0).map((b) => b.id);
    expect(recheck).toEqual(["hospital_daily"]);
  });
});

describe("rules", () => {
  it("解析帶單位的數字", () => {
    expect(parseNumbers("病房費限額 2,000元/日")[0]).toMatchObject({ value: 2000, hasUnit: true, wan: false });
    expect(parseNumbers("3.81 萬")[0]).toMatchObject({ value: 3.81, wan: true });
    expect(parseNumbers("NTD 2,250,000")[0]).toMatchObject({ value: 2250000, hasUnit: true, wan: false });
    expect(parseNumbers("$6万")[0]).toMatchObject({ value: 6, hasUnit: true, wan: true });
  });
  it("R1 金額不符／相符", () => {
    const hit = blockRules(block("hospital_daily", [item({ raw_text: "病房費限額 2,000元/日", amount: 1000 })]));
    expect(hit[0].rule).toBe("R1");
    expect(hit[0].detail).toContain("截圖寫「2,000元/日」，但算成 1,000");
    expect(blockRules(block("hospital_daily", [item({ raw_text: "每日 1,000 元", amount: 1000 })]))).toEqual([]);
    // 萬元區塊：50,000 元 = 5 萬
    expect(blockRules(block("accident_medical", [item({ raw_text: "50,000 元", amount: 5 })]))).toEqual([]);
  });
  it("R2 金額為 0 但原文有數字", () => {
    expect(blockRules(block("cancer", [item({ raw_text: "100 萬元", amount: 0 })]))[0].rule).toBe("R2");
  });
  it("R3 需依條款換算", () => {
    expect(blockRules(block("medical_expense", [item({ raw_text: "3 單位", amount: 35 })]))[0].rule).toBe("R3");
    expect(blockRules(block("long_term_care", [item({ raw_text: "年給付 41,600 元", amount: 3467 })]))[0].rule).toBe("R3");
  });
  it("R3 年給付已經除以 12 時，不會要使用者再換算", () => {
    const detail = (amount: number) => blockRules(block("long_term_care", [item({ raw_text: "年給付 41,600 元", amount })]))[0].detail;
    expect(detail(3467)).toContain("已經除以 12");
    expect(detail(41600)).toContain("要照條款換算");
  });
  it("R4 公司、險種、金額都一樣的兩筆，只提醒後面那筆", () => {
    const same = (id: string, p: Partial<PolicyItem> = {}) => item({ id, name: "終身壽險", raw_text: "100 萬元", amount: 100, screenshot_type: "detail", ...p });
    const flagged = (...items: PolicyItem[]) => blockRules(block("life", items)).map((h) => h.itemId);
    expect(flagged(same("a"), same("b"))).toEqual(["b"]);
    expect(flagged(same("a"), same("b", { verified: true }))).toEqual(["a"]);
    expect(flagged(same("a"), same("b", { included: false }))).toEqual([]);
    expect(flagged(same("a"), same("b", { name: "定期壽險" }))).toEqual([]);
    expect(flagged(same("a"), same("b", { amount: 200, raw_text: "200 萬元" }))).toEqual([]);
  });
  it("R4 總覽頁與明細頁同時算進去", () => {
    const hits = blockRules(block("life", [
      item({ id: "a", raw_text: "600 萬元", amount: 600, screenshot_type: "summary" }),
      item({ id: "b", raw_text: "600 萬元", amount: 600, screenshot_type: "detail" }),
    ]));
    expect(hits.map((h) => [h.rule, h.itemId])).toEqual([["R4", "a"]]);
  });
  it("核對過的明細與區塊不再提示；沒有命中時用退路 C", () => {
    expect(blockRules(block("hospital_daily", [item({ raw_text: "2,000元/日", amount: 1000, verified: true })]))).toEqual([]);
    expect(blockRules(block("hospital_daily", [item({ raw_text: "2,000元/日", amount: 1000 })], { verified: true }))).toEqual([]);
    expect(blockRules(block("hospital_daily", [], { uncertain: true }))).toEqual([{ rule: "C", detail: FALLBACK_MESSAGE }]);
  });
});

describe("merge", () => {
  const result = (name: string, type: "summary" | "detail", amount: number): ParsedFileResult => ({
    name, hash: name, response: { screenshot_type: type, blocks: [{ id: "life", uncertain: false, items: [{ company: "甲", name: "壽險", raw_text: `${amount} 萬元`, amount }] }] },
  });
  it("總覽頁與明細頁重複時排除總覽頁", () => {
    const plan = applyImport(createEmptyDocument(), [result("a.png", "summary", 600), result("b.png", "detail", 600)], "merge");
    expect(plan).toMatchObject({ read: 2, added: 1, duplicates: 1, touched: ["life"] });
    const items = plan.doc.blocks.find((b) => b.id === "life")!.items;
    expect(items.map((i) => [i.screenshot_type, i.included, i.excluded_reason])).toEqual([
      ["summary", false, "duplicate_summary"], ["detail", true, undefined],
    ]);
    expect(plan.doc.parsed_files.map((f) => f.hash)).toEqual(["a.png", "b.png"]);
  });
  it("範例資料一律整本換掉；取代模式保留目標", () => {
    expect(applyImport(createSampleDocument(), [result("a.png", "detail", 100)], "merge").doc.mode).toBe("mine");
    const base = createEmptyDocument();
    base.blocks[0].target = 99;
    base.blocks[0].items.push(item({ amount: 5 }));
    const plan = applyImport(base, [result("a.png", "detail", 100)], "replace");
    expect(plan.doc.blocks[0]).toMatchObject({ target: 99, items: [] });
    expect(base.blocks[0].items).toHaveLength(1);
  });
  it("不同公司的總覽頁與明細頁不算重複，也不用再確認", () => {
    const other = result("a.png", "summary", 300);
    other.response.blocks[0].items[0].company = "另一家人壽";
    const plan = applyImport(createEmptyDocument(), [other, result("b.png", "detail", 100)], "merge");
    expect(plan).toMatchObject({ added: 2, duplicates: 0 });
    expect(blockRules(plan.doc.blocks.find((b) => b.id === "life")!).filter((h) => h.rule === "R4")).toEqual([]);
  });
  it("取消勾選明細頁後，總覽頁那筆自動算回來", () => {
    const first = applyImport(createEmptyDocument(), [result("a.png", "summary", 600), result("b.png", "detail", 600)], "merge");
    const detailId = first.newIds[1];
    const plan = applyImport(
      createEmptyDocument(),
      [result("a.png", "summary", 600), result("b.png", "detail", 600)].map((r, i) => ({ ...r, response: { ...r.response, blocks: [{ ...r.response.blocks[0], items: [{ ...r.response.blocks[0].items[0], id: first.newIds[i] }] }] } })),
      "merge",
      new Map([[detailId, { included: false }]]),
    );
    const items = plan.doc.blocks.find((b) => b.id === "life")!.items;
    expect(items.map((i) => [i.screenshot_type, i.included])).toEqual([["summary", true], ["detail", false]]);
    expect(plan.duplicates).toBe(0);
  });
  it("原本就在圖鑑裡的總覽頁項目被排除時要回報", () => {
    const base = createEmptyDocument();
    base.blocks.find((b) => b.id === "life")!.items.push(item({ id: "old", amount: 300, screenshot_type: "summary" }));
    const plan = applyImport(base, [result("b.png", "detail", 200)], "merge");
    expect(plan.excludedExisting).toEqual(["old"]);
    expect(plan.duplicates).toBe(0);
    // 使用者在第 4 步把它勾回來，就保留
    const kept = applyImport(base, [result("b.png", "detail", 200)], "merge", new Map([["old", { included: true }]]));
    expect(kept.excludedExisting).toEqual([]);
    expect(kept.doc.blocks.find((b) => b.id === "life")!.items.find((i) => i.id === "old")!.included).toBe(true);
  });
});

describe("schema", () => {
  it("拒絕不是 CoverMap 的檔案與較新版本", () => {
    expect(() => parseDocument({ foo: 1 })).toThrow(ImportError);
    expect(() => parseDocument({ series: "mapfolio", module: "01-cover", version: "9.0", blocks: [] })).toThrow(ImportError);
  });
  it("只有 7 張卡的舊備份：補一張空的意外失能，其他資料不變", () => {
    const old = createSampleDocument();
    old.mode = "mine";
    old.blocks = old.blocks.filter((b) => b.id !== "accident_disability");
    old.blocks[0].target = 88;
    old.blocks[0].note = "明年到期";
    const doc = parseDocument(JSON.parse(JSON.stringify(old)));
    expect(doc.blocks.find((b) => b.id === "accident_disability")).toMatchObject({ target: 200, items: [], uncertain: false });
    expect(JSON.parse(JSON.stringify(doc.blocks.filter((b) => b.id !== "accident_disability")))).toEqual(JSON.parse(JSON.stringify(old.blocks)));
  });
  it("轉換 v1 格式", () => {
    const doc = parseDocument({
      series: "mapfolio", module: "01-cover", version: "1.0", parsed_hashes: ["h1"],
      blocks: [{ id: "hospital_daily", target: 2500, current_value: 9, status: "uncertain", source_type: "ai_estimated", gap_summary: "x",
        items: [{ id: "x", company: "甲", name: "日額", raw_text: "1,000 元", amount: "1000", included: true }] }],
    });
    const b = doc.blocks.find((x) => x.id === "hospital_daily")!;
    expect(b).toMatchObject({ target: 2500, uncertain: true, verified: false });
    expect(b.items[0]).toMatchObject({ amount: 1000, verified: false });
    expect(doc.blocks).toHaveLength(8);
    expect(doc.parsed_files).toEqual([{ name: "", hash: "h1" }]);
  });
});
