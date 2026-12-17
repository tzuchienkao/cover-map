<script setup lang="ts">
// P-4 加入保單：① 通關密碼 → ② 放截圖 → ③ AI 整理中 → ④ 看看結果 → ⑤ 收進圖鑑
// 流程在 usePolicyImport，這裡只負責排版與換頁。截圖與縮圖只在這次操作的記憶體裡；存檔只記檔名與雜湊（OQ4）。
import { computed, nextTick, ref } from "vue";
import { useRouter } from "vue-router";
import ConfirmStep from "../components/import/ConfirmStep.vue";
import ImportHeader from "../components/import/ImportHeader.vue";
import ParsingStep from "../components/import/ParsingStep.vue";
import PasscodeStep from "../components/import/PasscodeStep.vue";
import ReviewStep from "../components/import/ReviewStep.vue";
import ScreenshotStep from "../components/import/ScreenshotStep.vue";
import PrimaryButton from "../components/PrimaryButton.vue";
import ShotViewer from "../components/ShotViewer.vue";
import { usePolicyImport } from "../composables/policy-import";
import { DEMO_ROUTE, RoutePath } from "../constants/routes";
import { ImportStep, type ScreenshotJob } from "../domain/import-flow";
import { useCoverStore } from "../stores/cover";
import { focusFirstInvalid } from "../utils/dom";

const router = useRouter();
const store = useCoverStore();

function leave() {
  if (store.isDemo.value) router.push(DEMO_ROUTE);
  else router.push(store.mineIsEmpty.value ? RoutePath.Landing : RoutePath.Collection);
}

const flow = usePolicyImport({ onLeave: leave, onSaved: () => router.push(RoutePath.Collection) });
const { passcodeForm, queue, preview } = flow;

const viewingScreenshot = ref<ScreenshotJob | null>(null);

// 換步驟：舊的淡出後才捲回頂端
const scrollToTop = () => window.scrollTo({ top: 0 });

// ---------- 底部動作列 ----------
async function goNext() {
  flow.goNext();
  if (flow.step !== ImportStep.Review || !preview.hasInvalidAmount) return;
  await nextTick(); // 等卡片展開
  focusFirstInvalid();
}
const isPasscodeStep = computed(() => flow.step === ImportStep.Passcode);
const backLabel = computed(() => (flow.step === ImportStep.Screenshots ? "取消" : "上一步"));
const nextLabel = computed(() => {
  switch (flow.step) {
    case ImportStep.Screenshots:
      return queue.jobs.length ? `開始整理 ${queue.jobs.length} 張` : "開始整理";
    case ImportStep.Parsing:
      return queue.isFinished ? "看看結果" : queue.pauseReason ? "暫停中" : "整理中…";
    case ImportStep.Review:
      return "下一步";
    default:
      return "收進圖鑑";
  }
});
const footerNote = computed(() => {
  switch (flow.step) {
    case ImportStep.Screenshots:
      return queue.parsedBeforeCount
        ? `${queue.screenshots.length} 張裡有 ${queue.parsedBeforeCount} 張之前整理過，會自動跳過`
        : "截圖不會存起來，只記下檔名";
    case ImportStep.Parsing:
      return "全部跑完就能看結果";
    case ImportStep.Review:
      return "這裡改的會一起收進去，之後也能在卡片裡改";
    default:
      return "收進去後回到圖鑑";
  }
});
</script>

<template>
  <div class="min-h-svh bg-map-grid">
    <ImportHeader :step="flow.step" @leave="leave" />

    <main class="pb-28">
      <section class="border-b border-line/70 bg-surface/50">
        <div class="mx-auto min-h-[calc(100svh-15rem)] max-w-6xl px-4 py-8 sm:px-8 sm:py-10 lg:px-10">
          <Transition name="mf-step" mode="out-in" @after-leave="scrollToTop">
            <PasscodeStep v-if="isPasscodeStep" :form="passcodeForm" />
            <ScreenshotStep v-else-if="flow.step === ImportStep.Screenshots" :queue="queue" />
            <ParsingStep v-else-if="flow.step === ImportStep.Parsing" :queue="queue" />
            <ReviewStep v-else-if="flow.step === ImportStep.Review" :preview="preview" :jobs="queue.doneJobs" @view-screenshot="viewingScreenshot = $event" />
            <ConfirmStep v-else :preview="preview" :is-demo="store.isDemo.value" :skipped-count="queue.parsedBeforeCount" />
          </Transition>
        </div>
      </section>
    </main>

    <Transition name="mf-overlay">
      <ShotViewer v-if="viewingScreenshot" :src="viewingScreenshot.url" :name="viewingScreenshot.name" @close="viewingScreenshot = null" />
    </Transition>

    <footer v-if="!isPasscodeStep" class="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 shadow-toast backdrop-blur">
      <div class="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-8 lg:px-10">
        <p class="hidden flex-1 text-caption text-ink-subtle sm:block">{{ footerNote }}</p>
        <button type="button" class="flex-1 rounded-full border border-line-strong bg-surface px-5 py-2.5 text-sm font-semibold text-ink-muted hover:bg-canvas sm:flex-none" @click="flow.goBack">{{ backLabel }}</button>
        <PrimaryButton :disabled="!flow.canGoNext" class="flex-[2] px-6 py-2.5 transition duration-200 ease-standard sm:flex-none" @click="goNext">{{ nextLabel }}</PrimaryButton>
      </div>
    </footer>
  </div>
</template>
