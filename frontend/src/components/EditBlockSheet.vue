<script setup lang="ts">
// P-3 原地編輯：改動即時反映在圖鑑上（OQ7），按「取消」還原成打開時的樣子。
// 總額唯讀，只由算進去的明細加總（OQ3）；改某筆金額 → 該筆標為已核對並重跑規則。
import { computed, reactive, ref } from "vue";
import { track } from "../analytics";
import { AMOUNT_ERROR, parseAmount, useModal } from "../composables/modal";
import { newId } from "../domain/merge";
import { blockRules } from "../domain/rules";
import { fmt, TONE_WORD, viewBlock } from "../domain/status";
import { useCoverStore } from "../stores/cover";
import { BLOCK_DEFINITIONS, BLOCK_IDS, tierName, type BlockId, type PolicyItem } from "../types/cover";
import MfIcon from "./MfIcon.vue";

const props = defineProps<{ blockId: BlockId }>();
const emit = defineEmits<{ close: [] }>();

const store = useCoverStore();
const block = computed(() => store.block(props.blockId));
const def = BLOCK_DEFINITIONS[props.blockId];
const snapshot = JSON.stringify(block.value);
// 移到別張卡的明細也要能還原
const otherSnapshots = new Map<BlockId, string>();

const view = computed(() => viewBlock(block.value));
const hits = computed(() => blockRules(block.value));
const itemHits = computed(() => new Map(hits.value.filter((h) => h.itemId).map((h) => [h.itemId!, h])));
const recheck = computed(() => hits.value.length > 0);
const fallbackOnly = computed(() => hits.value.length === 1 && hits.value[0].rule === "C");

const STATUS = {
  ok: { band: "bg-ok-bg", text: "text-ok-text", pill: "border-ok text-ok-text", bar: "bg-ok" },
  low: { band: "bg-low-bg", text: "text-low-text", pill: "border-low text-low-text", bar: "bg-low" },
  gap: { band: "bg-gap-bg", text: "text-gap-text", pill: "border-gap text-gap-text", bar: "bg-gap" },
} as const;
const s = computed(() => STATUS[view.value.tone]);

const sumLabel = { "元/日": "現在一天能領", "元/月": "現在每月能領", 萬元: "現在能領" }[def.unit];
const includedCount = computed(() => block.value.items.filter((i) => i.included).length);

// 輸入中的文字（離開欄位才重新排版）
const drafts = reactive<Record<string, string>>({});
const show = (key: string, n: number) => drafts[key] ?? fmt(n);
/** 格式看不懂的欄位：保留使用者打的字並提示，不寫入 0 */
const invalid = (key: string) => key in drafts && parseAmount(drafts[key]) === null;

function onAmountInput(item: PolicyItem, v: string) {
  drafts[item.id] = v;
  const n = parseAmount(v);
  if (n !== null) item.amount = n;
}
function onAmountChange(item: PolicyItem) {
  if (invalid(item.id)) return;
  delete drafts[item.id];
  item.verified = true;
}
function onTargetInput(v: string) {
  drafts.target = v;
  const n = parseAmount(v);
  if (n !== null) block.value.target = n;
}
function onTargetChange() {
  if (invalid("target")) return;
  delete drafts.target;
  if (block.value.target <= 0) block.value.target = def.defaultTarget;
}

function toggle(item: PolicyItem, on: boolean) {
  item.included = on;
  if (on && item.excluded_reason) {
    item.excluded_reason = undefined;
    item.verified = true; // 使用者明確選擇「還是要算」
  }
}

function moveTo(item: PolicyItem, to: string) {
  if (to === props.blockId) return;
  const target = store.block(to as BlockId);
  if (!otherSnapshots.has(target.id)) otherSnapshots.set(target.id, JSON.stringify(target));
  block.value.items = block.value.items.filter((i) => i.id !== item.id);
  target.items.push({ ...item, verified: true });
}

function removeItem(item: PolicyItem) {
  block.value.items = block.value.items.filter((i) => i.id !== item.id);
}

