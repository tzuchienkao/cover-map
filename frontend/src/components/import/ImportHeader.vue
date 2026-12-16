<script setup lang="ts">
// 加入保單的頁首：返回、標題，以及目前在第幾步
import { computed } from "vue";
import { IMPORT_STEPS, type ImportStep } from "../../domain/import-flow";
import MfIcon from "../MfIcon.vue";

const props = defineProps<{ step: ImportStep }>();
const emit = defineEmits<{ leave: [] }>();

const STEP_STYLES = {
  done: { badge: "bg-cover-100 text-module-700", label: "text-ink-muted" },
  current: { badge: "bg-module-600 text-white", label: "font-semibold text-ink" },
  upcoming: { badge: "border border-dashed border-line-strong text-ink-subtle", label: "text-ink-subtle" },
} as const;

const items = computed(() =>
  IMPORT_STEPS.map(({ step, label }) => {
    const isDone = step < props.step;
    const isCurrent = step === props.step;
    return {
      step,
      label,
      isCurrent,
      isReached: isDone || isCurrent,
      badge: isDone ? "✓" : step,
      style: STEP_STYLES[isDone ? "done" : isCurrent ? "current" : "upcoming"],
    };
  }),
);
const currentLabel = computed(() => IMPORT_STEPS.find(({ step }) => step === props.step)!.label);
</script>

<template>
  <header class="sticky top-0 z-30 border-b border-line/70 bg-surface/90 backdrop-blur">
    <div class="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
      <button type="button" class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-canvas" aria-label="回到保障圖鑑" @click="emit('leave')"><MfIcon name="back" cls="h-5 w-5" /></button>
      <img src="/brand/icon-01-covermap.svg" alt="" class="hidden h-10 w-10 shrink-0 sm:block" />
      <div class="min-w-0">
        <h1 class="truncate text-lg font-bold tracking-tight text-ink">加入保單</h1>
        <p class="hidden text-caption text-ink-subtle sm:block">整理好的結果只存在這台裝置</p>
      </div>
      <ol class="ml-auto hidden items-center gap-1.5 text-sm md:flex" aria-label="步驟">
        <li
          v-for="item in items"
          :key="item.step"
          class="flex items-center gap-1.5 rounded-full py-1 pl-1 pr-3"
          :class="item.isCurrent && 'bg-cover-50'"
          :aria-current="item.isCurrent ? 'step' : undefined"
        >
          <span class="flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold" :class="item.style.badge">{{ item.badge }}</span>
          <span :class="item.style.label">{{ item.label }}</span>
        </li>
      </ol>
    </div>
    <div class="px-4 pb-3 md:hidden">
      <p class="text-caption font-semibold text-ink">第 {{ step }} 步 / 共 {{ IMPORT_STEPS.length }} 步 · {{ currentLabel }}</p>
      <div class="mt-1.5 flex gap-1" aria-hidden="true">
        <i v-for="item in items" :key="item.step" class="h-2 flex-1 rounded-full" :class="item.isReached ? 'bg-module-500' : 'border border-dashed border-line-strong bg-surface'" />
      </div>
    </div>
  </header>
</template>
