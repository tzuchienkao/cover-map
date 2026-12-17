<script setup lang="ts">
// ③ AI 整理中：每張的進度、整批暫停（P-6B），以及停止
import { computed } from "vue";
import type { ScreenshotQueue } from "../../composables/screenshot-queue";
import { RoutePath } from "../../constants/routes";
import { JobStatus } from "../../domain/import-flow";
import PaperTape from "../PaperTape.vue";
import PrimaryButton from "../PrimaryButton.vue";
import { getPauseMessage } from "./messages";
import ScreenshotJobRow from "./ScreenshotJobRow.vue";

const props = defineProps<{ queue: ScreenshotQueue }>();

const JOB_BAR_CLASSES: Readonly<Record<JobStatus, string>> = {
  [JobStatus.Done]: "bg-module-500",
  [JobStatus.Failed]: "bg-gap-line",
  [JobStatus.Running]: "animate-pulse bg-module-300",
  [JobStatus.Waiting]: "border border-dashed border-line-strong bg-surface",
  [JobStatus.Skipped]: "bg-line",
};

const pause = computed(() => props.queue.pauseReason && getPauseMessage(props.queue.pauseReason));
const failureNote = computed(() =>
  props.queue.failedCount
    ? `有 ${props.queue.failedCount} 張沒讀到，可以再試一次或跳過，不會影響其他張。`
    : "有一張沒讀到也不會影響其他張，全部跑完就能看結果。",
);
</script>

<template>
  <section>
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 v-if="pause" class="text-[26px] font-bold text-ink" aria-live="polite">先暫停，整理好 <span class="tabular-nums text-module-600">{{ queue.doneJobs.length }}</span><span class="text-ink-subtle"> / {{ queue.jobs.length }}</span> 張</h2>
        <h2 v-else-if="!queue.isFinished" class="text-[26px] font-bold text-ink" aria-live="polite">
          AI 正在整理第 <span class="tabular-nums text-module-600">{{ queue.currentPosition }}</span><span class="text-ink-subtle"> / {{ queue.jobs.length }}</span> 張
        </h2>
        <h2 v-else class="text-[26px] font-bold text-ink" aria-live="polite">整理好了 <span class="tabular-nums text-module-600">{{ queue.doneJobs.length }}</span><span class="text-ink-subtle"> / {{ queue.jobs.length }}</span> 張</h2>
        <p class="mt-1 text-sm text-ink-muted">一張大約 10～20 秒。可以先去做別的事，但不要關掉這個分頁。</p>
      </div>
      <button v-if="queue.isRunning" type="button" class="rounded-full px-4 py-2 text-sm font-semibold text-ink-muted hover:bg-surface" :disabled="queue.isStopRequested" @click="queue.stop">{{ queue.isStopRequested ? "這張整理完就停" : "剩下的先不要" }}</button>
    </div>
    <div class="mt-5 flex max-w-md gap-1" aria-hidden="true">
      <i v-for="job in queue.jobs" :key="job.id" class="h-2.5 flex-1 rounded-full" :class="JOB_BAR_CLASSES[job.status]" />
    </div>

    <!-- P-6B 服務層失敗 -->
    <div v-if="pause" role="alert" class="relative mt-8 rounded-[20px] bg-surface shadow-card ring-1 ring-line">
      <PaperTape color="cover" placement="left" />
      <div class="flex items-center gap-4 rounded-t-[20px] bg-low-bg px-5 py-4">
        <span class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-surface text-xl font-bold text-low-text shadow-card">!</span>
        <div class="min-w-0">
          <p class="font-bold text-ink">{{ pause.title }}</p>
          <p class="text-caption text-low-text">{{ pause.description }}</p>
        </div>
      </div>
      <div class="px-5 py-4 text-sm text-ink-muted">
        <p class="flex items-start gap-2 rounded-2xl bg-ok-bg px-3 py-2.5 text-ok-text"><span class="font-bold">✓</span><span>還沒整理的截圖都沒有送出，<b>你的圖鑑也沒有任何變動</b>。</span></p>
        <div class="mt-4 flex flex-wrap gap-2">
          <RouterLink :to="RoutePath.Collection" class="rounded-full border border-line-strong bg-surface px-4 py-2 text-sm font-semibold text-ink-muted hover:bg-canvas">改成自己輸入</RouterLink>
          <button v-if="queue.doneJobs.length" type="button" class="rounded-full border border-line-strong bg-surface px-4 py-2 text-sm font-semibold text-ink-muted hover:bg-canvas" @click="queue.stop">剩下的先不要，用整理好的 {{ queue.doneJobs.length }} 張</button>
          <PrimaryButton class="px-5 py-2" @click="queue.run">再試一次</PrimaryButton>
        </div>
      </div>
    </div>

    <ul class="mt-8 space-y-4">
      <ScreenshotJobRow v-for="(job, index) in queue.jobs" :key="job.id" :job="job" :seed="index" @retry="queue.retry(job)" @skip="queue.skip(job)" />
    </ul>
    <p class="mt-5 text-caption text-ink-subtle">
      {{ failureNote }}
    </p>
    <p v-if="queue.isNothingRead" class="mt-3 text-sm font-semibold text-gap-text">一張都沒讀到，可以回上一步換幾張截圖。</p>
  </section>
</template>
