<script setup lang="ts">
// ④ 看看結果：逐張卡片核對讀到的保單，可以改金額、名稱和勾選
import { computed } from "vue";
import type { ImportPreview } from "../../composables/import-preview";
import type { ScreenshotJob } from "../../domain/import-flow";
import CardChangePanel from "./CardChangePanel.vue";

const props = defineProps<{ preview: ImportPreview; jobs: ScreenshotJob[] }>();
const emit = defineEmits<{ viewScreenshot: [job: ScreenshotJob] }>();

const isNothingFound = computed(() => props.preview.plan.read === 0);
/** 每筆保單來自哪張截圖；原本就在圖鑑裡的沒有截圖可看 */
const screenshotByItemId = computed(
  () => new Map(props.jobs.flatMap((job) => job.result!.response.blocks.flatMap((block) => block.items.map((item) => [item.id!, job] as const)))),
);
</script>

<template>
  <section>
    <h2 class="text-[26px] font-bold text-ink">
      讀到 <span class="tabular-nums text-module-600">{{ preview.plan.read }}</span> 筆，會加進 <span class="tabular-nums text-module-600">{{ preview.plan.added }}</span> 筆
    </h2>
    <p class="mt-1 text-sm text-ink-muted">
      <template v-if="preview.excludedCount">有 {{ preview.excludedCount }} 筆和明細頁重複，先幫你拿掉了。</template>保單名稱和金額都可以直接改，沒勾的不會算進去。
    </p>
    <p v-if="isNothingFound" class="mt-6 rounded-2xl bg-surface px-4 py-3 text-sm text-ink-muted ring-1 ring-line">這幾張截圖裡沒有找到保障項目。可以回上一步換幾張，或回到圖鑑自己輸入金額。</p>

    <div v-if="preview.recheckItemCount" class="mt-6 flex items-start gap-3 rounded-2xl border-2 border-dashed border-src-uncertain bg-surface px-4 py-3">
      <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-canvas text-sm font-bold text-ink-muted" aria-hidden="true">?</span>
      <p class="text-sm text-ink-muted"><b class="text-ink">還有 {{ preview.recheckItemCount }} 筆要再確認</b>，已經用虛線圈起來。可以按「看截圖」對照後直接改金額，也可以收進圖鑑後再改。</p>
    </div>

    <div class="mt-8 space-y-6">
      <CardChangePanel
        v-for="(change, index) in preview.cardChanges"
        :key="change.id"
        :change="change"
        :seed="index"
        :preview="preview"
        :screenshots="screenshotByItemId"
        @view-screenshot="emit('viewScreenshot', $event)"
      />
    </div>
  </section>
</template>
