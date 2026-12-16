<script setup lang="ts">
// P-1 首次進入：只在沒有自己的資料時出現（有資料由 router 直接轉到圖鑑，OQ1）
import { ref } from "vue";
import { analytics, track } from "../analytics";
import { PYRAMID_LAYOUT } from "../components/card-styles";
import CoverCard from "../components/CoverCard.vue";
import MfFooter from "../components/MfFooter.vue";
import MfHeader from "../components/MfHeader.vue";
import ProgressSlots from "../components/ProgressSlots.vue";
import StarHeading from "../components/StarHeading.vue";
import type { IconName } from "../components/icons";
import { DEMO_ROUTE, RoutePath } from "../constants/routes";
import { formatCardNumber } from "../domain/card-view-model";
import { Tone } from "../domain/status";
import { BLOCK_DEFINITIONS, BLOCK_IDS, PyramidTier, type BlockId } from "../types/cover";

type Preview = { id: BlockId; value?: string; tone: Tone; level?: number; recheck?: boolean };

// 示意：已收集長照、醫療、住院，其他是空卡位，重大傷病正要放進來（數字與範例一致）
const rows: { width: string; cols: string; cards: Preview[] }[] = [
  { ...PYRAMID_LAYOUT[PyramidTier.Top], cards: [{ id: "long_term_care", value: "1.2 萬/月", tone: Tone.Low, level: 1 }] },
  { ...PYRAMID_LAYOUT[PyramidTier.Mid], cards: [{ id: "critical_illness", tone: Tone.Gap }, { id: "cancer", tone: Tone.Gap }] },
  {
    ...PYRAMID_LAYOUT[PyramidTier.Base],
    cards: [
      { id: "medical_expense", value: "30 萬", tone: Tone.Ok, level: 3 },
      { id: "hospital_daily", value: "2,000/日", tone: Tone.Low, level: 2, recheck: true },
      { id: "accident_medical", tone: Tone.Gap },
      { id: "accident_disability", tone: Tone.Gap },
    ],
  },
];
const total = BLOCK_IDS.length;
const collected = rows.flatMap((r) => r.cards).filter((c) => c.tone !== Tone.Gap).map((c) => c.id);
const missingNos = BLOCK_IDS.filter((id) => !collected.includes(id)).map((id) => BLOCK_DEFINITIONS[id].no);

type InfoCard = { icon: IconName; title: string; desc: string };
const privacyEl = ref<HTMLElement | null>(null);

const steps: InfoCard[] = [
  { icon: "phone", title: "截圖保單", desc: "打開保險 App 或保險存摺，截下保單頁面，幾張都可以。記得先把個資遮起來。" },
  { icon: "spark", title: "AI 幫你分類", desc: `自動整理成 ${total} 張卡片。看不太準的，會圈起來請你再確認。` },
  { icon: "book", title: "收集成圖鑑", desc: "夠了、有點少、還缺，一看就懂。點卡片就能修改。" },
];
const privacy: InfoCard[] = [
  { icon: "lock", title: "只存在你的裝置", desc: "資料放在這台裝置的瀏覽器裡，不用註冊，我們也沒有資料庫。" },
  { icon: "image", title: "截圖不留存", desc: "截圖只在 AI 整理時送出一次，整理完就不會保存。" },
  { icon: "trash", title: "想刪就刪", desc: "可以隨時匯出備份，或一鍵清除全部資料。" },
];
</script>

