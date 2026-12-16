<script setup lang="ts">
// 第 4 步的一張卡片：收進去前後的變化，展開後列出這次讀到的保單
import { computed } from "vue";
import type { CardChange, ImportPreview } from "../../composables/import-preview";
import { formatCardNumber } from "../../domain/card-view-model";
import type { ScreenshotJob } from "../../domain/import-flow";
import { formatShortUnit, formatShortValue, TONE_WORD } from "../../domain/status";
import { tierName } from "../../types/cover";
import { getTapeColor, TONE_STYLES } from "../card-styles";
import MfIcon from "../MfIcon.vue";
import PaperTape from "../PaperTape.vue";
import StampBadge from "../StampBadge.vue";
import ReviewItemRow from "./ReviewItemRow.vue";

const props = defineProps<{ change: CardChange; seed: number; preview: ImportPreview; screenshots: ReadonlyMap<string, ScreenshotJob> }>();
const emit = defineEmits<{ viewScreenshot: [job: ScreenshotJob] }>();

const isOpen = computed(() => props.preview.isCardOpen(props.change.id));
const toneStyle = computed(() => TONE_STYLES[props.change.after.tone]);
const headId = computed(() => `diff-head-${props.change.id}`);
const bodyId = computed(() => `diff-body-${props.change.id}`);
</script>

<template>
  <div class="relative">
    <PaperTape :color="getTapeColor(seed)" placement="inset" />
    <div class="overflow-hidden rounded-[20px] bg-surface shadow-card ring-1 ring-line">
      <button
        :id="headId"
        type="button"
        class="mf-state flex w-full cursor-pointer flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-module-500 sm:px-5"
        :class="toneStyle.band"
        :aria-expanded="isOpen"
        :aria-controls="bodyId"
        @click="preview.toggleCard(change.id)"
      >
        <span class="mf-state flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface shadow-card" :class="toneStyle.text"><MfIcon :name="change.definition.icon" /></span>
        <span class="block min-w-0">
          <span class="mf-state block text-caption font-semibold tabular-nums" :class="toneStyle.text">{{ formatCardNumber(change.id) }} · {{ tierName(change.id) }}</span>
          <b class="text-base text-ink">{{ change.definition.label }}</b>
        </span>
        <span class="ml-auto flex items-baseline gap-1.5 text-sm tabular-nums">
          <span class="text-ink-subtle">{{ formatShortValue(change.before.current, change.definition.unit) }}</span><span class="text-ink-subtle" aria-hidden="true">→</span>
          <b class="text-lg text-ink">{{ formatShortValue(change.after.current, change.definition.unit) }}</b><span class="text-caption text-ink-subtle">{{ formatShortUnit(change.definition.unit) }}</span>
        </span>
        <span class="flex items-center gap-1.5">
          <StampBadge :color="change.before.tone" class="mf-state inline-block opacity-50">{{ TONE_WORD[change.before.tone] }}</StampBadge>
          <span class="text-ink-subtle" aria-hidden="true">→</span>
          <StampBadge :color="change.after.tone" class="mf-state inline-block -rotate-6 shadow-card">{{ TONE_WORD[change.after.tone] }}</StampBadge>
        </span>
        <span class="text-ink-subtle transition-transform duration-[var(--duration-slow)] ease-standard" :class="isOpen && 'rotate-180'" aria-hidden="true">▾</span>
      </button>
      <!-- 收合用 grid 0fr ↔ 1fr 做高度過渡；收起時 inert，鍵盤不會跳進看不見的欄位 -->
      <div
        :id="bodyId"
        role="region"
        :aria-labelledby="headId"
        class="mf-collapse"
        :class="isOpen && 'is-open'"
        :inert="!isOpen"
      >
        <div class="min-h-0">
          <ul class="divide-y divide-line">
            <ReviewItemRow
              v-for="row in change.items"
              :key="row.item.id"
              :row="row"
              :unit="change.definition.unit"
              :preview="preview"
              :screenshot="screenshots.get(row.item.id)"
              @view-screenshot="emit('viewScreenshot', $event)"
            />
          </ul>
        </div>
      </div>
    </div>
  </div>
</template>
