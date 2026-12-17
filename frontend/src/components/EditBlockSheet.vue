<script setup lang="ts">
// P-3 原地編輯：改動即時反映在圖鑑上（OQ7），按「取消」還原成打開時的樣子。
// 總額唯讀，只由算進去的明細加總（OQ3）；改某筆金額 → 該筆標為已核對並重跑規則。
import { computed, nextTick, onBeforeUnmount, reactive, ref } from "vue";
import { track } from "../analytics";
import { useAmountDrafts } from "../composables/amount-drafts";
import { AMOUNT_ERROR, parseAmount } from "../domain/amount";
import { formatCardNumber } from "../domain/card-view-model";
import { newId } from "../domain/merge";
import { formatItemLabel } from "../domain/policy-item";
import { blockRules, formatRuleHit, RuleId } from "../domain/rules";
import { formatNumber, TONE_WORD, viewBlock } from "../domain/status";
import { useCoverStore } from "../stores/cover";
import { BLOCK_DEFINITIONS, BLOCK_IDS, findBlock, tierName, Unit, type BlockId, type CoverBlock, type PolicyItem } from "../types/cover";
import { focusFirstInvalid, getInputValue, isChecked } from "../utils/dom";
import { TONE_STYLES } from "./card-styles";
import AmountError from "./AmountError.vue";
import AmountInput from "./AmountInput.vue";
import MfIcon from "./MfIcon.vue";
import ModalPanel from "./ModalPanel.vue";
import PrimaryButton from "./PrimaryButton.vue";
import StampBadge from "./StampBadge.vue";

const props = defineProps<{ blockId: BlockId }>();
const emit = defineEmits<{ close: [] }>();

const store = useCoverStore();
const block = computed(() => store.block(props.blockId));
const def = BLOCK_DEFINITIONS[props.blockId];
// 記下整本圖鑑：移到別張卡片的明細也要能還原
const snapshot = store.snapshotBlocks();

// 編輯中別的分頁存了檔：這裡停止存檔，關掉時換成最新的內容
store.startEditing();
onBeforeUnmount(store.finishEditing);
const isOutdated = computed(() => store.state.isOutdated);

const view = computed(() => viewBlock(block.value));
const hits = computed(() => blockRules(block.value));
const itemHits = computed(() => new Map(hits.value.filter((h) => h.itemId).map((h) => [h.itemId!, h])));
const recheck = computed(() => hits.value.length > 0);
const fallbackOnly = computed(() => hits.value.length === 1 && hits.value[0].rule === RuleId.Fallback);

const toneStyle = computed(() => TONE_STYLES[view.value.tone]);

const sumLabel = { [Unit.YuanPerDay]: "現在一天能領", [Unit.YuanPerMonth]: "現在每月能領", [Unit.Wan]: "現在能領" }[def.unit];
const includedCount = computed(() => block.value.items.filter((i) => i.included).length);

const drafts = useAmountDrafts();
const TARGET_KEY = "target";

function onTargetCommit() {
  if (block.value.target <= 0) store.resetTarget(props.blockId);
}
function useDefaultTarget() {
  drafts.reset(TARGET_KEY);
  store.resetTarget(props.blockId);
}
const hasInvalidAmount = computed(() => [TARGET_KEY, ...block.value.items.map((i) => i.id)].some(drafts.isInvalid));

