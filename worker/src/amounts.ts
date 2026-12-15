// AI 回傳後的檢查：能從原文確定的事由程式決定，不靠 AI 換算。
import type { BlockId } from "./prompt";

export interface ParsedItem {
  company: string;
  name: string;
  raw_text: string;
  amount: number;
}
export interface ParsedBlock {
  id: BlockId;
  uncertain: boolean;
  items: ParsedItem[];
}

/** 以「元」計的分類；其餘都以「萬元」計 */
const YUAN_BLOCKS = new Set<BlockId>(["long_term_care", "hospital_daily"]);
/** 一次領一筆的分類，不到 1 萬元多半是放錯分類 */
const LUMP_SUM_BLOCKS = new Set<BlockId>(["critical_illness", "cancer", "accident_disability", "life"]);

const NUM = String.raw`(\d[\d,]*(?:\.\d+)?)\s*([萬万])?\s*(元)?`;
const CURRENCY = String.raw`(NTD\s*\$?|NT\s*\$|TWD|\$|新台幣|新臺幣)?\s*`;
const AMOUNT_RE = new RegExp(`${CURRENCY}${NUM}(?:\\s*[~～至]\\s*${CURRENCY}${NUM})?`, "gi");

const toNum = (s: string) => Number(s.replace(/,/g, ""));

/** 原文裡有寫明單位的金額，一律換成「元」；範圍取較低的數字 */
export function explicitYuan(raw: string): number[] {
  const out = new Set<number>();
  for (const m of raw.matchAll(AMOUNT_RE)) {
    const [, cur1, n1, wan1, yuan1, cur2, n2, wan2, yuan2] = m;
    if (!(cur1 || wan1 || yuan1 || cur2 || wan2 || yuan2)) continue;
    const low = toNum(n1) * (wan1 || (wan2 && !yuan1) ? 10000 : 1);
    const value = n2 ? Math.min(low, toNum(n2) * (wan2 ? 10000 : 1)) : low;
    if (Number.isFinite(value)) out.add(value);
  }
  return [...out];
}

/** 原文只有一個明確金額時，由程式換算；看不準就保留 AI 的數字，交給畫面提醒 */
export function convertAmount(id: BlockId, item: ParsedItem): number {
  const text = `${item.name} ${item.raw_text}`;
  const values = explicitYuan(item.raw_text);
  if (values.length !== 1 || /單位/.test(item.raw_text)) return item.amount;
  let yuan = values[0];

  if (id === "long_term_care") {
    // 一次金或每次給付換不成月領金額
    if (/[/／]\s*次|每次/.test(item.raw_text)) return item.amount;
    const yearly = /年給付|每年|[/／]\s*年|分期\s*[-–—一－]+\s*年/.test(text);
    const monthly = /月給付|每月|[/／]\s*月|分期\s*[-–—一－]+\s*月/.test(text);
    if (yearly === monthly) return item.amount;
    if (yearly) yuan = Math.round(yuan / 12);
  }
  return YUAN_BLOCKS.has(id) ? yuan : Number((yuan / 10000).toFixed(4));
}

const textOf = (it: ParsedItem) => `${it.name} ${it.raw_text}`;

/** 癌症卡只收確診時領的一筆錢；身故、手術、住院的金額不算 */
const notCancerLumpSum = (it: ParsedItem) =>
  /身故|手術|住院/.test(textOf(it)) && !/初次|首次|罹癌|罹患|一次/.test(textOf(it));

/** 意外／癌症身故若註明「已包含一般身故」，和壽險是同一筆錢 */
const includesGeneralDeath = (it: ParsedItem) =>
  /(意外|癌症)[^，。]*身故/.test(textOf(it)) && /包含一般身故/.test(textOf(it));

/** 只在特定原因身故時才給付的項目，不是一般身故保障 */
const specificDeath = (it: ParsedItem) => /(意外|癌症)身故/.test(textOf(it)) && !/一般身故/.test(textOf(it));

export function reviewBlocks(blocks: ParsedBlock[]): ParsedBlock[] {
  const hasGeneralDeath = blocks.some((b) => b.id === "life" && b.items.some((it) => !includesGeneralDeath(it) && !specificDeath(it)));
  return blocks
    .map((b) => {
      let uncertain = b.uncertain;
      const items = b.items
        .filter((it) => !(b.id === "cancer" && notCancerLumpSum(it)))
        .filter((it) => {
          if (!includesGeneralDeath(it)) return true;
          // 圖上看不到一般身故那一行時先留著，請使用者確認
          if (!hasGeneralDeath) uncertain = true;
          return !hasGeneralDeath;
        })
        .filter((it) => {
          if (b.id !== "life" || !specificDeath(it)) return true;
          // 癌症身故已有一般身故可看時不重複計算；意外身故可能是另一張意外險，留著請使用者確認
          if (hasGeneralDeath && /癌症身故/.test(textOf(it))) return false;
          uncertain = true;
          return true;
        })
        .map((it) => ({ ...it, amount: convertAmount(b.id, it) }));
      if (LUMP_SUM_BLOCKS.has(b.id) && items.some((it) => it.amount > 0 && it.amount < 1)) uncertain = true;
      return { ...b, uncertain, items, emptied: b.items.length > 0 && items.length === 0 };
    })
    .filter((b) => !b.emptied)
    .map(({ emptied: _, ...b }) => b);
}