<template>
  <div class="min-h-svh bg-map-grid">
    <MfHeader title-tag="p">
      <a href="#privacy" class="rounded-full px-4 py-2 text-sm font-semibold text-ink-muted hover:bg-canvas" @click.prevent="privacyEl?.scrollIntoView({ behavior: 'smooth' })">資料放哪裡？</a>
    </MfHeader>

    <main>
      <section class="flex overflow-x-clip border-b border-line/70 bg-surface/50 lg:min-h-[calc(100svh-65px-7rem)] lg:items-center">
        <div class="mx-auto w-full max-w-6xl px-5 py-10 sm:px-10 sm:py-14">
          <div class="grid items-center gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <div>
              <p class="text-caption font-semibold text-module-700">CoverMap 保障圖鑑</p>
              <h1 class="mt-2 text-[30px] font-bold leading-snug tracking-tight text-ink sm:text-[40px]">
                {{ total }} 張卡片，<br />你<span class="relative whitespace-nowrap text-module-600">收集到幾張<svg class="absolute -bottom-1.5 left-0 h-2.5 w-full text-star" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><path d="M2 7 Q 30 2, 55 6 T 98 5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" /></svg></span>？
              </h1>
              <p class="mt-5 max-w-md text-base leading-relaxed text-ink-muted sm:text-lg">每一種保障都是一張卡片。把保單截圖丟進來，幫你把卡片一張張貼上去，還缺哪張一眼就知道。</p>
              <div class="mt-6 flex max-w-xs items-center gap-3">
                <ProgressSlots class="flex-1" :missing="missingNos" />
                <span class="text-caption font-semibold text-ink-muted">{{ collected.length }} / {{ total }}</span>
              </div>
              <p class="mt-6 max-w-md text-sm leading-relaxed text-ink-muted">這一版只看<b class="text-ink">商業保險</b>，也就是跟保險公司買的保單。<span class="inline-block">勞保、健保、車險、火險先不用放。</span></p>
              <div class="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
                <RouterLink :to="DEMO_ROUTE" @click="track('demo_start', { entry: 'landing' })" class="inline-flex items-center justify-center gap-2 rounded-full bg-module-600 px-7 py-3.5 text-base font-semibold text-white shadow-card transition duration-200 ease-standard hover:bg-module-700">先看看範例 <span aria-hidden="true">→</span></RouterLink>
                <RouterLink :to="RoutePath.AddPolicy" @click="track('add_click', { entry: 'landing' })" class="inline-flex items-center justify-center rounded-full px-5 py-3 text-sm font-semibold text-ink-muted hover:bg-surface hover:text-ink">直接整理我的保單</RouterLink>
              </div>
              <p class="mt-3 text-caption text-ink-subtle">範例用的是假資料，隨便點都沒關係。AI 整理保單需要通關密碼。</p>
            </div>

            <div class="relative pt-10 lg:pt-0" aria-hidden="true">
              <div class="space-y-4">
                <div v-for="(r, ri) in rows" :key="ri" class="mx-auto" :class="r.width">
                  <div class="grid gap-3 sm:gap-4" :class="r.cols">
                    <CoverCard
                      v-for="c in r.cards"
                      :key="c.id"
                      :label="formatCardNumber(c.id)"
                      :title="BLOCK_DEFINITIONS[c.id].label"
                      :desc="BLOCK_DEFINITIONS[c.id].desc"
                      :icon="BLOCK_DEFINITIONS[c.id].icon"
                      :seed="BLOCK_DEFINITIONS[c.id].no"
                      :tone="c.tone"
                      :value="c.value"
                      :level="c.level"
                      :recheck="c.recheck"
                      :interactive="false"
                    />
                  </div>
                </div>
              </div>
              <!-- 正要放進來的卡 -->
              <div class="absolute -right-1 -top-2 w-28 rotate-[8deg] drop-shadow-xl sm:-right-4 sm:-top-8 sm:w-44">
                <CoverCard :label="formatCardNumber('critical_illness')" :title="BLOCK_DEFINITIONS.critical_illness.label" :desc="BLOCK_DEFINITIONS.critical_illness.desc" :icon="BLOCK_DEFINITIONS.critical_illness.icon" :seed="0" :tone="Tone.Low" value="30 萬" :level="1" :interactive="false" />
              </div>
            </div>
          </div>
        </div>
      </section>

      <div class="mx-auto max-w-6xl px-4 sm:px-6">
        <section class="mt-10 px-1 sm:px-4">
          <StarHeading align="left" tag="h2">三個步驟就好</StarHeading>
          <ol class="mt-2 grid gap-6 sm:grid-cols-3 sm:gap-5">
            <li v-for="(s, i) in steps" :key="s.title">
              <CoverCard :label="`Step ${i + 1}`" :icon="s.icon" :title="s.title" :desc="s.desc" desc-always tone="info" :seed="i + 1" :interactive="false" />
            </li>
          </ol>
          <div id="privacy" ref="privacyEl" class="mt-12 scroll-mt-24">
            <StarHeading align="left" tag="h2">資料放哪裡？</StarHeading>
          </div>
          <div class="mt-2 grid gap-6 sm:grid-cols-3 sm:gap-5">
            <CoverCard v-for="(s, i) in privacy" :key="s.title" label="" :icon="s.icon" :title="s.title" :desc="s.desc" desc-always tone="info" :seed="i + 4" :interactive="false" />
          </div>
          <p v-if="analytics.enabled" class="mt-6 text-sm text-ink-muted">我們用 Google Analytics 看哪些功能有人用，不含保單內容，可以隨時從頁尾「使用統計」關閉。</p>
        </section>
      </div>
      <MfFooter class="mt-12 border-t border-line/70 pt-5" />
    </main>
  </div>
</template>
