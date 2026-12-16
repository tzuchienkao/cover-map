// 範例圖鑑（P-1「先看看範例」、P-2 ?demo）：公司名稱與數字都是假的，沿用精稿，另加意外失能——
// 收集 7/8（夠了 2・有點少 5・還缺 1），住院日額要再確認。

import { createEmptyDocument, DocumentMode, ExcludedReason, ScreenshotType, type BlockId, type CoverMapDocument, type PolicyItem } from "../types/cover";

type Seed = Omit<PolicyItem, "id" | "included" | "verified"> & { included?: boolean; excluded_reason?: PolicyItem["excluded_reason"] };

const SEED: Partial<Record<BlockId, { target?: number; uncertain?: boolean; items: Seed[] }>> = {
  medical_expense: {
    items: [{ company: "甲人壽", name: "實支實付醫療附約", raw_text: "住院雜費限額 30 萬元", amount: 30, source_file: "IMG_0411.jpg", screenshot_type: ScreenshotType.Detail }],
  },
  hospital_daily: {
    uncertain: true,
    items: [
      { company: "甲人壽", name: "住院醫療日額附約", raw_text: "住院日額 每日 1,000 元", amount: 1000, source_file: "IMG_0412.jpg", screenshot_type: ScreenshotType.Detail },
      { company: "乙產險", name: "健康保險", raw_text: "病房費限額 2,000元/日", amount: 1000, source_file: "IMG_0415.jpg", screenshot_type: ScreenshotType.Detail },
      { company: "甲人壽", name: "保單總覽（住院）", raw_text: "住院日額 1,000 元/日", amount: 1000, source_file: "IMG_0410.jpg", screenshot_type: ScreenshotType.Summary, included: false, excluded_reason: ExcludedReason.DuplicateSummary },
    ],
  },
  accident_medical: {
    target: 20,
    items: [{ company: "乙產險", name: "傷害醫療保險", raw_text: "傷害醫療限額 10 萬元", amount: 10, source_file: "IMG_0415.jpg", screenshot_type: ScreenshotType.Detail }],
  },
  accident_disability: {
    items: [{ company: "乙產險", name: "傷害保險", raw_text: "意外身故／失能保險金 100 萬元", amount: 100, source_file: "IMG_0415.jpg", screenshot_type: ScreenshotType.Detail }],
  },
  critical_illness: {
    items: [{ company: "甲人壽", name: "重大傷病附約", raw_text: "重大傷病保險金 30 萬元", amount: 30, source_file: "IMG_0413.jpg", screenshot_type: ScreenshotType.Detail }],
  },
  long_term_care: {
    items: [{ company: "丙人壽", name: "長期照顧保險", raw_text: "長照保險金 每月 12,000 元", amount: 12000, source_file: "IMG_0416.jpg", screenshot_type: ScreenshotType.Detail }],
  },
  life: {
    items: [
      { company: "甲人壽", name: "終身壽險", raw_text: "身故保險金 600 萬元", amount: 600, source_file: "IMG_0414.jpg", screenshot_type: ScreenshotType.Detail },
      { company: "丙人壽", name: "定期壽險", raw_text: "身故保險金 345 萬元", amount: 345, source_file: "IMG_0416.jpg", screenshot_type: ScreenshotType.Detail },
    ],
  },
};

export function createSampleDocument(): CoverMapDocument {
  const doc = createEmptyDocument(DocumentMode.Demo);
  for (const block of doc.blocks) {
    const seed = SEED[block.id];
    if (!seed) continue;
    if (seed.target) block.target = seed.target;
    block.uncertain = seed.uncertain ?? false;
    block.items = seed.items.map((s, i) => ({ ...s, id: `demo-${block.id}-${i}`, included: s.included ?? true, verified: false }));
  }
  return doc;
}
