// 圖鑑狀態：記憶體裡的響應式文件是畫面唯一的來源；localStorage 只負責保存。
// 範例模式不寫入 localStorage，關掉範例就回到使用者自己的資料。

import { computed, reactive, toRaw, watch } from "vue";
import { AUTO_SAVE_DELAY_MS } from "../constants/limits";
import { StorageKey } from "../constants/storage";
import { applyImport, type ImportMode, type ItemEdit, type ParsedFileResult } from "../domain/merge";
import { convertUnit, setItemIncluded } from "../domain/policy-item";
import { itemRule } from "../domain/rules";
import { createSampleDocument } from "../domain/sample";
import { ImportError, parseDocument } from "../domain/schema";
import { summarize } from "../domain/status";
import { BLOCK_DEFINITIONS, createEmptyDocument, DocumentMode, findBlock, type BlockId, type CoverBlock, type CoverMapDocument, type PolicyItem } from "../types/cover";
import { formatDate } from "../utils/date";

function readSavedText(): string | null {
  try {
    return localStorage.getItem(StorageKey.CoverDocument);
  } catch {
    return null;
  }
}

function parseSaved(raw: string | null): CoverMapDocument | null {
  if (!raw) return null;
  try {
    const doc = parseDocument(JSON.parse(raw));
    return doc.mode === DocumentMode.Mine ? doc : null;
  } catch {
    return null;
  }
}

/** 這個分頁最後一次讀到或寫入的內容；和 localStorage 不同，就是別的分頁改過 */
let knownText = readSavedText();
const saved = parseSaved(knownText);

const state = reactive({
  /** 使用者自己的圖鑑（可能是空的） */
  mine: saved ?? createEmptyDocument(DocumentMode.Mine),
  hasSaved: saved !== null,
  /** 正在看範例時的範例文件 */
  demo: null as CoverMapDocument | null,
  savedAt: saved ? new Date(saved.updated_at) : (null as Date | null),
  saveError: false,
  /** 正在編輯，但別的分頁已經存了更新的內容：停止存檔，關掉編輯時換成最新的 */
  isOutdated: false,
  /** 剛收進圖鑑時更新的卡，圖鑑畫面讀一次就清掉 */
  recentlyUpdated: [] as BlockId[],
});

let timer: ReturnType<typeof setTimeout> | undefined;
/** 清空時換掉 state.mine 會觸發 watch，用這個旗標跳過那一次 */
let skipNextSave = false;
/** 正在編輯自己的圖鑑（範例不存檔，不受別的分頁影響） */
let isEditing = false;

function persistNow() {
  clearTimeout(timer);
  timer = undefined;
  try {
    // 用 toRaw 避開響應式：直接寫 state.mine 會觸發下面的 watch，變成存檔後又排一次存檔
    toRaw(state.mine).updated_at = new Date().toISOString();
    const text = JSON.stringify(state.mine);
    localStorage.setItem(StorageKey.CoverDocument, text);
    knownText = text;
    state.hasSaved = true;
    state.savedAt = new Date();
    state.saveError = false;
  } catch {
    state.saveError = true;
  }
}

/** 換掉自己的圖鑑，但不存檔 */
function replaceWithoutSaving(doc: CoverMapDocument | null) {
  clearTimeout(timer);
  timer = undefined;
  skipNextSave = true;
  state.mine = doc ?? createEmptyDocument(DocumentMode.Mine);
  state.hasSaved = doc !== null;
  state.saveError = false;
  state.savedAt = doc && new Date(doc.updated_at);
}

function loadLatest() {
  knownText = readSavedText();
  state.isOutdated = false;
  replaceWithoutSaving(parseSaved(knownText));
}

/** 別的分頁改過時回傳 true。編輯中先不換，免得打到一半的內容不見 */
function syncFromOtherTabs(): boolean {
  if (readSavedText() === knownText) return false;
  if (isEditing) state.isOutdated = true;
  else loadLatest();
  return true;
}

/** 自動存檔：先確認別的分頁沒有改過，才不會蓋掉 */
function autoSave() {
  timer = undefined;
  if (!syncFromOtherTabs()) persistNow();
}

watch(
  () => state.mine,
  () => {
    clearTimeout(timer);
    if (skipNextSave) {
      skipNextSave = false;
      return;
    }
    timer = setTimeout(autoSave, AUTO_SAVE_DELAY_MS);
  },
  { deep: true },
);

window.addEventListener("pagehide", () => {
  if (timer) autoSave();
});
// 其他分頁存檔時會收到 storage；從瀏覽器的上一頁快取回來時收不到，所以再檢查一次
window.addEventListener("storage", syncFromOtherTabs);
window.addEventListener("pageshow", syncFromOtherTabs);

