// 讀檔／匯入：驗證格式，並把舊版（v1，有 current_value 等欄位）轉成新格式。

import {
  BLOCK_DEFINITIONS,
  BLOCK_IDS,
  DOC_MODULE,
  DOC_SERIES,
  DOC_VERSION,
  DocumentMode,
  ExcludedReason,
  ScreenshotType,
  createEmptyBlock,
  type BlockId,
  type CoverBlock,
  type CoverMapDocument,
  type PolicyItem,
} from "../types/cover";
import { newId } from "./merge";

export class ImportError extends Error {}

const str = (v: unknown) => (typeof v === "string" ? v : "");
const num = (v: unknown) => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
};

function toItem(raw: any): PolicyItem {
  const st = raw?.screenshot_type;
  return {
    id: str(raw?.id) || newId(),
    company: str(raw?.company),
    name: str(raw?.name),
    raw_text: str(raw?.raw_text),
    amount: num(raw?.amount),
    included: raw?.included !== false,
    verified: raw?.verified === true,
    manual: raw?.manual === true || undefined,
    source_file: str(raw?.source_file) || undefined,
    screenshot_type: st === ScreenshotType.Summary || st === ScreenshotType.Detail ? st : undefined,
    excluded_reason: raw?.excluded_reason === ExcludedReason.DuplicateSummary ? ExcludedReason.DuplicateSummary : undefined,
  };
}

function toBlock(id: BlockId, raw: any): CoverBlock {
  const block = createEmptyBlock(id);
  if (!raw) return block;
  const target = num(raw.target);
  block.target = target > 0 ? target : BLOCK_DEFINITIONS[id].defaultTarget;
  // v1：status "uncertain" 與 source_type "user_verified"
  block.uncertain = raw.uncertain === true || raw.status === "uncertain";
  block.verified = raw.verified === true || raw.source_type === "user_verified";
  block.items = Array.isArray(raw.items) ? raw.items.map(toItem) : [];
  block.note = str(raw.note);
  return block;
}

/** 把任意 JSON 轉成 CoverMapDocument；不是 CoverMap 的檔案會丟 ImportError */
export function parseDocument(raw: unknown): CoverMapDocument {
  const r = raw as any;
  if (!r || typeof r !== "object") throw new ImportError("這不是 CoverMap 的備份檔");
  if (r.series !== DOC_SERIES || r.module !== DOC_MODULE) throw new ImportError("這不是 CoverMap 的備份檔");
  if (!Array.isArray(r.blocks)) throw new ImportError("備份檔裡沒有圖鑑資料");
  const major = Number(String(r.version ?? "1").split(".")[0]);
  if (major > Number(DOC_VERSION.split(".")[0])) throw new ImportError("這個備份檔是較新版本做的，請先更新頁面");

  const byId = new Map<string, any>(r.blocks.map((b: any) => [b?.id, b]));
  return {
    series: DOC_SERIES,
    module: DOC_MODULE,
    version: DOC_VERSION,
    mode: r.mode === DocumentMode.Demo ? DocumentMode.Demo : DocumentMode.Mine,
    updated_at: str(r.updated_at) || new Date().toISOString(),
    blocks: BLOCK_IDS.map((id) => toBlock(id, byId.get(id))),
    parsed_files: Array.isArray(r.parsed_files)
      ? r.parsed_files.filter((f: any) => typeof f?.hash === "string").map((f: any) => ({ name: str(f.name), hash: f.hash }))
      : Array.isArray(r.parsed_hashes)
        ? r.parsed_hashes.filter((h: unknown) => typeof h === "string").map((h: string) => ({ name: "", hash: h }))
        : [],
  };
}
