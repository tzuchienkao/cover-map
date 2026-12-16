<script setup lang="ts">
import { ICON, type IconName } from "./icons";
withDefaults(defineProps<{ name: IconName; cls?: string }>(), { cls: "h-6 w-6" });
</script>

<template>
  <svg
    viewBox="0 0 24 24"
    :class="cls"
    fill="none"
    stroke="currentColor"
    stroke-width="1.9"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    v-html="ICON[name]"
  />
</template>
