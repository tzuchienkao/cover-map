<script setup lang="ts">
// 卡片上緣的紙膠帶裝飾；外層要有 relative
import { TAPE_COLOR_CLASSES, type TapeColor } from "./card-styles";

withDefaults(defineProps<{ color: TapeColor; placement?: keyof typeof PLACEMENT_CLASSES; size?: keyof typeof SIZE_CLASSES }>(), {
  placement: "center",
  size: "medium",
});
</script>

<script lang="ts">
const PLACEMENT_CLASSES = {
  center: "left-1/2 -translate-x-1/2 -rotate-3",
  left: "left-10 -rotate-3",
  /** 比 left 再往內一點，避開標題列的圖示 */
  inset: "left-12 -rotate-3",
  right: "right-10 rotate-3",
} as const;
const SIZE_CLASSES = { small: "-top-2 h-4 w-10", medium: "-top-2.5 h-5 w-14", wide: "-top-2.5 h-5 w-16" } as const;
</script>

<template>
  <span class="absolute z-10 rounded-sm" :class="[PLACEMENT_CLASSES[placement], SIZE_CLASSES[size], TAPE_COLOR_CLASSES[color]]" aria-hidden="true" />
</template>
