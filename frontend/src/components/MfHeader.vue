<script setup lang="ts">
// 頁首：Logo、標題、副標，右側操作區（slot）
import { RoutePath } from "../constants/routes";

withDefaults(defineProps<{ title?: string; subtitle?: string; max?: string; sticky?: boolean; titleTag?: "h1" | "p" }>(), {
  titleTag: "h1",
  title: "CoverMap 保障圖鑑",
  max: "max-w-6xl",
  sticky: true,
});
</script>

<template>
  <header class="z-30 border-b border-line/70 bg-surface/90 backdrop-blur" :class="sticky && 'sticky top-0'">
    <div class="mx-auto flex items-center gap-3 px-4 py-3 sm:px-6" :class="max">
      <slot name="lead" />
      <RouterLink :to="RoutePath.Landing" class="shrink-0" aria-label="回首頁"><img src="/brand/icon-01-covermap.svg" alt="" class="h-10 w-10" /></RouterLink>
      <div class="min-w-0">
        <component :is="titleTag" class="truncate text-lg font-bold tracking-tight text-ink">{{ title }}</component>
        <p v-if="subtitle" class="text-caption text-ink-subtle" :class="$slots.lead ? '' : 'hidden sm:block'">{{ subtitle }}</p>
      </div>
      <div class="ml-auto flex items-center gap-2"><slot /></div>
    </div>
  </header>
</template>
