// 圖鑑狀態：記憶體裡的響應式文件是畫面唯一的來源；localStorage 只負責保存。
// 範例模式不寫入 localStorage，關掉範例就回到使用者自己的資料。

import { computed, reactive, watch } from "vue";
import { AUTO_SAVE_DELAY_MS } from "../constants/limits";
import { StorageKey } from "../constants/storage";
import { applyImport, type ImportMode, type ItemEdit, type ParsedFileResult } from "../domain/merge";
import { createSampleDocument } from "../domain/sample";
import { ImportError, parseDocument } from "../domain/schema";
import { summarize } from "../domain/status";
import { createEmptyDocument, DocumentMode, type BlockId, type CoverMapDocument } from "../types/cover";

function loadSaved(): CoverMapDocument | null {
  try {
    const raw = localStorage.getItem(StorageKey.CoverDocument);
    if (!raw) return null;
    const doc = parseDocument(JSON.parse(raw));
    return doc.mode === DocumentMode.Mine ? doc : null;
  } catch {
    return null;
  }
}

const saved = loadSaved();

const state = reactive({
  /** 使用者自己的圖鑑（可能是空的） */
  mine: saved ?? createEmptyDocument(DocumentMode.Mine),
  hasSaved: saved !== null,
  /** 正在看範例時的範例文件 */
  demo: null as CoverMapDocument | null,
  savedAt: saved ? new Date(saved.updated_at) : (null as Date | null),
  saveError: false,
  /** 剛收進圖鑑時更新的卡，圖鑑畫面讀一次就清掉 */
  recentlyUpdated: [] as BlockId[],
});

let timer: ReturnType<typeof setTimeout> | undefined;
/** 清空時換掉 state.mine 會觸發 watch，用這個旗標跳過那一次 */
let skipNextSave = false;
function persistNow() {
  clearTimeout(timer);
  timer = undefined;
  try {
    state.mine.updated_at = new Date().toISOString();
    localStorage.setItem(StorageKey.CoverDocument, JSON.stringify(state.mine));
    state.hasSaved = true;
    state.savedAt = new Date();
    state.saveError = false;
  } catch {
    state.saveError = true;
  }
}

watch(
  () => state.mine,
  () => {
    clearTimeout(timer);
    if (skipNextSave) {
      skipNextSave = false;
      return;
    }
    timer = setTimeout(persistNow, AUTO_SAVE_DELAY_MS);
  },
  { deep: true },
);

window.addEventListener("pagehide", () => {
  if (timer) persistNow();
});

export function useCoverStore() {
  const doc = computed(() => state.demo ?? state.mine);
  const isDemo = computed(() => state.demo !== null);
  const isEmpty = computed(() => doc.value.blocks.every((b) => b.items.length === 0));
  const mineIsEmpty = computed(() => state.mine.blocks.every((b) => b.items.length === 0));
  const summary = computed(() => summarize(doc.value));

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
    block(id: BlockId) {
      return doc.value.blocks.find((b) => b.id === id)!;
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
      const d = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      return {
        filename: `covermap-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`,
        text: JSON.stringify(state.mine, null, 2),
      };
    },

    clearAll() {
      clearTimeout(timer);
      timer = undefined;
      skipNextSave = true;
      state.demo = null;
      state.mine = createEmptyDocument(DocumentMode.Mine);
      localStorage.removeItem(StorageKey.CoverDocument);
      state.hasSaved = false;
      state.savedAt = null;
    },
  };
}
