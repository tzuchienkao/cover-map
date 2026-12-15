<script setup lang="ts">
// 保障金字塔：頂 1／中 2／底 4（寬度 1:2:4），右側責任支柱；手機底層改 2×2，支柱排到最下方
import { computed } from "vue";
import { blockRules } from "../domain/rules";
import { formatShort, TONE_WORD, viewBlock } from "../domain/status";
import { BLOCK_DEFINITIONS, PILLAR, TIERS, type BlockId, type CoverBlock } from "../types/cover";
import CoverCard from "./CoverCard.vue";
import StarHeading from "./StarHeading.vue";

const props = withDefaults(defineProps<{ blocks: CoverBlock[]; interactive?: boolean; highlight?: BlockId[] }>(), {
  interactive: true,
  highlight: () => [],
});
defineEmits<{ select: [id: BlockId] }>();

const LAYOUT = {
  top: { width: "w-[34%] sm:w-1/4", cols: "grid-cols-1" },
  mid: { width: "w-[68%] sm:w-1/2", cols: "grid-cols-2" },
  base: { width: "w-full", cols: "grid-cols-2 max-sm:gap-y-6 sm:grid-cols-4" },
};

function card(id: BlockId) {
  const block = props.blocks.find((b) => b.id === id)!;
  const def = BLOCK_DEFINITIONS[id];
  const v = viewBlock(block);
  const recheck = v.tone !== "gap" && blockRules(block).length > 0;
  const value = v.tone === "gap" ? undefined : formatShort(v.current, def.unit);
  const label = `No.${String(def.no).padStart(2, "0")}`;
  return {
    id,
    label,
    title: def.label,
    desc: def.desc,
    icon: def.icon,
    seed: def.no,
    tone: v.tone,
    level: v.level,
    value,
    recheck,
    glow: props.highlight.includes(id),
    ariaLabel:
      v.tone === "gap"
        ? `${def.label}，還沒收集`
        : `${def.label}，${value}，${TONE_WORD[v.tone]}${recheck ? "，要再確認" : ""}`,
  };
}

const tiers = computed(() => TIERS.map((t) => ({ ...t, ...LAYOUT[t.tier], cards: t.ids.map(card) })));
const pillar = computed(() => card(PILLAR.id));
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
