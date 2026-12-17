<script setup lang="ts">
// 保障金字塔：頂 1／中 2／底 4（寬度 1:2:4），右側責任支柱；手機底層改 2×2，支柱排到最下方
import { computed } from "vue";
import { createCardViewModel } from "../domain/card-view-model";
import { Tone, TONE_WORD } from "../domain/status";
import { findBlock, PILLAR, TIERS, type BlockId, type CoverBlock } from "../types/cover";
import { PYRAMID_LAYOUT } from "./card-styles";
import CoverCard from "./CoverCard.vue";
import StarHeading from "./StarHeading.vue";

const props = withDefaults(defineProps<{ blocks: CoverBlock[]; interactive?: boolean; highlight?: BlockId[] }>(), {
  interactive: true,
  highlight: () => [],
});
defineEmits<{ select: [id: BlockId] }>();

function createPyramidCard(id: BlockId) {
  const card = createCardViewModel(findBlock(props.blocks, id));
  return {
    ...card,
    glow: props.highlight.includes(id),
    ariaLabel:
      card.tone === Tone.Gap
        ? `${card.title}，還沒收集${card.recheck ? "，有保單要再確認" : ""}`
        : `${card.title}，${card.value}，${TONE_WORD[card.tone]}${card.recheck ? "，要再確認" : ""}`,
  };
}

const tiers = computed(() => TIERS.map((t) => ({ ...t, ...PYRAMID_LAYOUT[t.tier], cards: t.ids.map(createPyramidCard) })));
const pillar = computed(() => createPyramidCard(PILLAR.id));
</script>

<template>
  <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_180px] lg:gap-8">
    <div class="space-y-5">
      <section v-for="t in tiers" :key="t.tier" class="mx-auto" :class="t.width">
        <StarHeading>{{ t.name }}</StarHeading>
        <div class="grid gap-3 sm:gap-5" :class="t.cols">
          <CoverCard v-for="c in t.cards" :key="c.id" v-bind="c" :interactive="interactive" @select="$emit('select', c.id)" />
        </div>
      </section>
    </div>
    <section class="mx-auto flex w-[34%] flex-col sm:w-1/4 lg:w-full">
      <StarHeading>{{ PILLAR.name }}</StarHeading>
      <div class="flex-1">
        <CoverCard v-bind="pillar" tall :interactive="interactive" @select="$emit('select', pillar.id)" />
      </div>
    </section>
  </div>
</template>
