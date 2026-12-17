<script setup lang="ts">
// ② 放截圖：確認遮好個資後才能放；縮圖只在這次顯示，不會存起來
import { computed, ref } from "vue";
import type { ScreenshotQueue } from "../../composables/screenshot-queue";
import { PRIVACY_DISCLAIMER } from "../../constants/content";
import { MAX_SCREENSHOT_COUNT } from "../../constants/limits";
import { isChecked } from "../../utils/dom";
import { getTapeColor, getTiltClass } from "../card-styles";
import MfIcon from "../MfIcon.vue";
import PaperTape from "../PaperTape.vue";
import StampBadge from "../StampBadge.vue";

const props = defineProps<{ queue: ScreenshotQueue }>();

const fileInput = ref<HTMLInputElement | null>(null);
const isDragging = ref(false);

const skippedNotes = computed(() => {
  const { notImage, duplicate, unsupported } = props.queue.skipped;
  return [
    notImage && `${notImage} 個檔案不是圖片，沒有放進來。PDF 請先截圖。`,
    unsupported && `${unsupported} 張圖片這個瀏覽器打不開，請先轉成 JPG 或 PNG（HEIC 可以用 Safari 放）。`,
    duplicate && `${duplicate} 張已經放過了，不用再放。`,
  ].filter(Boolean);
});

const openFilePicker = () => fileInput.value?.click();

async function onFilesPicked(event: Event) {
  const input = event.target as HTMLInputElement;
  await props.queue.addFiles(input.files);
  input.value = ""; // 清掉才能再選同一個檔案
}
function onDragOver() {
  if (props.queue.isPrivacyConfirmed) isDragging.value = true;
}
function onDrop(event: DragEvent) {
  isDragging.value = false;
  props.queue.addFiles(event.dataTransfer?.files);
}
</script>

