<script setup lang="ts">
// 彈窗與抽屜的共用外框：背景遮罩、Esc 與點背景關閉、鎖住捲動與焦點（見 composables/modal.ts）。
// class 與 aria-* 會套在面板上；要疊在面板上面的彈窗放 overlay slot。
import { ref } from "vue";
import { useModal } from "../composables/modal";

defineOptions({ inheritAttrs: false });
withDefaults(defineProps<{ layout: keyof typeof LAYOUT_CLASSES; tag?: string; role?: "dialog" | "alertdialog" }>(), { tag: "section", role: "dialog" });
const emit = defineEmits<{ close: [] }>();

const panel = ref<HTMLElement | null>(null);
useModal(panel, () => emit("close"));
defineExpose({ focus: () => panel.value?.focus() });
</script>

<script lang="ts">
const LAYOUT_CLASSES = {
  /** 小彈窗：手機貼底、桌機置中；可以疊在 sheet 或 drawer 上 */
  dialog: { root: "z-50 flex items-end justify-center sm:items-center sm:p-6", backdrop: "bg-ink/40", panel: "relative" },
  /** 大面板：位置同 dialog，背景模糊 */
  sheet: { root: "z-40 flex items-end justify-center sm:items-center sm:p-6", backdrop: "bg-ink/40 backdrop-blur-[2px]", panel: "relative" },
  /** 抽屜：手機全螢幕、桌機靠右 */
  drawer: { root: "z-40", backdrop: "bg-ink/40 backdrop-blur-[2px]", panel: "absolute inset-0 sm:inset-y-0 sm:left-auto sm:right-0" },
  /** 看圖：一律置中，背景較深 */
  viewer: { root: "z-50 flex items-center justify-center p-4", backdrop: "bg-ink/70 backdrop-blur-[2px]", panel: "relative" },
} as const;
</script>

<template>
  <div class="fixed inset-0" :class="LAYOUT_CLASSES[layout].root">
    <!-- 背景和面板分開放：在面板裡拖曳選字、到背景才放開時，不會被當成點背景而關掉 -->
    <div class="absolute inset-0" :class="LAYOUT_CLASSES[layout].backdrop" @click="emit('close')" />
    <component :is="tag" ref="panel" data-modal-layer :role="role" aria-modal="true" tabindex="-1" class="outline-none" :class="LAYOUT_CLASSES[layout].panel" v-bind="$attrs">
      <slot />
    </component>
    <slot name="overlay" />
  </div>
</template>
