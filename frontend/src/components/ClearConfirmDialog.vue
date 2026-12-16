<script setup lang="ts">
// 清空確認：說明範圍與不可復原，預設勾選先下載備份，輸入「清空」才能按。
// 每次開啟都是新元件，輸入框與勾選會重設（review 修正）。
import { computed, ref } from "vue";
import MfIcon from "./MfIcon.vue";
import ModalPanel from "./ModalPanel.vue";
import PrimaryButton from "./PrimaryButton.vue";
import StampBadge from "./StampBadge.vue";

defineProps<{ cards: number; items: number }>();
const emit = defineEmits<{ cancel: []; confirm: [backup: boolean] }>();

const word = ref("");
const backup = ref(true);
const ready = computed(() => word.value.trim() === "清空");
</script>

<template>
  <ModalPanel
    layout="dialog"
    role="alertdialog"
    aria-labelledby="confirm-title"
    class="w-full overflow-hidden rounded-t-[28px] bg-surface shadow-overlay sm:max-w-md sm:rounded-[28px]"
    @close="emit('cancel')"
  >
    <div class="relative flex items-center gap-4 bg-gap-bg py-5 pl-6 pr-24">
      <StampBadge color="gap" class="absolute right-5 top-4 rotate-12 shadow-card">救不回來</StampBadge>
      <span class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-surface text-gap-text shadow-card"><MfIcon name="trash" cls="h-5 w-5" /></span>
      <h2 id="confirm-title" class="text-lg font-bold text-ink">確定要清空整本圖鑑？</h2>
    </div>
    <form class="contents" @submit.prevent="ready && emit('confirm', backup)">
      <div class="space-y-4 px-6 py-5 text-sm">
        <p class="text-ink-muted">會刪掉 <b class="text-ink">{{ cards }} 張卡片、{{ items }} 筆保單</b>和你設定的目標。資料只存在這台裝置，刪了就沒辦法找回來。</p>
        <label class="flex cursor-pointer items-start gap-2.5 rounded-2xl bg-canvas px-3 py-2.5">
          <input v-model="backup" type="checkbox" class="mt-0.5 h-4 w-4 shrink-0 accent-cover-600" />
          <span>清空前先下載一份備份 <span class="text-ink-subtle">（建議）</span></span>
        </label>
        <div>
          <label for="confirm-word" class="block font-semibold text-ink">請輸入「清空」確認</label>
          <input id="confirm-word" v-model="word" type="text" placeholder="清空" autocomplete="off" class="mt-1.5 w-full rounded-full border border-line-strong px-4 py-2.5 outline-none focus:border-gap focus:ring-2 focus:ring-gap-bg" />
        </div>
      </div>
      <div class="flex gap-2 border-t border-line px-6 py-4">
        <button type="button" class="flex-1 rounded-full border border-line-strong px-4 py-2.5 text-sm font-semibold text-ink-muted hover:bg-canvas" @click="emit('cancel')">先不要</button>
        <PrimaryButton type="submit" danger :disabled="!ready" class="flex-[2] px-4 py-2.5">{{ backup ? "下載備份並清空" : "清空" }}</PrimaryButton>
      </div>
    </form>
  </ModalPanel>
</template>
