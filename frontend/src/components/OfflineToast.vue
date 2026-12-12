<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";

const offline = ref(!navigator.onLine);
const update = () => (offline.value = !navigator.onLine);
onMounted(() => {
  window.addEventListener("online", update);
  window.addEventListener("offline", update);
});
onBeforeUnmount(() => {
  window.removeEventListener("online", update);
  window.removeEventListener("offline", update);
});
</script>

<template>
  <Transition
    enter-from-class="translate-y-4 opacity-0"
    leave-to-class="translate-y-4 opacity-0"
    enter-active-class="transition duration-200 ease-standard"
    leave-active-class="transition duration-200 ease-standard"
  >
    <div
      v-if="offline"
      role="status"
      class="fixed inset-x-4 bottom-24 z-50 mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-ink px-4 py-3 text-sm text-white shadow-toast sm:rounded-full lg:bottom-5"
    >
      <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/15" aria-hidden="true">⚡</span>
      <span class="min-w-0 flex-1">目前沒有網路。圖鑑還是可以看、可以改，AI 整理先暫停。</span>
    </div>
  </Transition>
</template>
