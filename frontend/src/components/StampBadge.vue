<script setup lang="ts">
// 印章：燈號、讀取結果等狀態。角度與位置由使用的地方用 class 決定
import { STAMP_COLOR_CLASSES, type StampColor } from "./card-styles";

withDefaults(defineProps<{ color: StampColor; size?: keyof typeof SIZE_CLASSES }>(), { size: "caption" });
</script>

<script lang="ts">
const SIZE_CLASSES = { caption: "px-2 text-caption", small: "px-2 text-xs", large: "px-2.5 text-sm" } as const;
</script>

<template>
  <span class="rounded-full border-2 bg-surface py-0.5 font-bold" :class="[SIZE_CLASSES[size], STAMP_COLOR_CLASSES[color]]"><slot /></span>
</template>
