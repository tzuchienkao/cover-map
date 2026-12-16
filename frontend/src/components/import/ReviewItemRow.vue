<script setup lang="ts">
// 第 4 步的一筆保單：勾選、公司、險種與金額都可以直接改
import { computed } from "vue";
import type { CardChange, ImportPreview } from "../../composables/import-preview";
import type { ScreenshotJob } from "../../domain/import-flow";
import { formatShortUnit } from "../../domain/status";
import type { Unit } from "../../types/cover";
import { getInputValue, isChecked } from "../../utils/dom";
import AmountError from "../AmountError.vue";
import AmountInput from "../AmountInput.vue";
import MfIcon from "../MfIcon.vue";

const props = defineProps<{ row: CardChange["items"][number]; unit: Unit; preview: ImportPreview; screenshot?: ScreenshotJob }>();
const emit = defineEmits<{ viewScreenshot: [job: ScreenshotJob] }>();

const item = computed(() => props.row.item);
const needsRecheck = computed(() => item.value.included && props.row.ruleHit);
const isDuplicate = computed(() => !item.value.included && item.value.excluded_reason);
const isAmountInvalid = computed(() => props.preview.drafts.isInvalid(item.value.id));
</script>

<template>
  <li
    class="mf-state grid grid-cols-[16px_minmax(0,1fr)] gap-x-3 gap-y-2 border-l-4 px-4 py-3 [border-left-style:dashed] sm:grid-cols-[16px_minmax(0,1fr)_auto] sm:px-5"
    :class="[item.included ? 'bg-surface' : 'bg-canvas/60', needsRecheck ? 'border-l-src-uncertain' : 'border-l-transparent']"
  >
    <input type="checkbox" :checked="item.included" class="mt-2.5 h-4 w-4 accent-cover-600" :aria-label="`${item.company} ${item.name} 算進去`" @change="preview.editItem(item.id, { included: isChecked($event) })" />
    <div class="min-w-0">
      <div class="flex flex-wrap items-center gap-1.5">
        <input
          type="text"
          :value="preview.getText(item, 'company')"
          placeholder="保險公司"
          aria-label="保險公司"
          class="mf-state w-28 min-w-0 rounded-control border border-line px-2 py-1 text-sm font-semibold line-through outline-none hover:border-line-strong focus:border-module-500 focus:ring-2 focus:ring-module-100 sm:w-32"
          :class="item.included ? 'text-ink decoration-transparent' : 'text-ink-subtle decoration-ink-subtle'"
          @input="preview.editText(item.id, { company: getInputValue($event) })"
        />
        <input
          type="text"
          :value="preview.getText(item, 'name')"
          placeholder="險種名稱"
          aria-label="險種名稱"
          class="mf-state min-w-0 flex-1 basis-48 rounded-control border border-line px-2 py-1 text-sm font-semibold line-through outline-none hover:border-line-strong focus:border-module-500 focus:ring-2 focus:ring-module-100"
          :class="item.included ? 'text-ink decoration-transparent' : 'text-ink-subtle decoration-ink-subtle'"
          @input="preview.editText(item.id, { name: getInputValue($event) })"
        />
        <template v-if="item.included">
          <span v-if="row.ruleHit" class="rounded-full border border-dashed border-src-uncertain px-2 py-px text-caption font-medium text-ink-muted">? 再確認</span>
          <span v-else-if="item.verified" class="rounded-full bg-module-50 px-2 py-px text-caption font-semibold text-src-verified">✓ 確認過</span>
          <span v-else class="rounded-full bg-canvas px-2 py-px text-caption font-medium text-src-ai">✦ AI 讀的</span>
        </template>
      </div>
      <div v-if="isDuplicate" class="mt-1 text-caption text-ink-subtle">沒算進去：和明細頁重複了<template v-if="row.isExisting">（原本就在圖鑑裡）</template> · {{ item.source_file }}</div>
      <div v-else class="mt-1 text-caption text-ink-subtle">截圖寫：「{{ item.raw_text }}」· {{ item.source_file }}</div>
      <AmountError :drafts="preview.drafts" :draft-key="item.id" class="mt-1 font-semibold">金額</AmountError>
      <div v-if="needsRecheck" class="mt-1 text-caption text-ink-muted">{{ row.ruleHit?.detail }}</div>
    </div>
    <div class="col-start-2 flex items-center gap-2 sm:col-start-auto sm:justify-end sm:self-start">
      <button v-if="screenshot" type="button" class="inline-flex items-center gap-1 rounded-full border border-line-strong bg-surface px-3 py-1 text-xs font-semibold text-ink-muted hover:bg-canvas" @click="emit('viewScreenshot', screenshot)">
        <MfIcon name="image" cls="h-3.5 w-3.5" />看截圖
      </button>
      <label
        class="flex items-center gap-1.5 rounded-control border bg-surface px-2 py-1 focus-within:ring-2"
        :class="isAmountInvalid ? 'border-gap focus-within:ring-gap-line' : 'border-line-strong focus-within:border-module-500 focus-within:ring-module-100'"
      >
        <span class="sr-only">{{ item.company }} {{ item.name }} 金額（{{ unit }}）</span>
        <AmountInput
          :amount="item.amount"
          :drafts="preview.drafts"
          :draft-key="item.id"
          class="mf-state w-20 min-w-0 bg-transparent text-right text-sm"
          :class="item.included ? 'font-semibold text-ink' : 'text-ink-subtle'"
          @update="preview.editItem(item.id, { amount: $event })"
          @commit="preview.editItem(item.id, { verified: true })"
        />
        <span class="shrink-0 text-caption text-ink-subtle">{{ formatShortUnit(unit) }}</span>
      </label>
    </div>
  </li>
</template>
