<script setup lang="ts">
// 主要動作按鈕：有 to 就是連結，否則是 button。寬度、內距等版面由使用的地方用 class 決定
import { RouterLink, type RouteLocationRaw } from "vue-router";

withDefaults(
  defineProps<{
    to?: RouteLocationRaw;
    type?: "button" | "submit";
    /** 不可復原的動作（清空） */
    danger?: boolean;
    /** 不要陰影 */
    flat?: boolean;
    large?: boolean;
  }>(),
  { type: "button" },
);
</script>

<template>
  <component
    :is="to ? RouterLink : 'button'"
    :to="to"
    :type="to ? undefined : type"
    class="rounded-full font-semibold text-white disabled:cursor-not-allowed disabled:bg-line-strong disabled:shadow-none"
    :class="[danger ? 'bg-gap hover:bg-gap-text' : 'bg-module-600 hover:bg-module-700', large ? 'text-base' : 'text-sm', !flat && 'shadow-card']"
  >
    <slot />
  </component>
</template>
