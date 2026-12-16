<script setup lang="ts">
import { ref } from "vue";
import { analytics } from "../analytics";
import { PRIVACY_DISCLAIMER } from "../constants/content";
import AnalyticsDialog from "./AnalyticsDialog.vue";

const showAnalytics = ref(false);
</script>

<template>
  <footer class="mx-auto mt-8 flex max-w-6xl flex-col gap-2 px-4 pb-10 text-caption text-ink-subtle sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-10">
    <span>{{ PRIVACY_DISCLAIMER }}</span>
    <button v-if="analytics.enabled" type="button" class="self-start font-semibold text-ink-muted underline underline-offset-2 hover:text-ink sm:ml-auto sm:mr-4 sm:self-auto" @click="showAnalytics = true">使用統計</button>
    <span class="inline-flex items-center gap-1.5 self-start py-0.5 pl-1 pr-2 text-ink-muted sm:self-auto">
      <img src="/brand/logo-mapfolio-icon.svg" alt="" class="h-5 w-5" />
      <span class="font-semibold">拾財探集</span>
      <span class="rounded-full border-[1.5px] border-cover-500 bg-white px-1.5 font-semibold tabular-nums text-cover-600">01</span>
    </span>
    <Transition name="mf-overlay"><AnalyticsDialog v-if="showAnalytics" @close="showAnalytics = false" /></Transition>
  </footer>
</template>
