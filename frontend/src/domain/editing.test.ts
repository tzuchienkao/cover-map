import { describe, expect, it } from "vitest";
import { useAmountDrafts } from "../composables/amount-drafts";
import { createEmptyBlock, type PolicyItem } from "../types/cover";
import { formatDate, formatDateTime, formatMonthDay } from "../utils/date";
import { parseAmount } from "./amount";
import { createCardViewModel, formatCardNumber } from "./card-view-model";
import { convertUnit, formatItemLabel, isSameCompany, setItemIncluded } from "./policy-item";
import { formatRuleHit, itemRule } from "./rules";

const item = (p: Partial<PolicyItem> = {}): PolicyItem => ({
  id: "i1", company: "甲人壽", name: "附約", raw_text: "", amount: 0, included: true, verified: false, ...p,
});

describe("parseAmount", () => {
  it("接受千分位、空白與全形數字，空白當 0", () => {
    expect(parseAmount("1,000")).toBe(1000);
    expect(parseAmount(" 3.5 ")).toBe(3.5);
    expect(parseAmount("１，２００．５")).toBe(1200.5);
    expect(parseAmount("")).toBe(0);
  });
  it("看不懂的格式回傳 null", () => {
    for (const text of ["3.5.0", "abc", "-1", "1萬"]) expect(parseAmount(text)).toBeNull();
  });
});

describe("金額草稿", () => {
  it("輸入中保留原文字，離開欄位才重新排版", () => {
    const drafts = useAmountDrafts();
    expect(drafts.getText("a", 1000)).toBe("1,000");
    expect(drafts.update("a", "2000", 1000)).toBe(2000);
    expect(drafts.getText("a", 2000)).toBe("2000");
    expect(drafts.commit("a")).toBe(true);
    expect(drafts.getText("a", 2000)).toBe("2,000");
  });
  it("格式錯誤時不能離開，文字留著", () => {
    const drafts = useAmountDrafts();
    expect(drafts.update("a", "abc", 5)).toBe(5);
    expect(drafts.isInvalid("a")).toBe(true);
    expect(drafts.commit("a")).toBe(false);
    expect(drafts.getText("a", 5)).toBe("abc");
  });
  it("打 1.2.3：金額回到輸入前的數字，不會留下 1.2；改對後照常套用", () => {
    const drafts = useAmountDrafts();
    let amount = 10;
    const type = (text: string) => (amount = drafts.update("a", text, amount));
    type("1.2");
    expect(amount).toBe(1.2);
    type("1.2.");
    type("1.2.3");
    expect(amount).toBe(10);
    type("12");
    expect(amount).toBe(12);
    expect(drafts.commit("a")).toBe(true);
    type("x");
    expect(amount).toBe(12);
  });
  it("改用建議值時，看不懂的文字一起清掉", () => {
    const drafts = useAmountDrafts();
    drafts.update("a", "abc", 5);
    drafts.reset("a");
    expect(drafts.isInvalid("a")).toBe(false);
    expect(drafts.getText("a", 20)).toBe("20");
  });
});

describe("保單明細", () => {
  it("換到單位不同的卡片時換算金額", () => {
    expect(convertUnit(2000, "元/日", "萬元")).toBe(0.2);
    expect(convertUnit(1.5, "萬元", "元/月")).toBe(15000);
    expect(convertUnit(2000, "元/日", "元/月")).toBe(2000);
  });
  it.each([
    ["甲人壽", "甲人壽保險股份有限公司", true],
    ["乙產險", "乙產物保險", true],
    ["臺甲人壽", "台甲人壽", true],
    ["甲人壽", "甲產險", false],
    ["甲人壽", "乙人壽", false],
    ["", "乙人壽", true],
    ["保險存摺", "乙人壽", true],
  ])("是不是同一家公司：%s／%s → %s", (a, b, same) => {
    expect(isSameCompany({ company: a }, { company: b })).toBe(same);
    expect(isSameCompany({ company: b }, { company: a })).toBe(same);
  });
  it("看不出金額時，還沒收集的卡片也標再確認", () => {
    const block = createEmptyBlock("long_term_care");
    expect(createCardViewModel(block).recheck).toBe(false);
    block.items.push(item({ raw_text: "一次金 50 萬元" }));
    expect(createCardViewModel(block)).toMatchObject({ tone: "gap", recheck: true });
    block.items = [item({ raw_text: "終身保障" })];
    expect(createCardViewModel(block).recheck).toBe(true);
  });
  it("把自動排除的勾回來，就算核對過；一般勾選不會", () => {
    const excluded = item({ included: false, excluded_reason: "duplicate_summary" });
    setItemIncluded(excluded, true);
    expect(excluded).toMatchObject({ included: true, verified: true, excluded_reason: undefined });
    const plain = item({ included: false });
    setItemIncluded(plain, true);
    expect(plain.verified).toBe(false);
  });
  it("沒有公司名稱時只顯示險種", () => {
    expect(formatItemLabel(item())).toBe("甲人壽 · 附約");
    expect(formatItemLabel(item({ company: "" }))).toBe("附約");
  });
  it("名稱裡有全形冒號時，再確認說明仍然完整", () => {
    const hit = itemRule(item({ name: "附約：甲型", raw_text: "看不出 5" }), "萬元")!;
    expect(hit.detail).toBe("看不出金額或單位，請自己填一下。");
    expect(formatRuleHit(hit)).toBe("甲人壽 · 附約：甲型：看不出金額或單位，請自己填一下。");
  });
});

describe("卡片資料", () => {
  it("空的區塊沒有金額，也不用再確認", () => {
    const block = { ...createEmptyBlock("cancer"), uncertain: true };
    expect(createCardViewModel(block)).toMatchObject({ label: "No.06", tone: "gap", level: 0, value: undefined, recheck: false });
  });
  it("有金額的區塊", () => {
    const block = { ...createEmptyBlock("medical_expense"), items: [item({ amount: 30 })] };
    expect(createCardViewModel(block)).toMatchObject({ title: "醫療實支", tone: "ok", level: 3, value: "30 萬", recheck: false });
    expect(formatCardNumber("life")).toBe("No.08");
  });
});

it("日期格式", () => {
  const date = new Date(2026, 0, 5, 9, 7);
  expect([formatDate(date), formatDateTime(date), formatMonthDay(date)]).toEqual(["2026-01-05", "2026-01-05 09:07", "01-05"]);
});
