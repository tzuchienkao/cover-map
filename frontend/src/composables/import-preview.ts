// 加入保單第 4、5 步：預覽收進圖鑑後的樣子，並記下使用者的修改。按「收進圖鑑」前不會動到存檔。
import { computed, reactive, ref, type Ref } from "vue";
import { createCardViewModel } from "../domain/card-view-model";
import { ImportMode, type ItemEdit, type ParsedFileResult } from "../domain/merge";
import { blockRules } from "../domain/rules";
import { summarize, Tone, viewBlock } from "../domain/status";
import { useCoverStore } from "../stores/cover";
import { BLOCK_DEFINITIONS, createEmptyDocument, findBlock, type BlockId, type CoverMapDocument, type PolicyItem } from "../types/cover";
import { useAmountDrafts } from "./amount-drafts";

export type ImportPreview = ReturnType<typeof useImportPreview>;
/** 一張會更新的卡片：前後對照與這次相關的明細 */
export type CardChange = ImportPreview["cardChanges"][number];

type TextEdit = Pick<ItemEdit, "company" | "name">;

const countRecheck = (doc: CoverMapDocument) => doc.blocks.filter((block) => createCardViewModel(block).recheck).length;

/** @param isConfirming 是否在第 5 步；只有這一步依「整本換成這次的」比較 */
export function useImportPreview(results: Ref<ParsedFileResult[]>, isConfirming: Ref<boolean>) {
  const store = useCoverStore();
  const mode = ref<ImportMode>(ImportMode.Merge);
  // 看範例時也以使用者自己的圖鑑為基礎，範例不會被收進去，也不會蓋掉自己的資料
  const canChooseMode = computed(() => !store.mineIsEmpty.value);
  const effectiveMode = computed(() => (canChooseMode.value ? mode.value : ImportMode.Merge));

  // ---------- 使用者的修改 ----------
  // 勾選與金額：每次重算預覽時先套上，再判斷重複
  const itemEdits = reactive(new Map<string, ItemEdit>());
  // 公司、險種名稱不影響加總，另外記；收進圖鑑時才套上，打字時不必重算整份預覽
  const textEdits = new Map<string, TextEdit>();
  const drafts = useAmountDrafts();

  // ---------- 預覽 ----------
  const plan = computed(() => store.previewImport(results.value, effectiveMode.value, itemEdits));
  const newItemIds = computed(() => new Set(plan.value.newIds));
  const excludedCount = computed(() => plan.value.duplicates + plan.value.excludedExisting.length);
  // 原本就在圖鑑裡、這次被判定重複（或使用者改過）的項目也要列出來
  const listedItemIds = computed(() => new Set([...newItemIds.value, ...plan.value.excludedExisting, ...itemEdits.keys()]));

  const beforeDocument = computed<CoverMapDocument>(() =>
    isConfirming.value && effectiveMode.value === ImportMode.Replace ? createEmptyDocument() : store.state.mine,
  );
  const cardChanges = computed(() =>
    plan.value.touched.map((id) => {
      const definition = BLOCK_DEFINITIONS[id];
      const after = viewBlock(findBlock(plan.value.doc.blocks, id));
      const hits = new Map(blockRules(after.block).map((hit) => [hit.itemId, hit]));
      return {
        id,
        definition,
        before: viewBlock(findBlock(beforeDocument.value.blocks, id)),
        after,
        items: after.block.items
          .filter((item) => listedItemIds.value.has(item.id))
          .map((item) => ({ item, ruleHit: hits.get(item.id) ?? null, isExisting: !newItemIds.value.has(item.id) })),
      };
    }),
  );
  const recheckItemCount = computed(() => cardChanges.value.flatMap((change) => change.items).filter((row) => row.ruleHit).length);

  const beforeSummary = computed(() => summarize(beforeDocument.value));
  const afterSummary = computed(() => summarize(plan.value.doc));
  const toneCounts = computed(() =>
    [Tone.Ok, Tone.Low, Tone.Gap].map((tone) => ({ tone, before: beforeSummary.value[tone], after: afterSummary.value[tone] })),
  );
  const recheckCounts = computed(() => ({ before: countRecheck(beforeDocument.value), after: countRecheck(plan.value.doc) }));
  const updatedCards = computed(() => plan.value.touched.map((id) => createCardViewModel(findBlock(plan.value.doc.blocks, id))));

  // ---------- 卡片的展開與收合 ----------
  const openCardIds = reactive(new Set<BlockId>());
  const invalidCardIds = computed(() =>
    cardChanges.value.filter((change) => change.items.some(({ item }) => drafts.isInvalid(item.id))).map((change) => change.id),
  );

  function editItem(id: string, patch: ItemEdit) {
    itemEdits.set(id, { ...itemEdits.get(id), ...patch });
  }

  return reactive({
    mode,
    canChooseMode,
    setMode(value: ImportMode) {
      mode.value = value;
    },

    drafts,
    editItem,
    editText(id: string, patch: TextEdit) {
      textEdits.set(id, { ...textEdits.get(id), ...patch });
    },
    getText: (item: PolicyItem, field: keyof TextEdit) => textEdits.get(item.id)?.[field] ?? item[field],

    plan,
    excludedCount,
    cardChanges,
    recheckItemCount,
    beforeSummary,
    afterSummary,
    toneCounts,
    recheckCounts,
    updatedCards,

    isCardOpen: (id: BlockId) => openCardIds.has(id),
    toggleCard(id: BlockId) {
      if (!openCardIds.delete(id)) openCardIds.add(id);
    },
    /** 進到第 4 步時決定哪幾張先展開（第一張和要再確認的）；之後改好金額也不會自己收起來 */
    openDefaultCards() {
      openCardIds.clear();
      cardChanges.value.forEach((change, index) => {
        if (index === 0 || change.items.some((row) => row.ruleHit)) openCardIds.add(change.id);
      });
    },

    hasInvalidAmount: computed(() => invalidCardIds.value.length > 0),
    /** 展開有金額看不懂的卡片，讓使用者看得到要改哪裡 */
    openInvalidCards() {
      for (const id of invalidCardIds.value) openCardIds.add(id);
    },

    /** 收進圖鑑：套上文字修改後存檔 */
    save() {
      const doc: CoverMapDocument = JSON.parse(JSON.stringify(plan.value.doc));
      for (const block of doc.blocks) for (const item of block.items) Object.assign(item, textEdits.get(item.id));
      store.commitImport(doc, plan.value.touched);
    },
  });
}