const manual = reactive({ company: "", name: "", raw: "", amount: "" });
const manualOpen = ref(block.value.items.length === 0);
/** 按過「存好了」但還沒填完，把缺的欄位標出來 */
const manualChecked = ref(false);
const hasManual = computed(() => Object.values(manual).some((text) => text.trim() !== ""));
const isNameMissing = computed(() => manual.name.trim() === "");
const isManualAmountInvalid = computed(() => parseAmount(manual.amount) === null);
const isManualAmountMissing = computed(() => parseAmount(manual.amount) === 0);
const canAdd = computed(() => !isNameMissing.value && !isManualAmountInvalid.value && !isManualAmountMissing.value);
/** 「加入」不能按的原因 */
const manualHint = computed(() => {
  if (!hasManual.value || canAdd.value) return "";
  if (isManualAmountInvalid.value) return `金額${AMOUNT_ERROR}`;
  const missing = [isNameMissing.value && "險種名稱", isManualAmountMissing.value && "大於 0 的金額"].filter(Boolean).join("和");
  return `還要填${missing}，才能加入${manualChecked.value ? "；不加這筆的話，請把欄位清空" : ""}`;
});
const isManualNameError = computed(() => manualChecked.value && hasManual.value && isNameMissing.value);
const isManualAmountError = computed(() => isManualAmountInvalid.value || (manualChecked.value && hasManual.value && isManualAmountMissing.value));
function addManual() {
  if (!canAdd.value) return;
  store.addItem(props.blockId, {
    id: newId("manual"),
    company: manual.company.trim(),
    name: manual.name.trim(),
    raw_text: manual.raw.trim(),
    amount: parseAmount(manual.amount) ?? 0,
    included: true,
    verified: true,
    manual: true,
  });
  Object.assign(manual, { company: "", name: "", raw: "", amount: "" });
  manualChecked.value = false;
}

/** 剛移到單位不同的卡片時，說明金額怎麼換算 */
const moveNote = ref("");
function moveItem(item: PolicyItem, toId: BlockId) {
  const amount = item.amount;
  const to = BLOCK_DEFINITIONS[toId];
  const moved = store.moveItem(props.blockId, item.id, toId);
  if (!moved) return;
  moveNote.value =
    `「${formatItemLabel(moved)}」改放到${to.label}了` +
    (moved.amount === amount ? "。" : `，金額從 ${formatNumber(amount)} ${def.unit}換算成 ${formatNumber(moved.amount)} ${to.unit}，存檔後請打開那張卡片看一下。`);
}

function cancel() {
  store.restoreBlocks(snapshot);
  emit("close");
}
async function save() {
  if (hasInvalidAmount.value) return focusFirstInvalid();
  // 填好但沒按「加入」的也一起存；還沒填完就先留在這裡
  addManual();
  if (hasManual.value) {
    manualChecked.value = true;
    manualOpen.value = true;
    await nextTick();
    return focusFirstInvalid();
  }
  // 只送「有沒有改」；自己的圖鑑不送是哪一張卡
  const changed = store.snapshotBlocks() !== snapshot;
  if (store.isDemo.value) track("demo_edit_save", { card_id: props.blockId, changed });
  else {
    const originalIds = new Set(findBlock(JSON.parse(snapshot) as CoverBlock[], props.blockId).items.map((i) => i.id));
    track("own_edit_save", { changed, manual_add: block.value.items.some((i) => i.manual && !originalIds.has(i.id)) });
  }
  emit("close");
}
</script>

