<script setup lang="ts">
// 第 3 步的一列：一張截圖的整理狀態
import { computed } from "vue";
import { JobStatus, type ScreenshotJob } from "../../domain/import-flow";
import { ScreenshotType } from "../../types/cover";
import { getTiltClass } from "../card-styles";
import StampBadge from "../StampBadge.vue";

const props = defineProps<{ job: ScreenshotJob; seed: number }>();
const emit = defineEmits<{ retry: []; skip: [] }>();

const isWaiting = computed(() => props.job.status === JobStatus.Waiting);
const isRunning = computed(() => props.job.status === JobStatus.Running);
const isDone = computed(() => props.job.status === JobStatus.Done);
const isFailed = computed(() => props.job.status === JobStatus.Failed);
const isSkipped = computed(() => props.job.status === JobStatus.Skipped);

const pageTypeLabel = computed(() => (props.job.result?.response.screenshot_type === ScreenshotType.Summary ? "總覽頁" : "明細頁"));
const itemCount = computed(() => props.job.result?.response.blocks.flatMap((block) => block.items).length ?? 0);
</script>

<template>
  <li
    class="flex flex-wrap items-center gap-4 rounded-[20px] bg-surface px-4 py-3 shadow-card ring-1"
    :class="[isRunning ? 'ring-module-300' : 'ring-line', (isWaiting || isSkipped) && 'opacity-70']"
  >
    <div class="relative h-14 w-11 shrink-0 rounded-lg bg-surface p-1 shadow-card ring-1 ring-line" :class="getTiltClass(seed)"><img :src="job.url" alt="" class="h-full w-full rounded object-cover object-top" /></div>
    <div class="min-w-0 flex-1">
      <div class="truncate text-sm font-semibold sm:overflow-visible sm:whitespace-normal sm:break-all" :class="isWaiting ? 'text-ink-muted' : 'text-ink'">{{ job.name }}</div>
      <div v-if="isRunning" class="mt-1.5 h-1.5 w-full max-w-48 overflow-hidden rounded-full bg-canvas"><div class="h-full w-2/5 animate-pulse rounded-full bg-module-400" /></div>
      <div v-else-if="isDone" class="text-caption text-ink-subtle">
        看起來是<b class="text-ink-muted">{{ pageTypeLabel }}</b> · 讀到 {{ itemCount }} 筆
      </div>
      <div v-else-if="isFailed" class="text-caption text-gap-text">沒讀到保單資料，可能是太模糊，或不是保單頁面。</div>
      <div v-else-if="isSkipped" class="text-caption text-ink-subtle">跳過了</div>
      <div v-else class="text-caption text-ink-subtle">排隊中</div>
    </div>
    <div class="shrink-0">
      <StampBadge v-if="isDone" color="ok" class="inline-block -rotate-6">讀好了</StampBadge>
      <div v-else-if="isFailed" class="flex items-center gap-2">
        <button type="button" class="rounded-full border border-line-strong bg-surface px-3 py-1 text-xs font-semibold text-ink-muted hover:bg-canvas" @click="emit('retry')">再試一次</button>
        <button type="button" class="rounded-full px-3 py-1 text-xs font-semibold text-ink-subtle hover:bg-canvas" @click="emit('skip')">跳過</button>
        <StampBadge color="gap" class="-rotate-6">沒讀到</StampBadge>
      </div>
      <span v-else-if="isRunning" class="rounded-full bg-cover-50 px-3 py-1 text-caption font-semibold text-module-700">整理中…</span>
      <span v-else-if="isWaiting" class="rounded-full border border-dashed border-line-strong px-3 py-1 text-caption font-semibold text-ink-subtle">等一下</span>
    </div>
  </li>
</template>