function confirmAll() {
  block.value.verified = true;
  for (const i of block.value.items) i.verified = true;
}

const manual = reactive({ company: "", name: "", raw: "", amount: "" });
const manualOpen = ref(block.value.items.length === 0);
const canAdd = computed(() => manual.name.trim() !== "" && (parseAmount(manual.amount) ?? 0) > 0);
function addManual() {
  if (!canAdd.value) return;
  block.value.items.push({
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
}

function cancel() {
  Object.assign(block.value, JSON.parse(snapshot));
  for (const [id, json] of otherSnapshots) Object.assign(store.block(id), JSON.parse(json));
  emit("close");
}
function save() {
  // 只送「有沒有改」；自己的圖鑑不送是哪一張卡
  const before = new Set((JSON.parse(snapshot) as { items: PolicyItem[] }).items.map((i) => i.id));
  const changed = JSON.stringify(block.value) !== snapshot || otherSnapshots.size > 0;
  if (store.isDemo.value) track("demo_edit_save", { card_id: props.blockId, changed });
  else track("own_edit_save", { changed, manual_add: block.value.items.some((i) => i.manual && !before.has(i.id)) });
  emit("close");
}

const panel = ref<HTMLElement | null>(null);
useModal(panel, cancel);

const label = (i: PolicyItem) => (i.company ? `${i.company} · ${i.name}` : i.name);
</script>

<template>
  <div class="fixed inset-0 z-40">
    <div class="absolute inset-0 bg-ink/40 backdrop-blur-[2px]" @click="cancel" />
    <div class="pointer-events-none absolute inset-0 flex items-end justify-center sm:items-center sm:p-6">
      <section
        ref="panel"
        data-modal-layer
        role="dialog"
        aria-modal="true"
        aria-labelledby="sheet-title"
        tabindex="-1"
        class="pointer-events-auto flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-[28px] bg-surface shadow-overlay outline-none sm:max-h-[88vh] sm:max-w-3xl sm:rounded-[28px]"
      >
        <div class="flex justify-center pt-2.5 transition-colors duration-300 sm:hidden" :class="s.band" aria-hidden="true"><span class="h-1.5 w-10 rounded-full bg-line-strong" /></div>

        <!-- 標題列：沿用卡牌樣子 -->
        <header class="relative flex items-center gap-4 px-5 pb-4 pt-3 transition-colors duration-300 sm:px-6 sm:pt-5" :class="s.band">
          <span class="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-surface shadow-card" :class="s.text" aria-hidden="true">
            <MfIcon :name="def.icon" cls="h-7 w-7" />
          </span>
          <div class="min-w-0 flex-1">
            <div class="text-caption font-semibold" :class="s.text"><span class="tabular-nums">No.{{ String(def.no).padStart(2, "0") }}</span> · {{ tierName(blockId) }}</div>
            <div class="mt-0.5 flex flex-wrap items-center gap-2">
              <h2 id="sheet-title" class="text-xl font-bold text-ink">{{ def.label }}</h2>
              <span class="-rotate-6 rounded-full border-2 bg-surface px-2 py-0.5 text-xs font-bold" :class="s.pill">{{ TONE_WORD[view.tone] }}</span>
              <span v-if="recheck" class="rounded-full border border-dashed border-src-uncertain bg-surface px-2 py-0.5 text-xs font-medium text-ink-muted">? 再確認</span>
              <span v-else-if="block.verified" class="rounded-full bg-surface px-2 py-0.5 text-xs font-semibold text-src-verified">✓ 確認過</span>
            </div>
            <p class="mt-0.5 text-xs text-ink-muted">{{ def.desc }} · 單位：{{ def.unit }}</p>
          </div>
          <button type="button" aria-label="關閉並還原" class="-mr-1 self-start rounded-full p-2 text-ink-subtle transition duration-200 ease-standard hover:bg-surface hover:text-ink focus-visible:outline-2 focus-visible:outline-module-500" @click="cancel">
            <MfIcon name="close" cls="h-5 w-5" />
          </button>
        </header>

        <div class="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
          <!-- EditSummary -->
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div class="rounded-[20px] bg-canvas p-3.5">
              <div class="text-xs text-ink-subtle">{{ sumLabel }} <span class="text-caption">（自動加總）</span></div>
              <div class="mt-1 flex items-baseline gap-1">
                <span class="text-number-md font-bold tabular-nums text-ink">{{ fmt(view.current) }}</span>
                <span class="text-xs text-ink-subtle">{{ def.unit }}</span>
              </div>
              <div class="mt-0.5 text-caption text-ink-subtle">{{ includedCount }} 筆算進去 · {{ block.items.length - includedCount }} 筆沒算</div>
            </div>
            <div class="rounded-[20px] border border-line p-3.5">
              <label for="target" class="text-xs text-ink-subtle">希望至少能領</label>
              <div
                class="mt-1 flex items-center gap-1.5 rounded-control border bg-surface px-2.5 py-1.5 focus-within:ring-2"
                :class="invalid('target') ? 'border-gap focus-within:ring-gap-line' : 'border-line-strong focus-within:border-module-500 focus-within:ring-module-100'"
              >
                <input
                  id="target"
                  type="text"
                  inputmode="decimal"
                  :aria-invalid="invalid('target')"
                  :aria-describedby="invalid('target') ? 'target-err' : undefined"
                  :value="show('target', block.target)"
                  class="w-full min-w-0 bg-transparent text-lg font-bold tabular-nums text-ink outline-none"
                  @input="onTargetInput(($event.target as HTMLInputElement).value)"
                  @change="onTargetChange"
                />
                <span class="shrink-0 text-xs text-ink-subtle">{{ def.unit }}</span>
              </div>
              <p v-if="invalid('target')" id="target-err" class="mt-1 text-caption text-gap-text">{{ AMOUNT_ERROR }}</p>
              <button v-if="block.target !== def.defaultTarget" type="button" class="mt-1 text-caption font-semibold text-module-700 hover:underline" @click="block.target = def.defaultTarget">用建議值 {{ fmt(def.defaultTarget) }}</button>
            </div>
            <div class="col-span-2 rounded-[20px] bg-canvas p-3.5 sm:col-span-1">
              <div class="text-xs text-ink-subtle">還差多少</div>
              <div class="mt-1 text-number-md font-bold tabular-nums" :class="s.text">{{ view.gap > 0 ? fmt(view.gap) : "已經夠了" }}</div>
              <div class="mt-1 flex items-center gap-2">
                <div class="h-1.5 flex-1 overflow-hidden rounded-full bg-line"><div class="h-full rounded-full transition-all duration-300 ease-standard" :class="s.bar" :style="{ width: `${Math.min(view.pct, 100)}%` }" /></div>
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
                  <p class="mt-1">{{ hits[0].message }}</p>
                </template>
                <template v-else>
                  <b class="text-ink">有 {{ hits.length }} 筆要再確認一下</b>
                  <ul class="mt-1 space-y-0.5">
                    <li v-for="h in hits" :key="h.itemId">{{ h.message }}</li>
                  </ul>
                  <p class="mt-1.5 text-caption text-ink-subtle">我們比對了截圖上的文字和金額，請打開你的原始截圖看一下。</p>
                </template>
              </div>
            </div>
            <button type="button" class="shrink-0 rounded-full border border-module-300 bg-module-50 px-4 py-2 text-sm font-semibold text-module-700 transition duration-200 ease-standard hover:bg-module-100" @click="confirmAll">我看過了，沒問題</button>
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
                <input type="checkbox" :checked="item.included" :aria-label="`${label(item)} 算進去`" class="mt-0.5 h-4 w-4 accent-cover-600 md:mt-0" @change="toggle(item, ($event.target as HTMLInputElement).checked)" />
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <input
                      v-model="item.company"
                      type="text"
                      placeholder="保險公司"
                      aria-label="保險公司"
                      class="mf-state w-28 min-w-0 rounded-control border border-line px-2 py-1 text-sm font-semibold line-through outline-none hover:border-line-strong focus:border-module-500 focus:ring-2 focus:ring-module-100"
                      :class="item.included ? 'text-ink decoration-transparent' : 'text-ink-subtle decoration-ink-subtle'"
                    />
                    <input
                      v-model="item.name"
                      type="text"
                      placeholder="險種名稱"
                      aria-label="險種名稱"
                      class="mf-state min-w-0 flex-1 basis-40 rounded-control border border-line px-2 py-1 text-sm font-semibold line-through outline-none hover:border-line-strong focus:border-module-500 focus:ring-2 focus:ring-module-100"
                      :class="item.included ? 'text-ink decoration-transparent' : 'text-ink-subtle decoration-ink-subtle'"
                    />
                    <template v-if="item.included">
                      <span v-if="itemHits.has(item.id)" class="rounded-md border border-dashed border-src-uncertain px-1.5 py-px text-caption font-medium text-ink-muted no-underline">? 再確認</span>
                      <span v-else-if="item.manual" class="rounded-md bg-module-50 px-1.5 py-px text-caption font-semibold text-src-verified">自己加的</span>
                      <span v-else-if="item.verified" class="rounded-md bg-module-50 px-1.5 py-px text-caption font-semibold text-src-verified">✓ 確認過</span>
                      <span v-else class="rounded-md bg-slate-100 px-1.5 py-px text-caption font-medium text-src-ai">✦ AI 讀的</span>
                    </template>
                  </div>
                  <div v-if="!item.included && item.excluded_reason" class="mt-0.5 text-xs text-ink-subtle">
                    沒算進去：和明細頁重複了 · <button type="button" class="font-semibold text-module-700 hover:underline" @click="toggle(item, true)">還是要算</button>
                  </div>
                  <div v-else-if="item.raw_text" class="mt-0.5 text-xs text-ink-subtle">
                    截圖寫：「{{ item.raw_text }}」<template v-if="itemHits.get(item.id)?.rule === 'R1'"> → AI 算成 {{ fmt(item.amount) }}</template>
                  </div>
                  <p v-if="invalid(item.id)" :id="`amt-err-${item.id}`" class="mt-0.5 text-caption font-semibold text-gap-text">金額{{ AMOUNT_ERROR }}</p>
                  <div v-if="item.source_file" class="mt-0.5 text-caption text-ink-subtle md:hidden">📄 {{ item.source_file }}</div>
                  <button v-if="item.manual" type="button" class="mt-0.5 text-caption font-semibold text-gap-text hover:underline" @click="removeItem(item)">刪掉這筆</button>
                </div>
                <div class="col-start-2 grid grid-cols-2 gap-2 md:col-start-auto md:contents">
                  <input
                    type="text"
                    inputmode="decimal"
                    :value="show(item.id, item.amount)"
                    :aria-label="`${label(item)} 金額（${def.unit}）`"
                    :aria-invalid="invalid(item.id)"
                    :aria-describedby="invalid(item.id) ? `amt-err-${item.id}` : undefined"
                    class="w-full rounded-control border px-2.5 py-1.5 text-right text-sm tabular-nums outline-none focus:ring-2"
                    :class="[
                      invalid(item.id) ? 'border-gap text-gap-text focus:ring-gap-line' : 'focus:border-module-500 focus:ring-module-100',
                      !invalid(item.id) && (item.included ? 'border-line-strong font-semibold text-ink' : 'border-line text-ink-subtle'),
                    ]"
                    @input="onAmountInput(item, ($event.target as HTMLInputElement).value)"
                    @change="onAmountChange(item)"
                  />
                  <span class="hidden break-all text-xs leading-snug text-ink-subtle md:block">{{ item.source_file ? `📄 ${item.source_file}` : "自己輸入" }}</span>
                  <select
                    :aria-label="`${label(item)} 放在哪張卡片`"
                    :value="blockId"
                    class="w-full rounded-control border border-line-strong bg-surface px-2 py-1.5 text-xs text-ink-muted outline-none focus:border-module-500 focus:ring-2 focus:ring-module-100"
                    @change="moveTo(item, ($event.target as HTMLSelectElement).value)"
                  >
                    <option v-for="id in BLOCK_IDS" :key="id" :value="id">{{ id === blockId ? `${BLOCK_DEFINITIONS[id].label}（這張）` : `改放：${BLOCK_DEFINITIONS[id].label}` }}</option>
                  </select>
                </div>
              </div>
            </div>
            <p v-else class="mt-2 rounded-[20px] border border-dashed border-line-strong px-4 py-5 text-center text-sm text-ink-subtle">這張卡片還沒有保單。可以用「加入保單」讓 AI 整理，或在下面自己加一筆。</p>
            <p v-if="block.items.some((i) => i.source_file)" class="mt-2 text-caption text-ink-subtle">我們只記下截圖檔名，不會保存截圖；要對照時請打開你裝置上的原圖。</p>
          </div>

          <!-- ManualItemForm -->
          <details class="group rounded-[20px] border border-dashed border-line-strong" :open="manualOpen">
            <summary class="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-semibold text-module-700">
              <svg viewBox="0 0 20 20" class="h-4 w-4 transition group-open:rotate-45" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M10 4v12M4 10h12" /></svg>
              自己加一筆
            </summary>
            <p class="px-4 pb-3 text-caption text-ink-muted">這裡只放商業保險，勞保、健保、車險、火險先不用填。</p>
            <form class="grid grid-cols-1 gap-2 px-4 pb-4 sm:grid-cols-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.4fr)_112px_auto]" @submit.prevent="addManual">
              <input v-model="manual.company" type="text" placeholder="保險公司" aria-label="保險公司" class="w-full min-w-0 rounded-control border border-line-strong px-2.5 py-1.5 text-sm outline-none focus:border-module-500" />
              <input v-model="manual.name" type="text" placeholder="險種名稱" aria-label="險種名稱" class="w-full min-w-0 rounded-control border border-line-strong px-2.5 py-1.5 text-sm outline-none focus:border-module-500" />
              <input v-model="manual.raw" type="text" placeholder="截圖上的文字（選填）" aria-label="截圖上的文字" class="sm:col-span-2 md:col-span-1 w-full min-w-0 rounded-control border border-line-strong px-2.5 py-1.5 text-sm outline-none focus:border-module-500" />
              <input v-model="manual.amount" type="text" inputmode="decimal" :placeholder="`金額（${def.unit}）`" :aria-label="`金額（${def.unit}）`" class="w-full min-w-0 rounded-control border border-line-strong px-2.5 py-1.5 text-right text-sm tabular-nums outline-none focus:border-module-500" />
              <button type="submit" :disabled="!canAdd" class="whitespace-nowrap rounded-full bg-module-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-module-700 disabled:cursor-not-allowed disabled:bg-line-strong">加入</button>
            </form>
          </details>

          <div>
            <label for="note" class="text-xs font-semibold text-ink-muted">小筆記 <span class="font-normal text-ink-subtle">（選填）</span></label>
            <textarea id="note" v-model="block.note" rows="2" placeholder="例如：乙產險明年到期，考慮轉換" class="mt-1 w-full resize-none rounded-control border border-line-strong px-3 py-2 text-sm outline-none focus:border-module-500 focus:ring-2 focus:ring-module-100" />
          </div>
        </div>

        <footer class="flex items-center gap-3 border-t border-line bg-surface px-5 py-3 sm:px-6">
          <span class="hidden flex-1 text-caption text-ink-subtle sm:block">改了會馬上反映在圖鑑上；按「取消」就還原</span>
          <button type="button" class="flex-1 rounded-full border border-line-strong px-4 py-2.5 text-sm font-semibold text-ink-muted hover:bg-canvas sm:flex-none" @click="cancel">取消</button>
          <button type="button" class="flex-[2] rounded-full bg-module-600 px-6 py-2.5 text-sm font-semibold text-white shadow-card hover:bg-module-700 sm:flex-none" @click="save">存好了</button>
        </footer>
      </section>
    </div>
  </div>
</template>
