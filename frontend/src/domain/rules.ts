// 再確認規則（規劃文件「待確認提示規則」A＋C）：只用既有欄位比對，提示文字是固定句型，
// 不顯示 AI 自由生成的原因。

import { BLOCK_DEFINITIONS, ScreenshotType, Unit, YUAN_PER_WAN, type CoverBlock, type PolicyItem } from "../types/cover";
import { formatItemLabel, isSameCompany } from "./policy-item";
import { formatNumber } from "./status";

/** 編號見規劃文件「待確認提示規則」；Fallback 是 AI 說不確定、但沒有命中其他規則 */
export const RuleId = {
  AmountMismatch: "R1",
  AmountUnreadable: "R2",
  NeedsConversion: "R3",
  PossibleDuplicate: "R4",
  Fallback: "C",
} as const;
export type RuleId = (typeof RuleId)[keyof typeof RuleId];

export interface RuleHit {
  rule: RuleId;
  itemId?: string;
  /** 哪一筆保單；沒有對應到單筆時不填 */
  itemLabel?: string;
  detail: string;
}

export const formatRuleHit = (hit: RuleHit) => (hit.itemLabel ? `${hit.itemLabel}：${hit.detail}` : hit.detail);

export const FALLBACK_MESSAGE = "AI 對這張卡片有些地方不太確定，請打開原始截圖看一下每一筆金額。";

interface NumberToken {
  text: string;
  value: number;
  wan: boolean;
  hasUnit: boolean;
}

// 開頭的 NTD、$、新台幣也算有寫單位；AI 偶爾會把「萬」抄成「万」
const NUM_RE = /(NTD\s*\$?|NT\s*\$|TWD|\$|新[台臺]幣)?\s*(\d[\d,]*(?:\.\d+)?)\s*([萬万])?\s*(元)?\s*([／/]\s*[日月次年])?/gi;

export function parseNumbers(raw: string): NumberToken[] {
  const out: NumberToken[] = [];
  for (const m of raw.matchAll(NUM_RE)) {
    const value = Number(m[2].replace(/,/g, ""));
    if (!Number.isFinite(value)) continue;
    out.push({
      text: m[0].trim(),
      value,
      wan: Boolean(m[3]),
      hasUnit: Boolean(m[1] || m[3] || m[4] || m[5]),
    });
  }
  return out;
}

/** 把原文數字換算成區塊單位 */
function toBlockUnit(tok: NumberToken, unit: Unit): number {
  if (unit === Unit.Wan) {
    if (tok.wan) return tok.value;
    return tok.hasUnit ? tok.value / YUAN_PER_WAN : tok.value;
  }
  return tok.wan ? tok.value * YUAN_PER_WAN : tok.value;
}

const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(Math.abs(b) * 0.01, 1e-9);

const R3_KEYWORDS = ["單位", "元/次", "元／次", "/次", "／次"];
const R3_YEARLY = ["年給付", "每年"];

/** 年給付已經由程式或 AI 除以 12，只要請使用者看一下，不用再算一次 */
const isYearlyConverted = (item: PolicyItem, nums: NumberToken[], unit: Unit) => nums.some((n) => near(toBlockUnit(n, unit) / 12, item.amount));

function r3Keyword(item: PolicyItem, unit: Unit): string | null {
  const k = R3_KEYWORDS.find((w) => item.raw_text.includes(w));
  if (k) return k;
  if (unit === Unit.YuanPerMonth) return R3_YEARLY.find((w) => item.raw_text.includes(w)) ?? null;
  return null;
}

export function itemRule(item: PolicyItem, unit: Unit): RuleHit | null {
  if (item.verified || !item.included) return null;
  const raw = item.raw_text ?? "";
  const target = { itemId: item.id, itemLabel: formatItemLabel(item) };
  const nums = parseNumbers(raw);

  if (!item.amount) {
    return { rule: RuleId.AmountUnreadable, ...target, detail: "看不出金額或單位，請自己填一下。" };
  }
  const kw = r3Keyword(item, unit);
  if (kw && R3_YEARLY.includes(kw) && isYearlyConverted(item, nums, unit)) {
    return { rule: RuleId.NeedsConversion, ...target, detail: `截圖寫的是「${kw}」，已經除以 12，算成每月 ${formatNumber(item.amount)} 元，請看一下對不對。` };
  }
  if (kw) {
    return { rule: RuleId.NeedsConversion, ...target, detail: `截圖寫的是「${kw}」，要照條款換算成 ${unit}。` };
  }
  if (nums.length > 0 && !nums.some((n) => near(toBlockUnit(n, unit), item.amount))) {
    return {
      rule: RuleId.AmountMismatch,
      ...target,
      detail: `截圖寫「${nums[0].text}」，但算成 ${formatNumber(item.amount)}，請看一下哪個才對。`,
    };
  }
  return null;
}

/** 公司、險種與金額都一樣：可能是兩張截圖拍到同一筆 */
const isSamePolicy = (a: PolicyItem, b: PolicyItem) =>
  a.name.replace(/\s/g, "") === b.name.replace(/\s/g, "") && near(a.amount, b.amount) && isSameCompany(a, b);

export function blockRules(block: CoverBlock): RuleHit[] {
  if (block.verified) return [];
  const unit = BLOCK_DEFINITIONS[block.id].unit;
  const hits: RuleHit[] = [];
  for (const item of block.items) {
    const hit = itemRule(item, unit);
    if (hit) hits.push(hit);
  }
  const included = block.items.filter((i) => i.included);
  const details = included.filter((i) => i.screenshot_type === ScreenshotType.Detail);
  for (const i of included) {
    if (i.screenshot_type !== ScreenshotType.Summary || i.verified || hits.some((h) => h.itemId === i.id)) continue;
    if (details.some((d) => isSameCompany(d, i))) {
      hits.push({ rule: RuleId.PossibleDuplicate, itemId: i.id, itemLabel: formatItemLabel(i), detail: "總覽頁和明細頁可能算了兩次，請看看要不要拿掉一筆。" });
    }
  }
  const isHit = (i: PolicyItem) => hits.some((h) => h.itemId === i.id);
  included.forEach((i, index) => {
    if (i.verified || isHit(i)) return;
    // 兩筆裡只提醒一筆：已經提醒過的不再比對，核對過的不管在前在後都算數
    if (included.some((other, otherIndex) => other !== i && !isHit(other) && (otherIndex < index || other.verified) && isSamePolicy(other, i))) {
      hits.push({ rule: RuleId.PossibleDuplicate, itemId: i.id, itemLabel: formatItemLabel(i), detail: "和另一筆一樣，可能算了兩次，請看看要不要拿掉一筆。" });
    }
  });
  if (hits.length === 0 && block.uncertain) {
    hits.push({ rule: RuleId.Fallback, detail: FALLBACK_MESSAGE });
  }
  return hits;
}
