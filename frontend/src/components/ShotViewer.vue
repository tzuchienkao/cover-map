<script setup lang="ts">
// 看截圖：放大顯示這次放進來的縮圖（只在記憶體裡，不存檔）
import MfIcon from "./MfIcon.vue";
import ModalPanel from "./ModalPanel.vue";

defineProps<{ src: string; name: string }>();
const emit = defineEmits<{ close: [] }>();
</script>

<template>
  <ModalPanel
    layout="viewer"
    tag="figure"
    :aria-label="`截圖 ${name}`"
    class="flex max-h-full w-full max-w-2xl flex-col overflow-hidden rounded-[20px] bg-surface shadow-overlay"
    @close="emit('close')"
  >
    <figcaption class="flex items-center gap-3 border-b border-line px-4 py-2.5">
      <span class="min-w-0 flex-1 truncate text-sm font-semibold text-ink sm:overflow-visible sm:whitespace-normal sm:break-all">{{ name }}</span>
      <button type="button" aria-label="關閉" class="rounded-full p-1.5 text-ink-subtle hover:bg-canvas hover:text-ink" @click="emit('close')"><MfIcon name="close" cls="h-5 w-5" /></button>
    </figcaption>
    <div class="min-h-0 flex-1 overflow-auto bg-canvas">
      <img :src="src" :alt="name" class="mx-auto block h-auto max-w-full" />
    </div>
  </ModalPanel>
</template>
