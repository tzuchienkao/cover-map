// Worker 回應 → 圖鑑明細。總覽頁與明細頁重複時自動排除總覽頁那筆。

import {
  BLOCK_DEFINITIONS,
  createEmptyDocument,
  type BlockId,
  type CoverMapDocument,
  type PolicyItem,
  type ScreenshotType,
} from "../types/cover";

export interface ParsedItem {
  /** 前端預先指定，讓預覽與寫入時是同一筆 */
  id?: string;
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

export interface ParseResponse {
  screenshot_type: ScreenshotType;
  blocks: ParsedBlock[];
}

export interface ParsedFileResult {
  name: string;
  hash: string;
  response: ParseResponse;
}

export type ImportMode = "merge" | "replace";

let seq = 0;
export const newId = (prefix = "it") =>
  `${prefix}-${Date.now().toString(36)}-${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** 同一區塊有明細頁項目時，把還沒核對的總覽頁項目標為重複、不算進去 */
export function excludeDuplicateSummaries(items: PolicyItem[]): number {
  if (!items.some((i) => i.included && i.screenshot_type === "detail")) return 0;
  let n = 0;
  for (const i of items) {
    if (i.screenshot_type === "summary" && i.included && !i.verified) {
      i.included = false;
      i.excluded_reason = "duplicate_summary";
      n++;
    }
  }
  return n;
}

export interface ImportPlan {
  doc: CoverMapDocument;
  read: number;
  added: number;
  duplicates: number;
  touched: BlockId[];
}

export function applyImport(base: CoverMapDocument, results: ParsedFileResult[], mode: ImportMode): ImportPlan {
  // 範例資料一律整本換掉；「整本換成這次的」保留目標與筆記
  let doc: CoverMapDocument;
  if (base.mode === "demo") {
    doc = createEmptyDocument("mine");
  } else {
    doc = JSON.parse(JSON.stringify(base)) as CoverMapDocument; // base 可能是 reactive proxy，不能用 structuredClone
    if (mode === "replace") {
      for (const b of doc.blocks) {
        b.items = [];
        b.uncertain = false;
        b.verified = false;
      }
      doc.parsed_files = [];
    }
  }

  const newIds = new Set<string>();
  const touched = new Set<BlockId>();
  let read = 0;

  for (const r of results) {
    for (const pb of r.response.blocks) {
      const block = doc.blocks.find((b) => b.id === pb.id);
      if (!block || !BLOCK_DEFINITIONS[pb.id]) continue;
      if (pb.uncertain) block.uncertain = true;
      for (const it of pb.items) {
        const item: PolicyItem = {
          id: it.id ?? newId(),
          company: it.company ?? "",
          name: it.name ?? "",
          raw_text: it.raw_text ?? "",
          amount: Number.isFinite(it.amount) ? it.amount : 0,
          included: true,
          verified: false,
          source_file: r.name,
          screenshot_type: r.response.screenshot_type,
        };
        block.items.push(item);
        newIds.add(item.id);
        read++;
      }
      if (pb.items.length || pb.uncertain) {
        block.verified = false;
        touched.add(pb.id);
      }
    }
    if (!doc.parsed_files.some((f) => f.hash === r.hash)) doc.parsed_files.push({ name: r.name, hash: r.hash });
  }

  let duplicates = 0;
  for (const b of doc.blocks) {
    const before = b.items.filter((i) => newIds.has(i.id) && i.included).length;
    excludeDuplicateSummaries(b.items);
    const after = b.items.filter((i) => newIds.has(i.id) && i.included).length;
    duplicates += before - after;
  }

  doc.updated_at = new Date().toISOString();
  return { doc, read, added: read - duplicates, duplicates, touched: [...touched] };
}
