<script setup lang="ts">
import { BLOCK_IDS } from "../types/cover";

withDefaults(defineProps<{ total?: number; missing: number[]; size?: string }>(), { total: BLOCK_IDS.length, size: "h-2.5" });
</script>

<template>
  <div class="flex gap-1" role="img" :aria-label="`收集進度 ${total - missing.length}/${total}`">
    <i
      v-for="n in total"
      :key="n"
      class="flex-1 rounded-full"
      :class="[size, missing.includes(n) ? 'border border-dashed border-line-strong bg-surface' : 'bg-module-500']"
    />
  </div>
</template>
