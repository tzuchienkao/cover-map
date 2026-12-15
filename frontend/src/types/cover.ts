// CoverMap 資料模型。存檔只存「事實」（明細、目標、可信度旗標），
// 加總、燈號、差多少等衍生值一律由 src/domain/status.ts 即時計算。

export type BlockId =
  | "medical_expense"
  | "hospital_daily"
  | "accident_medical"
  | "accident_disability"
  | "critical_illness"
  | "cancer"
  | "long_term_care"
  | "life";

export type ScreenshotType = "summary" | "detail";
export type DocMode = "demo" | "mine";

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
  /** 系統自動不算進去的原因（目前只有總覽頁與明細頁重複） */
  excluded_reason?: "duplicate_summary";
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

export interface CoverMapDocument {
  series: "mapfolio";
  module: "01-cover";
  version: string;
  mode: DocMode;
  updated_at: string;
  blocks: CoverBlock[];
  parsed_files: ParsedFile[];
}

export const DOC_VERSION = "2.0";

export type Tier = "top" | "mid" | "base" | "side";

export interface BlockDefinition {
  no: number;
  label: string;
  desc: string;
  unit: "萬元" | "元/月" | "元/日";
  defaultTarget: number;
  tier: Tier;
  icon: string;
}

/** 卡片編號依位置：底層 1–4、中層 5–6、頂層 7、責任支柱 8。只用來顯示，不存進資料 */
export const BLOCK_DEFINITIONS: Record<BlockId, BlockDefinition> = {
  medical_expense: { no: 1, label: "醫療實支", desc: "住院花費能報多少", unit: "萬元", defaultTarget: 30, tier: "base", icon: "medical" },
  hospital_daily: { no: 2, label: "住院日額", desc: "住院一天能領多少", unit: "元/日", defaultTarget: 3000, tier: "base", icon: "bed" },
  accident_medical: { no: 3, label: "意外實支", desc: "受傷看病能報多少", unit: "萬元", defaultTarget: 10, tier: "base", icon: "bandage" },
  accident_disability: { no: 4, label: "意外失能", desc: "受傷失能領一筆錢", unit: "萬元", defaultTarget: 200, tier: "base", icon: "wheelchair" },
  critical_illness: { no: 5, label: "重大傷病", desc: "確診重病領一筆錢", unit: "萬元", defaultTarget: 100, tier: "mid", icon: "heart" },
  cancer: { no: 6, label: "癌症一次金", desc: "確診癌症領一筆錢", unit: "萬元", defaultTarget: 100, tier: "mid", icon: "spark" },
  long_term_care: { no: 7, label: "失能長照", desc: "要人照顧時每月領多少", unit: "元/月", defaultTarget: 30000, tier: "top", icon: "care" },
  life: { no: 8, label: "壽險", desc: "留給家人的保障", unit: "萬元", defaultTarget: 500, tier: "side", icon: "home" },
};

export const BLOCK_IDS = Object.keys(BLOCK_DEFINITIONS) as BlockId[];

export const TIERS: { tier: Exclude<Tier, "side">; name: string; ids: BlockId[] }[] = [
  { tier: "top", name: "需要人照顧時", ids: ["long_term_care"] },
  { tier: "mid", name: "生大病時", ids: ["critical_illness", "cancer"] },
  { tier: "base", name: "看病或受傷時", ids: ["medical_expense", "hospital_daily", "accident_medical", "accident_disability"] },
];
export const PILLAR = { name: "留給家人的", id: "life" as BlockId };

export const tierName = (id: BlockId) =>
  id === PILLAR.id ? PILLAR.name : TIERS.find((t) => t.ids.includes(id))!.name;

export function createEmptyBlock(id: BlockId): CoverBlock {
  return { id, target: BLOCK_DEFINITIONS[id].defaultTarget, uncertain: false, verified: false, items: [], note: "" };
}

export function createEmptyDocument(mode: DocMode = "mine"): CoverMapDocument {
  return {
    series: "mapfolio",
    module: "01-cover",
    version: DOC_VERSION,
    mode,
    updated_at: new Date().toISOString(),
    blocks: BLOCK_IDS.map(createEmptyBlock),
    parsed_files: [],
  };
}
