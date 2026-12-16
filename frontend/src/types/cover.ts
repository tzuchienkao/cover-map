// CoverMap 資料模型。存檔只存「事實」（明細、目標、可信度旗標），
// 加總、燈號、差多少等衍生值一律由 src/domain/status.ts 即時計算。

import type { IconName } from "../components/icons";

export type BlockId =
  | "medical_expense"
  | "hospital_daily"
  | "accident_medical"
  | "accident_disability"
  | "critical_illness"
  | "cancer"
  | "long_term_care"
  | "life";

// 以下列舉的字串值會存進 localStorage 與備份檔，不能改
/** summary：總覽頁；detail：明細頁 */
export const ScreenshotType = { Summary: "summary", Detail: "detail" } as const;
export type ScreenshotType = (typeof ScreenshotType)[keyof typeof ScreenshotType];

/** demo：範例；mine：使用者自己的圖鑑 */
export const DocumentMode = { Demo: "demo", Mine: "mine" } as const;
export type DocumentMode = (typeof DocumentMode)[keyof typeof DocumentMode];

/** 系統自動不算進去的原因（目前只有總覽頁與明細頁重複） */
export const ExcludedReason = { DuplicateSummary: "duplicate_summary" } as const;
export type ExcludedReason = (typeof ExcludedReason)[keyof typeof ExcludedReason];

export const Unit = { Wan: "萬元", YuanPerMonth: "元/月", YuanPerDay: "元/日" } as const;
export type Unit = (typeof Unit)[keyof typeof Unit];
/** 1 萬元 = 10,000 元 */
export const YUAN_PER_WAN = 10000;

export interface PolicyItem {
  id: string;
  company: string;
  name: string;
  raw_text: string;
  amount: number;
  included: boolean;
  /** 使用者改過金額或按過「我看過了」 */
  verified: boolean;
  /** 手動新增的明細，不是 AI 讀的 */
  manual?: boolean;
  source_file?: string;
  screenshot_type?: ScreenshotType;
  excluded_reason?: ExcludedReason;
}

export interface CoverBlock {
  id: BlockId;
  target: number;
  /** AI 對這張卡不太確定 */
  uncertain: boolean;
  /** 使用者按了「我看過了，沒問題」 */
  verified: boolean;
  items: PolicyItem[];
  note: string;
}

export interface ParsedFile {
  name: string;
  hash: string;
}

export const DOC_SERIES = "mapfolio";
export const DOC_MODULE = "01-cover";
export const DOC_VERSION = "2.0";

export interface CoverMapDocument {
  series: typeof DOC_SERIES;
  module: typeof DOC_MODULE;
  version: string;
  mode: DocumentMode;
  updated_at: string;
  blocks: CoverBlock[];
  parsed_files: ParsedFile[];
}

/** 金字塔的層：頂、中、底，side 是右側的責任支柱 */
export const PyramidTier = { Top: "top", Mid: "mid", Base: "base", Side: "side" } as const;
export type PyramidTier = (typeof PyramidTier)[keyof typeof PyramidTier];

export interface BlockDefinition {
  readonly no: number;
  readonly label: string;
  readonly desc: string;
  readonly unit: Unit;
  readonly defaultTarget: number;
  readonly tier: PyramidTier;
  readonly icon: IconName;
}

/** 卡片編號依位置：底層 1–4、中層 5–6、頂層 7、責任支柱 8。只用來顯示，不存進資料 */
export const BLOCK_DEFINITIONS: Readonly<Record<BlockId, BlockDefinition>> = {
  medical_expense: { no: 1, label: "醫療實支", desc: "住院花費能報多少", unit: Unit.Wan, defaultTarget: 30, tier: PyramidTier.Base, icon: "medical" },
  hospital_daily: { no: 2, label: "住院日額", desc: "住院一天能領多少", unit: Unit.YuanPerDay, defaultTarget: 3000, tier: PyramidTier.Base, icon: "bed" },
  accident_medical: { no: 3, label: "意外實支", desc: "受傷看病能報多少", unit: Unit.Wan, defaultTarget: 10, tier: PyramidTier.Base, icon: "bandage" },
  accident_disability: { no: 4, label: "意外失能", desc: "受傷失能領一筆錢", unit: Unit.Wan, defaultTarget: 200, tier: PyramidTier.Base, icon: "wheelchair" },
  critical_illness: { no: 5, label: "重大傷病", desc: "確診重病領一筆錢", unit: Unit.Wan, defaultTarget: 100, tier: PyramidTier.Mid, icon: "heart" },
  cancer: { no: 6, label: "癌症一次金", desc: "確診癌症領一筆錢", unit: Unit.Wan, defaultTarget: 100, tier: PyramidTier.Mid, icon: "spark" },
  long_term_care: { no: 7, label: "失能長照", desc: "要人照顧時每月領多少", unit: Unit.YuanPerMonth, defaultTarget: 30000, tier: PyramidTier.Top, icon: "care" },
  life: { no: 8, label: "壽險", desc: "留給家人的保障", unit: Unit.Wan, defaultTarget: 500, tier: PyramidTier.Side, icon: "home" },
};

export const BLOCK_IDS = Object.keys(BLOCK_DEFINITIONS) as readonly BlockId[];

export const TIERS: readonly { readonly tier: Exclude<PyramidTier, typeof PyramidTier.Side>; readonly name: string; readonly ids: readonly BlockId[] }[] = [
  { tier: PyramidTier.Top, name: "需要人照顧時", ids: ["long_term_care"] },
  { tier: PyramidTier.Mid, name: "生大病時", ids: ["critical_illness", "cancer"] },
  { tier: PyramidTier.Base, name: "看病或受傷時", ids: ["medical_expense", "hospital_daily", "accident_medical", "accident_disability"] },
];
export const PILLAR = { name: "留給家人的", id: "life" } as const satisfies { name: string; id: BlockId };

export const tierName = (id: BlockId) =>
  id === PILLAR.id ? PILLAR.name : TIERS.find((t) => t.ids.includes(id))!.name;

/** 文件讀進來時一定會補齊 8 個區塊（見 domain/schema.ts），所以找得到 */
export const findBlock = (blocks: readonly CoverBlock[], id: BlockId) => blocks.find((b) => b.id === id)!;

export function createEmptyBlock(id: BlockId): CoverBlock {
  return { id, target: BLOCK_DEFINITIONS[id].defaultTarget, uncertain: false, verified: false, items: [], note: "" };
}

export function createEmptyDocument(mode: DocumentMode = DocumentMode.Mine): CoverMapDocument {
  return {
    series: DOC_SERIES,
    module: DOC_MODULE,
    version: DOC_VERSION,
    mode,
    updated_at: new Date().toISOString(),
    blocks: BLOCK_IDS.map(createEmptyBlock),
    parsed_files: [],
  };
}
