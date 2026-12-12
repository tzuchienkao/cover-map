<script setup lang="ts">
withDefaults(defineProps<{ align?: "center" | "left"; tag?: "h2" | "h3" }>(), { align: "center", tag: "h3" });
</script>

<template>
  <component :is="tag" class="mb-3 flex items-center gap-1.5 text-sm font-bold text-ink-muted" :class="align === 'center' && 'justify-center'">
    <span class="text-star" aria-hidden="true">✦</span><slot />
  </component>
</template>