<template>
  <ModalPanel
    layout="sheet"
    aria-labelledby="sheet-title"
    class="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-[28px] bg-surface shadow-overlay sm:max-h-[88vh] sm:max-w-3xl sm:rounded-[28px]"
    @close="cancel"
  >
    <div class="flex justify-center pt-2.5 transition-colors duration-300 sm:hidden" :class="toneStyle.band" aria-hidden="true"><span class="h-1.5 w-10 rounded-full bg-line-strong" /></div>

    <!-- 標題列：沿用卡牌樣子 -->
    <header class="relative flex items-center gap-4 px-5 pb-4 pt-3 transition-colors duration-300 sm:px-6 sm:pt-5" :class="toneStyle.band">
      <span class="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-surface shadow-card" :class="toneStyle.text" aria-hidden="true">
        <MfIcon :name="def.icon" cls="h-7 w-7" />
      </span>
      <div class="min-w-0 flex-1">
        <div class="text-caption font-semibold" :class="toneStyle.text"><span class="tabular-nums">{{ formatCardNumber(blockId) }}</span> · {{ tierName(blockId) }}</div>
        <div class="mt-0.5 flex flex-wrap items-center gap-2">
          <h2 id="sheet-title" class="text-xl font-bold text-ink">{{ def.label }}</h2>
          <StampBadge :color="view.tone" size="small" class="-rotate-6">{{ TONE_WORD[view.tone] }}</StampBadge>
          <span v-if="recheck" class="rounded-full border border-dashed border-src-uncertain bg-surface px-2 py-0.5 text-xs font-medium text-ink-muted">? 再確認</span>
          <span v-else-if="block.verified" class="rounded-full bg-surface px-2 py-0.5 text-xs font-semibold text-src-verified">✓ 確認過</span>
        </div>
        <p class="mt-0.5 text-xs text-ink-muted">{{ def.desc }} · 單位：{{ def.unit }}</p>
      </div>
      <button type="button" aria-label="關閉並還原" class="-mr-1 self-start rounded-full p-2 text-ink-subtle transition duration-200 ease-standard hover:bg-surface hover:text-ink focus-visible:outline-2 focus-visible:outline-module-500" @click="cancel">
        <MfIcon name="close" cls="h-5 w-5" />
      </button>
    </header>

    <div class="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6" :class="isOutdated && 'opacity-50'" :inert="isOutdated">
      <!-- EditSummary -->
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div class="rounded-[20px] bg-canvas p-3.5">
          <div class="text-xs text-ink-subtle">{{ sumLabel }} <span class="text-caption">（自動加總）</span></div>
          <div class="mt-1 flex items-baseline gap-1">
            <span class="text-number-md font-bold tabular-nums text-ink">{{ formatNumber(view.current) }}</span>
            <span class="text-xs text-ink-subtle">{{ def.unit }}</span>
          </div>
          <div class="mt-0.5 text-caption text-ink-subtle">{{ includedCount }} 筆算進去 · {{ block.items.length - includedCount }} 筆沒算</div>
        </div>
        <div class="rounded-[20px] border border-line p-3.5">
          <label for="target" class="text-xs text-ink-subtle">希望至少能領</label>
          <div
            class="mt-1 flex items-center gap-1.5 rounded-control border bg-surface px-2.5 py-1.5 focus-within:ring-2"
            :class="drafts.isInvalid(TARGET_KEY) ? 'border-gap focus-within:ring-gap-line' : 'border-line-strong focus-within:border-module-500 focus-within:ring-module-100'"
          >
            <AmountInput
              id="target"
              :amount="block.target"
              :drafts="drafts"
              :draft-key="TARGET_KEY"
              class="w-full min-w-0 bg-transparent text-lg font-bold text-ink"
              @update="store.setTarget(blockId, $event)"
              @commit="onTargetCommit"
            />
            <span class="shrink-0 text-xs text-ink-subtle">{{ def.unit }}</span>
          </div>
          <AmountError :drafts="drafts" :draft-key="TARGET_KEY" class="mt-1" />
          <button v-if="block.target !== def.defaultTarget" type="button" class="mt-1 text-caption font-semibold text-module-700 hover:underline" @click="useDefaultTarget">用建議值 {{ formatNumber(def.defaultTarget) }}</button>
        </div>
        <div class="col-span-2 rounded-[20px] bg-canvas p-3.5 sm:col-span-1">
          <div class="text-xs text-ink-subtle">還差多少</div>
          <div class="mt-1 text-number-md font-bold tabular-nums" :class="toneStyle.text">{{ view.gap > 0 ? formatNumber(view.gap) : "已經夠了" }}</div>
          <div class="mt-1 flex items-center gap-2">
            <div class="h-1.5 flex-1 overflow-hidden rounded-full bg-line"><div class="h-full rounded-full transition-all duration-300 ease-standard" :class="toneStyle.fill" :style="{ width: `${Math.min(view.pct, 100)}%` }" /></div>
            <span class="text-xs font-semibold tabular-nums text-ink-muted">{{ view.pct }}%</span>
          </div>
        </div>
      </div>

      <!-- UncertainNote（規則 A＋退路 C） -->
      <div v-if="recheck" class="flex flex-col gap-3 rounded-[20px] border-2 border-dashed border-src-uncertain bg-surface p-4 sm:flex-row sm:items-center">
        <div class="flex flex-1 items-start gap-3">
          <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-canvas text-sm font-bold text-ink-muted" aria-hidden="true">?</span>
          <div class="min-w-0 text-sm text-ink-muted">
            <template v-if="fallbackOnly">
              <b class="text-ink">這張卡片要再確認一下</b>
              <p class="mt-1">{{ formatRuleHit(hits[0]) }}</p>
            </template>
            <template v-else>
              <b class="text-ink">有 {{ hits.length }} 筆要再確認一下</b>
              <ul class="mt-1 space-y-0.5">
                <li v-for="h in hits" :key="h.itemId">{{ formatRuleHit(h) }}</li>
              </ul>
              <p class="mt-1.5 text-caption text-ink-subtle">我們比對了截圖上的文字和金額，請打開你的原始截圖看一下。</p>
            </template>
          </div>
        </div>
        <button type="button" class="shrink-0 rounded-full border border-module-300 bg-module-50 px-4 py-2 text-sm font-semibold text-module-700 transition duration-200 ease-standard hover:bg-module-100" @click="store.confirmBlock(blockId)">我看過了，沒問題</button>
      </div>

      <!-- 明細 -->
      <div>
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h3 class="text-sm font-bold text-ink">這張卡片裡的保單 <span class="font-medium text-ink-subtle">（{{ block.items.length }}）</span></h3>
          <span class="text-caption text-ink-subtle">沒勾的不會算進去</span>
        </div>

        <div v-if="block.items.length" class="mt-2 overflow-hidden rounded-[20px] border border-line">
          <div class="hidden grid-cols-[24px_minmax(0,1fr)_112px_120px_150px] gap-3 border-b border-line bg-canvas px-4 py-2 text-caption font-semibold text-ink-subtle md:grid">
            <span>算</span><span>保單 ／ 截圖上的文字</span><span class="text-right">金額</span><span>來自</span><span>放在哪張卡片</span>
          </div>

          <div
            v-for="item in block.items"
            :key="item.id"
            class="mf-state grid grid-cols-[24px_minmax(0,1fr)] gap-x-3 gap-y-2 border-b border-l-4 border-line px-4 py-3 last:border-b-0 md:grid-cols-[24px_minmax(0,1fr)_112px_120px_150px] md:items-center"
            :class="[itemHits.has(item.id) ? 'border-l-src-uncertain' : 'border-l-transparent', item.included ? 'bg-surface' : 'bg-canvas']"
          >
            <input type="checkbox" :checked="item.included" :aria-label="`${formatItemLabel(item)} 算進去`" class="mt-0.5 h-4 w-4 accent-cover-600 md:mt-0" @change="store.setItemIncluded(blockId, item.id, isChecked($event))" />
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-1.5">
                <input
                  :value="item.company"
                  type="text"
                  placeholder="保險公司"
                  aria-label="保險公司"
                  class="mf-state w-28 min-w-0 rounded-control border border-line px-2 py-1 text-sm font-semibold line-through outline-none hover:border-line-strong focus:border-module-500 focus:ring-2 focus:ring-module-100"
                  :class="item.included ? 'text-ink decoration-transparent' : 'text-ink-subtle decoration-ink-subtle'"
                  @input="store.editItem(blockId, item.id, { company: getInputValue($event) })"
                />
                <input
                  :value="item.name"
                  type="text"
                  placeholder="險種名稱"
                  aria-label="險種名稱"
                  class="mf-state min-w-0 flex-1 basis-40 rounded-control border border-line px-2 py-1 text-sm font-semibold line-through outline-none hover:border-line-strong focus:border-module-500 focus:ring-2 focus:ring-module-100"
                  :class="item.included ? 'text-ink decoration-transparent' : 'text-ink-subtle decoration-ink-subtle'"
                  @input="store.editItem(blockId, item.id, { name: getInputValue($event) })"
                />
                <template v-if="item.included">
                  <span v-if="itemHits.has(item.id)" class="rounded-md border border-dashed border-src-uncertain px-1.5 py-px text-caption font-medium text-ink-muted no-underline">? 再確認</span>
                  <span v-else-if="item.manual" class="rounded-md bg-module-50 px-1.5 py-px text-caption font-semibold text-src-verified">自己加的</span>
                  <span v-else-if="item.verified" class="rounded-md bg-module-50 px-1.5 py-px text-caption font-semibold text-src-verified">✓ 確認過</span>
                  <span v-else class="rounded-md bg-slate-100 px-1.5 py-px text-caption font-medium text-src-ai">✦ AI 讀的</span>
                </template>
              </div>
              <div v-if="!item.included && item.excluded_reason" class="mt-0.5 text-xs text-ink-subtle">
                沒算進去：和明細頁重複了 · <button type="button" class="font-semibold text-module-700 hover:underline" @click="store.setItemIncluded(blockId, item.id, true)">還是要算</button>
              </div>
              <div v-else-if="item.raw_text" class="mt-0.5 text-xs text-ink-subtle">
                截圖寫：「{{ item.raw_text }}」<template v-if="itemHits.get(item.id)?.rule === RuleId.AmountMismatch"> → AI 算成 {{ formatNumber(item.amount) }}</template>
              </div>
              <AmountError :drafts="drafts" :draft-key="item.id" class="mt-0.5 font-semibold">金額</AmountError>
              <div v-if="item.source_file" class="mt-0.5 text-caption text-ink-subtle md:hidden">📄 {{ item.source_file }}</div>
              <button v-if="item.manual" type="button" class="mt-0.5 text-caption font-semibold text-gap-text hover:underline" @click="store.removeItem(blockId, item.id)">刪掉這筆</button>
            </div>
            <div class="col-start-2 grid grid-cols-2 gap-2 md:col-start-auto md:contents">
              <AmountInput
                :amount="item.amount"
                :drafts="drafts"
                :draft-key="item.id"
                :aria-label="`${formatItemLabel(item)} 金額（${def.unit}）`"
                class="w-full rounded-control border px-2.5 py-1.5 text-right text-sm focus:ring-2"
                :class="[
                  drafts.isInvalid(item.id) ? 'border-gap text-gap-text focus:ring-gap-line' : 'focus:border-module-500 focus:ring-module-100',
                  !drafts.isInvalid(item.id) && (item.included ? 'border-line-strong font-semibold text-ink' : 'border-line text-ink-subtle'),
                ]"
                @update="store.editItem(blockId, item.id, { amount: $event })"
                @commit="store.editItem(blockId, item.id, { verified: true })"
              />
              <span class="hidden break-all text-xs leading-snug text-ink-subtle md:block">{{ item.source_file ? `📄 ${item.source_file}` : "自己輸入" }}</span>
              <select
                :aria-label="`${formatItemLabel(item)} 放在哪張卡片`"
                :value="blockId"
                class="w-full rounded-control border border-line-strong bg-surface px-2 py-1.5 text-xs text-ink-muted outline-none focus:border-module-500 focus:ring-2 focus:ring-module-100"
                @change="moveItem(item, getInputValue($event) as BlockId)"
              >
                <option v-for="id in BLOCK_IDS" :key="id" :value="id">{{ id === blockId ? `${BLOCK_DEFINITIONS[id].label}（這張）` : `改放：${BLOCK_DEFINITIONS[id].label}` }}</option>
              </select>
            </div>
          </div>
        </div>
        <p v-else class="mt-2 rounded-[20px] border border-dashed border-line-strong px-4 py-5 text-center text-sm text-ink-subtle">這張卡片還沒有保單。可以用「加入保單」讓 AI 整理，或在下面自己加一筆。</p>
        <p v-if="moveNote" role="status" class="mt-2 rounded-2xl bg-cover-50 px-3 py-2.5 text-caption text-module-700">{{ moveNote }}</p>
        <p v-if="block.items.some((i) => i.source_file)" class="mt-2 text-caption text-ink-subtle">我們只記下截圖檔名，不會保存截圖；要對照時請打開你裝置上的原圖。</p>
      </div>

      <!-- ManualItemForm -->
      <details class="group rounded-[20px] border border-dashed border-line-strong" :open="manualOpen" @toggle="manualOpen = ($event.target as HTMLDetailsElement).open">
        <summary class="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-semibold text-module-700">
          <svg viewBox="0 0 20 20" class="h-4 w-4 transition group-open:rotate-45" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M10 4v12M4 10h12" /></svg>
          自己加一筆
        </summary>
        <p class="px-4 pb-3 text-caption text-ink-muted">這裡只放商業保險，勞保、健保、車險、火險先不用填。</p>
        <form class="grid grid-cols-1 gap-2 px-4 pb-4 sm:grid-cols-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.4fr)_112px_auto]" @submit.prevent="addManual">
          <input v-model="manual.company" type="text" placeholder="保險公司" aria-label="保險公司" class="w-full min-w-0 rounded-control border border-line-strong px-2.5 py-1.5 text-sm outline-none focus:border-module-500" />
          <input
            v-model="manual.name"
            type="text"
            placeholder="險種名稱"
            aria-label="險種名稱"
            :aria-invalid="isManualNameError"
            :aria-describedby="manualHint ? 'manual-hint' : undefined"
            class="w-full min-w-0 rounded-control border px-2.5 py-1.5 text-sm outline-none"
            :class="isManualNameError ? 'border-gap' : 'border-line-strong focus:border-module-500'"
          />
          <input v-model="manual.raw" type="text" placeholder="截圖上的文字（選填）" aria-label="截圖上的文字" class="sm:col-span-2 md:col-span-1 w-full min-w-0 rounded-control border border-line-strong px-2.5 py-1.5 text-sm outline-none focus:border-module-500" />
          <input
            v-model="manual.amount"
            type="text"
            inputmode="decimal"
            :placeholder="`金額（${def.unit}）`"
            :aria-label="`金額（${def.unit}）`"
            :aria-invalid="isManualAmountError"
            :aria-describedby="manualHint ? 'manual-hint' : undefined"
            class="w-full min-w-0 rounded-control border px-2.5 py-1.5 text-right text-sm tabular-nums outline-none"
            :class="isManualAmountError ? 'border-gap text-gap-text' : 'border-line-strong focus:border-module-500'"
          />
          <PrimaryButton type="submit" flat :disabled="!canAdd" class="whitespace-nowrap px-4 py-1.5">加入</PrimaryButton>
          <p v-if="manualHint" id="manual-hint" class="col-span-full text-caption" :class="isManualAmountError || isManualNameError ? 'font-semibold text-gap-text' : 'text-ink-muted'">{{ manualHint }}</p>
        </form>
      </details>

      <div>
        <label for="note" class="text-xs font-semibold text-ink-muted">小筆記 <span class="font-normal text-ink-subtle">（選填）</span></label>
        <textarea id="note" :value="block.note" rows="2" @input="store.setNote(blockId, getInputValue($event))" placeholder="例如：乙產險明年到期，考慮轉換" class="mt-1 w-full resize-none rounded-control border border-line-strong px-3 py-2 text-sm outline-none focus:border-module-500 focus:ring-2 focus:ring-module-100" />
      </div>
    </div>

    <footer v-if="isOutdated" role="alert" class="flex flex-wrap items-center gap-3 border-t border-line bg-surface px-5 py-3 sm:px-6">
      <p class="min-w-0 flex-1 basis-60 text-sm text-ink-muted"><b class="text-ink">另一個分頁剛剛改過圖鑑</b>，這裡先停止存檔，免得蓋掉那邊的內容。載入最新的之後再改。</p>
      <PrimaryButton class="w-full px-6 py-2.5 sm:w-auto" @click="emit('close')">載入最新的</PrimaryButton>
    </footer>
    <footer v-else class="flex items-center gap-3 border-t border-line bg-surface px-5 py-3 sm:px-6">
      <span class="hidden flex-1 text-caption text-ink-subtle sm:block">改了會馬上反映在圖鑑上；按「取消」就還原</span>
      <button type="button" class="flex-1 rounded-full border border-line-strong px-4 py-2.5 text-sm font-semibold text-ink-muted hover:bg-canvas sm:flex-none" @click="cancel">取消</button>
      <PrimaryButton class="flex-[2] px-6 py-2.5 sm:flex-none" @click="save">存好了</PrimaryButton>
    </footer>
  </ModalPanel>
</template>
