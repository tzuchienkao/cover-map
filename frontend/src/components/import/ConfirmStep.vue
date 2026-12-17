<script setup lang="ts">
// ⑤ 收進圖鑑：看收進去前後的差別，選擇要加進現有的還是整本換掉
import type { ImportPreview } from "../../composables/import-preview";
import { ImportMode } from "../../domain/merge";
import { TONE_WORD } from "../../domain/status";
import { getTiltClass } from "../card-styles";
import CoverCard from "../CoverCard.vue";
import ProgressSlots from "../ProgressSlots.vue";
import StampBadge from "../StampBadge.vue";
import StarHeading from "../StarHeading.vue";
import { IMPORT_MODE_OPTIONS } from "./messages";

defineProps<{ preview: ImportPreview; isDemo: boolean; skippedCount: number }>();
</script>

<template>
  <section>
    <h2 class="text-[26px] font-bold text-ink">收進去之後，圖鑑會變成這樣</h2>
    <div class="mt-4 grid max-w-lg grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 text-sm">
      <span class="text-ink-subtle">現在</span>
      <ProgressSlots class="opacity-50" :missing="preview.beforeSummary.missingNos" />
      <span class="tabular-nums text-ink-subtle">{{ preview.beforeSummary.collected }} / {{ preview.beforeSummary.total }}</span>
      <span class="font-semibold text-ink">收進去</span>
      <ProgressSlots :missing="preview.afterSummary.missingNos" />
      <span class="font-bold tabular-nums text-module-600">{{ preview.afterSummary.collected }} / {{ preview.afterSummary.total }}</span>
    </div>

    <StarHeading align="left" class="mt-10">這 {{ preview.updatedCards.length }} 張卡片會更新</StarHeading>
    <div class="mt-4 grid max-w-3xl grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-5">
      <CoverCard v-for="card in preview.updatedCards" :key="card.id" v-bind="card" :interactive="false" />
    </div>

    <StarHeading align="left" class="mt-10">整本圖鑑</StarHeading>
    <div class="mt-4 grid max-w-3xl grid-cols-2 gap-4 sm:grid-cols-4">
      <div v-for="(count, index) in preview.toneCounts" :key="count.tone" class="relative rounded-[20px] bg-surface p-4 pt-5 shadow-card ring-1 ring-line" :class="getTiltClass(index)">
        <StampBadge :color="count.tone" class="mf-state inline-block -rotate-6">{{ TONE_WORD[count.tone] }}</StampBadge>
        <div class="mt-3 text-number-md font-bold tabular-nums text-ink"><span class="text-base font-medium text-ink-subtle">{{ count.before }} →</span> {{ count.after }} <span class="text-sm font-medium text-ink-subtle">張</span></div>
      </div>
      <div class="relative rounded-[20px] bg-surface p-4 pt-5 shadow-card outline-2 outline-offset-2 outline-dashed outline-src-uncertain ring-1 ring-line" :class="getTiltClass(preview.toneCounts.length)">
        <StampBadge color="uncertain" class="inline-block -rotate-6">再確認</StampBadge>
        <div class="mt-3 text-number-md font-bold tabular-nums text-ink"><span class="text-base font-medium text-ink-subtle">{{ preview.recheckCounts.before }} →</span> {{ preview.recheckCounts.after }} <span class="text-sm font-medium text-ink-subtle">張</span></div>
      </div>
    </div>

    <template v-if="preview.canChooseMode">
      <StarHeading align="left" class="mt-10">要怎麼收進去？</StarHeading>
      <fieldset class="mt-4 grid max-w-3xl gap-4 sm:grid-cols-2">
        <legend class="sr-only">收進圖鑑的方式</legend>
        <label
          v-for="option in IMPORT_MODE_OPTIONS"
          :key="option.mode"
          class="flex cursor-pointer items-start gap-3 rounded-[20px] bg-surface p-4 shadow-card"
          :class="option.mode === preview.mode ? 'ring-2 ring-module-500' : 'ring-1 ring-line'"
        >
          <input type="radio" name="import-mode" :value="option.mode" :checked="option.mode === preview.mode" class="mt-0.5 h-4 w-4 accent-cover-600" @change="preview.setMode(option.mode)" />
          <span><b class="block text-sm text-ink">{{ option.title }}</b><span class="text-caption text-ink-muted">{{ option.description }}</span></span>
        </label>
      </fieldset>
      <p v-if="skippedCount && preview.mode === ImportMode.Replace" role="alert" class="mt-4 max-w-3xl rounded-2xl bg-low-bg px-4 py-3 text-sm text-low-text">
        有 {{ skippedCount }} 張之前整理過的截圖，這次沒有重新讀。整本換掉後，<b>那幾張的保單也會一起清掉</b>。想留著的話，請回到「放截圖」按「再整理一次」，或改選「加進現有的圖鑑」。
      </p>
    </template>
    <p v-else-if="isDemo" class="mt-6 text-caption text-ink-subtle">收進去後會離開範例，回到你自己的圖鑑；範例資料不會被收進去。</p>
    <p class="mt-6 text-caption text-ink-subtle">資料只存在這台裝置的瀏覽器。截圖不會存起來，只記下檔名，用來避免重複整理。</p>
  </section>
</template>