<template>
  <section>
    <h2 class="text-[26px] font-bold text-ink">把保單截圖放進來</h2>
    <p class="mt-1 text-sm text-ink-muted">保險存摺的總覽頁、各家保單的明細頁都可以。兩種一起放也沒關係，重複的會自動拿掉。</p>
    <p class="mt-1 text-sm text-ink-muted">放跟<b class="text-ink">保險公司</b>買的保單就好，公司幫你保的團保也可以。勞保、健保、車險、火險先不用放。</p>

    <div class="relative mt-8 rounded-[20px] bg-surface p-5 shadow-card ring-1 ring-line sm:p-6">
      <PaperTape color="low" placement="left" size="wide" />
      <div class="flex items-start gap-4">
        <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-low-bg text-lg font-bold text-low-text" aria-hidden="true">!</span>
        <div class="min-w-0 text-sm text-ink">
          <p class="font-bold">放進來之前，先把個資遮起來</p>
          <p class="mt-1 text-ink-muted">姓名、身分證字號、保單號碼、生日、地址、電話。</p>
          <p class="mt-2 font-semibold text-low-text">{{ PRIVACY_DISCLAIMER }}</p>
          <label class="mt-3 flex cursor-pointer items-start gap-2.5 rounded-2xl bg-canvas px-3 py-2.5">
            <input type="checkbox" :checked="queue.isPrivacyConfirmed" class="mt-0.5 h-4 w-4 shrink-0 accent-cover-600" @change="queue.setPrivacyConfirmed(isChecked($event))" />
            <span>我已自行遮蔽機敏資料，並了解上述聲明</span>
          </label>
        </div>
      </div>
    </div>

    <input ref="fileInput" type="file" accept="image/*,.heic,.heif" multiple class="sr-only" tabindex="-1" aria-hidden="true" @change="onFilesPicked" />
    <button
      type="button"
      :disabled="!queue.isPrivacyConfirmed || queue.isFull"
      class="mt-6 flex w-full flex-col items-center justify-center gap-2 rounded-[20px] border-2 border-dashed px-6 py-8 text-center transition duration-200 ease-standard disabled:cursor-not-allowed disabled:opacity-50"
      :class="isDragging ? 'border-module-500 bg-cover-50' : 'border-line-strong bg-[repeating-linear-gradient(135deg,var(--color-canvas)_0_10px,var(--color-surface)_10px_20px)] enabled:hover:border-module-400'"
      @click="openFilePicker"
      @dragover.prevent="onDragOver"
      @dragleave="isDragging = false"
      @drop.prevent="onDrop"
    >
      <span class="flex h-12 w-12 items-center justify-center rounded-full bg-surface text-module-600 shadow-card"><MfIcon name="image" /></span>
      <span class="hidden text-sm font-semibold text-ink sm:block">把截圖拖到這裡，或 <span class="text-module-700 underline">選擇檔案</span></span>
      <span class="text-sm font-semibold text-ink sm:hidden"><span class="text-module-700">從相簿選</span> 或拍照</span>
      <span class="text-caption text-ink-subtle">JPG / PNG / HEIC · 一次最多 {{ MAX_SCREENSHOT_COUNT }} 張 · 會自動壓縮</span>
      <span v-if="!queue.isPrivacyConfirmed" class="rounded-full bg-surface px-3 py-0.5 text-caption font-semibold text-low-text">先勾選上面的聲明，才能放截圖</span>
      <span v-else-if="queue.hasOverflow || queue.isFull" class="rounded-full bg-surface px-3 py-0.5 text-caption font-semibold text-low-text">{{ queue.hasOverflow ? `一次最多 ${MAX_SCREENSHOT_COUNT} 張，多的先不放進來` : `放滿 ${MAX_SCREENSHOT_COUNT} 張了` }}</span>
    </button>

    <div role="status">
      <p v-for="note in skippedNotes" :key="String(note)" class="mt-3 rounded-2xl bg-low-bg px-4 py-2.5 text-sm text-low-text">{{ note }}</p>
    </div>

    <template v-if="queue.screenshots.length">
      <h3 class="mt-10 flex items-center gap-1.5 text-sm font-bold text-ink-muted">
        <span class="text-star" aria-hidden="true">✦</span>放了 {{ queue.screenshots.length }} 張 <span class="font-normal text-ink-subtle">· 縮圖只在這次顯示，不會存起來</span>
      </h3>
      <p v-if="queue.parsedBeforeCount" class="mt-2 text-sm text-ink-muted">
        有 {{ queue.parsedBeforeCount }} 張之前整理過，會自動跳過。<template v-if="!queue.jobs.length">沒有新的截圖可以整理，</template>想重新讀一次，請按那張下面的「再整理一次」。
      </p>
      <ul class="mt-4 grid grid-cols-3 gap-4 sm:grid-cols-6 lg:grid-cols-7">
        <li v-for="(screenshot, index) in queue.screenshots" :key="screenshot.id" class="relative rounded-2xl bg-surface p-1.5 pb-0 shadow-card ring-1 ring-line" :class="[getTiltClass(index), screenshot.parsedBefore && 'opacity-70']">
          <PaperTape :color="getTapeColor(index)" size="small" />
          <img :src="screenshot.url" alt="" class="aspect-[4/5] w-full rounded-xl bg-canvas object-cover object-top" />
          <div class="truncate px-1 py-1.5 text-caption leading-snug text-ink-muted sm:overflow-visible sm:whitespace-normal sm:break-all">{{ screenshot.name }}</div>
          <StampBadge v-if="screenshot.parsedBefore" color="muted" class="absolute left-1/2 top-1/3 -translate-x-1/2 -rotate-12 whitespace-nowrap">整理過</StampBadge>
          <button v-if="screenshot.parsedBefore" type="button" class="w-full pb-2 text-caption font-semibold text-module-700 hover:underline" :aria-label="`再整理一次 ${screenshot.name}`" @click="queue.parseAgain(screenshot)">再整理一次</button>
          <button type="button" class="absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-surface/90 text-xs text-ink-muted shadow-card" :aria-label="`拿掉 ${screenshot.name}`" @click="queue.removeScreenshot(screenshot)">✕</button>
        </li>
        <li v-if="!queue.isFull">
          <button type="button" :disabled="!queue.isPrivacyConfirmed" class="flex aspect-[4/5] w-full flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-line-strong text-ink-subtle enabled:hover:border-module-300 enabled:hover:text-module-700 disabled:cursor-not-allowed disabled:opacity-50" @click="openFilePicker">
            <span class="text-xl" aria-hidden="true">＋</span><span class="text-caption">再放幾張</span>
          </button>
        </li>
      </ul>
    </template>
  </section>
</template>
