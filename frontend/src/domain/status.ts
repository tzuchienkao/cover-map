import { BLOCK_DEFINITIONS, Unit, YUAN_PER_WAN, type CoverBlock, type CoverMapDocument, type PolicyItem } from "../types/cover";

/** 燈號：夠了、有點少、還缺 */
export const Tone = { Ok: "ok", Low: "low", Gap: "gap" } as const;
export type Tone = (typeof Tone)[keyof typeof Tone];

export const TONE_WORD: Readonly<Record<Tone, string>> = { [Tone.Ok]: "夠了", [Tone.Low]: "有點少", [Tone.Gap]: "還缺" };

/** 總額只由「算進去」的明細加總（OQ3），四捨五入到小數兩位 */
export function sumIncluded(items: PolicyItem[]): number {
  const sum = items.filter((i) => i.included).reduce((acc, i) => acc + (Number(i.amount) || 0), 0);
  return Math.round(sum * 100) / 100;
}

export function toneOf(current: number, target: number): Tone {
  if (current <= 0) return Tone.Gap;
  return current >= target ? Tone.Ok : Tone.Low;
}

/** 三點程度：夠了 3 點；有點少 ≥50% 2 點、未滿 1 點；還缺 0 點 */
export function levelOf(current: number, target: number): 0 | 1 | 2 | 3 {
  const t = toneOf(current, target);
  if (t === Tone.Gap) return 0;
  if (t === Tone.Ok) return 3;
  return target > 0 && current / target >= 0.5 ? 2 : 1;
}

/** 這張卡是否還要再確認：AI 標記或任一筆命中規則，且使用者還沒按「我看過了」 */
export function needsRecheck(block: CoverBlock, ruleHits: number): boolean {
  if (block.verified) return false;
  return block.uncertain || ruleHits > 0;
}

export interface BlockView {
  block: CoverBlock;
  current: number;
  tone: Tone;
  level: 0 | 1 | 2 | 3;
  gap: number;
  pct: number;
}

export function viewBlock(block: CoverBlock): BlockView {
  const current = sumIncluded(block.items);
  const target = block.target > 0 ? block.target : BLOCK_DEFINITIONS[block.id].defaultTarget;
  return {
    block,
    current,
    tone: toneOf(current, target),
    level: levelOf(current, target),
    gap: Math.max(0, Math.round((target - current) * 100) / 100),
    pct: target > 0 ? Math.round((current / target) * 100) : 0,
  };
}

export function summarize(doc: CoverMapDocument) {
  const views = doc.blocks.map(viewBlock);
  const count = (t: Tone) => views.filter((v) => v.tone === t).length;
  return {
    total: views.length,
    collected: views.filter((v) => v.tone !== Tone.Gap).length,
    ok: count(Tone.Ok),
    low: count(Tone.Low),
    gap: count(Tone.Gap),
    missingNos: views.filter((v) => v.tone === Tone.Gap).map((v) => BLOCK_DEFINITIONS[v.block.id].no),
  };
}

const nf = new Intl.NumberFormat("zh-TW", { maximumFractionDigits: 2 });
export const fmt = (n: number) => nf.format(n);

/** 卡片上的短格式：30 萬、1.2 萬/月、2,000/日 */
export function formatShort(value: number, unit: Unit): string {
  if (unit === Unit.Wan) return `${fmt(value)} 萬`;
  const per = unit === Unit.YuanPerMonth ? "月" : "日";
  if (value >= YUAN_PER_WAN) return `${fmt(Math.round(value / (YUAN_PER_WAN / 10)) / 10)} 萬/${per}`;
  return `${fmt(value)}/${per}`;
}