export function useCoverStore() {
  const doc = computed(() => state.demo ?? state.mine);
  const isDemo = computed(() => state.demo !== null);
  const isEmpty = computed(() => doc.value.blocks.every((b) => b.items.length === 0));
  const mineIsEmpty = computed(() => state.mine.blocks.every((b) => b.items.length === 0));
  const summary = computed(() => summarize(doc.value));

  /** 目前看的圖鑑（範例或自己的）裡的區塊與明細 */
  const block = (id: BlockId) => findBlock(doc.value.blocks, id);
  const item = (blockId: BlockId, itemId: string) => block(blockId).items.find((i) => i.id === itemId);

  return {
    state,
    doc,
    isDemo,
    isEmpty,
    mineIsEmpty,
    summary,

    enterDemo() {
      if (!state.demo) state.demo = createSampleDocument();
    },
    leaveDemo() {
      state.demo = null;
    },
    takeRecentlyUpdated(): BlockId[] {
      const ids = state.recentlyUpdated;
      state.recentlyUpdated = [];
      return ids;
    },
    block,

    // ---------- 編輯（P-3）：改的是目前看的圖鑑 ----------
    startEditing() {
      isEditing = state.demo === null;
    },
    /** 關掉編輯：馬上存檔；別的分頁改過就換成最新的 */
    finishEditing() {
      isEditing = false;
      if (state.isOutdated) loadLatest();
      else if (timer) autoSave();
    },
    /** 打開編輯時先記下來，取消時用 restoreBlocks 還原 */
    snapshotBlocks: () => JSON.stringify(doc.value.blocks),
    restoreBlocks(snapshot: string) {
      for (const saved of JSON.parse(snapshot) as CoverBlock[]) Object.assign(block(saved.id), saved);
    },
    editItem(blockId: BlockId, itemId: string, patch: Partial<Pick<PolicyItem, "company" | "name" | "amount" | "verified">>) {
      const target = item(blockId, itemId);
      if (target) Object.assign(target, patch);
    },
    setItemIncluded(blockId: BlockId, itemId: string, included: boolean) {
      const target = item(blockId, itemId);
      if (target) setItemIncluded(target, included);
    },
    addItem(blockId: BlockId, newItem: PolicyItem) {
      block(blockId).items.push(newItem);
    },
    removeItem(blockId: BlockId, itemId: string) {
      const target = block(blockId);
      target.items = target.items.filter((i) => i.id !== itemId);
    },
    /** 移到別張卡片。單位相同就視為核對過；單位不同會換算金額，並重新檢查要不要再確認。回傳移過去的那筆 */
    moveItem(fromId: BlockId, itemId: string, toId: BlockId): PolicyItem | undefined {
      const moving = item(fromId, itemId);
      if (!moving || fromId === toId) return;
      const [from, to] = [BLOCK_DEFINITIONS[fromId].unit, BLOCK_DEFINITIONS[toId].unit];
      const moved: PolicyItem = { ...moving, amount: convertUnit(moving.amount, from, to), verified: from === to };
      if (itemRule(moved, to)) block(toId).verified = false; // 整張確認過的卡片也要重新提示
      this.removeItem(fromId, itemId);
      this.addItem(toId, moved);
      return moved;
    },
    /** 「我看過了，沒問題」 */
    confirmBlock(id: BlockId) {
      const target = block(id);
      target.verified = true;
      for (const i of target.items) i.verified = true;
    },
    setTarget(id: BlockId, target: number) {
      block(id).target = target;
    },
    resetTarget(id: BlockId) {
      block(id).target = BLOCK_DEFINITIONS[id].defaultTarget;
    },
    setNote(id: BlockId, note: string) {
      block(id).note = note;
    },

    /** 一律改使用者自己的圖鑑，看範例時也是（P-5） */
    resetAllTargets() {
      for (const b of state.mine.blocks) b.target = BLOCK_DEFINITIONS[b.id].defaultTarget;
    },

    /** 收進圖鑑（P-4 第 5 步）：寫入預覽時算好的文件 */
    commitImport(next: CoverMapDocument, touched: BlockId[] = []) {
      state.recentlyUpdated = touched;
      state.demo = null;
      state.mine = { ...next, mode: DocumentMode.Mine };
      persistNow();
    },
    /** 一律以使用者自己的圖鑑為基礎（看範例時也是），範例不會被收進去 */
    previewImport(results: ParsedFileResult[], mode: ImportMode, edits?: ReadonlyMap<string, ItemEdit>) {
      return applyImport(state.mine, results, mode, edits);
    },
    knownHashes() {
      return new Set(state.mine.parsed_files.map((f) => f.hash));
    },

    /** 從備份還原：先 parse 給預覽，確認後 replaceWith */
    parseBackup(text: string): CoverMapDocument {
      try {
        return parseDocument(JSON.parse(text));
      } catch (e) {
        if (e instanceof ImportError) throw e;
        throw new ImportError("讀不懂這個檔案，請確認是 CoverMap 下載的備份檔");
      }
    },
    replaceWith(next: CoverMapDocument) {
      state.demo = null;
      state.mine = { ...next, mode: DocumentMode.Mine };
      persistNow();
    },

    exportJson(): { filename: string; text: string } {
      return {
        filename: `covermap-${formatDate(new Date())}.json`,
        text: JSON.stringify(state.mine, null, 2),
      };
    },

    clearAll() {
      state.demo = null;
      localStorage.removeItem(StorageKey.CoverDocument);
      knownText = null;
      replaceWithoutSaving(null);
    },
  };
}
