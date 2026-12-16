// Worker 回應 → 圖鑑明細。總覽頁與明細頁重複時自動排除總覽頁那筆。

import {
  BLOCK_DEFINITIONS,
  createEmptyDocument,
  DocumentMode,
  ExcludedReason,
  ScreenshotType,
  type BlockId,
  type CoverMapDocument,
  type PolicyItem,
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

/** merge：加進現有的圖鑑；replace：整本換成這次的 */
export const ImportMode = { Merge: "merge", Replace: "replace" } as const;
export type ImportMode = (typeof ImportMode)[keyof typeof ImportMode];

let seq = 0;
export const newId = (prefix = "it") =>
  `${prefix}-${Date.now().toString(36)}-${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/**
 * 同一區塊有算進去的明細頁項目時，把還沒核對的總覽頁項目標為重複、不算進去。
 * `keep` 回傳 true 的項目（使用者自己勾選過的）不動。回傳被排除的項目。
 */
export function excludeDuplicateSummaries(items: PolicyItem[], keep: (i: PolicyItem) => boolean = () => false): PolicyItem[] {
  if (!items.some((i) => i.included && i.screenshot_type === ScreenshotType.Detail)) return [];
  const out: PolicyItem[] = [];
  for (const i of items) {
    if (i.screenshot_type === ScreenshotType.Summary && i.included && !i.verified && !keep(i)) {
      i.included = false;
      i.excluded_reason = ExcludedReason.DuplicateSummary;
      out.push(i);
    }
  }
  return out;
}

/** P-4 第 4 步對單筆的修改（勾選、公司、險種、金額、核對） */
export interface ItemEdit {
  included?: boolean;
  company?: string;
  name?: string;
  amount?: number;
  verified?: boolean;
}

function applyEdit(i: PolicyItem, e: ItemEdit) {
  if (e.company !== undefined) i.company = e.company;
  if (e.name !== undefined) i.name = e.name;
  if (e.amount !== undefined) i.amount = e.amount;
  if (e.verified) i.verified = true;
  if (e.included !== undefined) {
    i.included = e.included;
    if (e.included && i.excluded_reason) {
      i.excluded_reason = undefined;
      i.verified = true; // 使用者明確選擇「還是要算」
    }
  }
}

export interface ImportPlan {
  doc: CoverMapDocument;
  read: number;
  added: number;
  duplicates: number;
  touched: BlockId[];
  /** 這次新增的項目 id */
  newIds: string[];
  /** 這次被判定為重複而拿掉的「原本就在圖鑑裡」的項目 id（要讓使用者看得到） */
  excludedExisting: string[];
}

export function applyImport(
  base: CoverMapDocument,
  results: ParsedFileResult[],
  mode: ImportMode,
  edits: ReadonlyMap<string, ItemEdit> = new Map(),
): ImportPlan {
  // 範例資料一律整本換掉；「整本換成這次的」保留目標與筆記
  let doc: CoverMapDocument;
  if (base.mode === DocumentMode.Demo) {
    doc = createEmptyDocument(DocumentMode.Mine);
  } else {
    doc = JSON.parse(JSON.stringify(base)) as CoverMapDocument; // base 可能是 reactive proxy，不能用 structuredClone
    if (mode === ImportMode.Replace) {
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

  // 先套用使用者的修改，再判斷重複：取消勾選明細頁時，總覽頁那筆會自動回來
  for (const b of doc.blocks)
    for (const i of b.items) {
      const e = edits.get(i.id);
      if (e) applyEdit(i, e);
    }

  let duplicates = 0;
  const excludedExisting: string[] = [];
  for (const b of doc.blocks) {
    if (!touched.has(b.id)) continue; // 這次沒動到的卡不重新判斷
    for (const i of excludeDuplicateSummaries(b.items, (it) => edits.get(it.id)?.included !== undefined)) {
      if (newIds.has(i.id)) duplicates++;
      else excludedExisting.push(i.id);
    }
  }

  const added = [...newIds].filter((id) => doc.blocks.some((b) => b.items.some((i) => i.id === id && i.included))).length;
  doc.updated_at = new Date().toISOString();
  return { doc, read, added, duplicates, touched: [...touched], newIds: [...newIds], excludedExisting };
}
