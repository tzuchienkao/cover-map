<script setup lang="ts">
// 使用統計：說明收什麼、不收什麼，兩層各一個開關（訪客體驗預設開，資料管理同意才開）
import { ref } from "vue";
import { analytics } from "../analytics";
import { useModal } from "../composables/modal";
import MfIcon from "./MfIcon.vue";

const emit = defineEmits<{ close: [] }>();
const { consent } = analytics;
const panel = ref<HTMLElement | null>(null);
useModal(panel, () => emit("close"));

const checked = (e: Event) => (e.target as HTMLInputElement).checked;
</script>

<template>
  <div class="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 sm:items-center sm:p-6" @click.self="emit('close')">
    <section
      ref="panel"
      data-modal-layer
      role="dialog"
      aria-modal="true"
      aria-labelledby="analytics-title"
      tabindex="-1"
      class="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-[28px] bg-surface text-ink shadow-overlay outline-none sm:max-w-md sm:rounded-[28px]"
    >
      <header class="flex items-center gap-3 bg-cover-50 py-4 pl-6 pr-4">
        <h2 id="analytics-title" class="min-w-0 flex-1 text-lg font-bold text-ink">使用統計</h2>
        <button type="button" aria-label="關閉" class="rounded-full p-2 text-ink-subtle hover:bg-surface hover:text-ink" @click="emit('close')"><MfIcon name="close" cls="h-5 w-5" /></button>
      </header>
      <div class="space-y-4 overflow-y-auto px-6 py-5 text-sm">
        <p class="text-ink-muted">我們用 Google Analytics 看哪些功能有人用。只記操作，<b class="text-ink">不含保險公司、險種、金額、筆記、截圖或檔名</b>。</p>
        <label class="flex cursor-pointer items-start gap-3 rounded-2xl bg-canvas px-4 py-3">
          <input type="checkbox" role="switch" :checked="consent.visit" class="mt-0.5 h-4 w-4 shrink-0 accent-cover-600" @change="analytics.setConsent({ visit: checked($event) })" />
          <span>
            <b class="block text-ink">瀏覽與範例</b>
            <span class="text-caption text-ink-muted">看了哪些頁面、在範例裡點了哪張卡片。關掉就完全不送任何統計。</span>
          </span>
        </label>
        <label class="flex items-start gap-3 rounded-2xl bg-canvas px-4 py-3" :class="consent.visit ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'">
          <input type="checkbox" role="switch" :checked="consent.visit && consent.data === 'granted'" :disabled="!consent.visit" class="mt-0.5 h-4 w-4 shrink-0 accent-cover-600" @change="analytics.setConsent({ data: checked($event) ? 'granted' : 'denied' })" />
          <span>
            <b class="block text-ink">資料管理功能</b>
            <span class="text-caption text-ink-muted">有沒有用到備份、還原、清空和編輯。不會記是哪一張卡片。</span>
          </span>
        </label>
        <p class="text-caption text-ink-subtle">改了馬上生效，選擇只記在這個瀏覽器。</p>
      </div>
      <div class="border-t border-line px-6 py-4">
        <button type="button" class="w-full rounded-full bg-module-600 px-4 py-2.5 text-sm font-semibold text-white shadow-card hover:bg-module-700" @click="emit('close')">好了</button>
      </div>
    </section>
  </div>
</template>
