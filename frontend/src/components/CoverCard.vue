<script setup lang="ts">
// CoverCard 解剖（由上到下）：紙膠帶 → 色塊（左上標籤、右上再確認、中央白圓圖示）→ 內文（標題、說明、金額、程度點）→ 右下印章
// review 修正：外層 <article>，可點的卡用蓋滿的 <button>（aria-label 唸重點），不把標題放進 button 裡。
// 紙膠帶與傾斜依 seed（卡片編號）決定，重新渲染也不會變。
import { computed } from "vue";
import MfIcon from "./MfIcon.vue";

export type CardTone = "ok" | "low" | "info" | "gap";

const props = withDefaults(
  defineProps<{
    label: string;
    title: string;
    tone: CardTone;
    seed: number;
    icon?: string;
    desc?: string;
    descAlways?: boolean;
    value?: string;
    level?: number;
    recheck?: boolean;
    tall?: boolean;
    ariaLabel?: string;
    interactive?: boolean;
    /** 剛更新，亮一下 */
    glow?: boolean;
  }>(),
  { interactive: true, level: 0 },
);
defineEmits<{ select: [] }>();

const TONE = {
  ok: { band: "bg-ok-bg", text: "text-ok-text", stamp: "border-ok", dot: "bg-ok", word: "夠了" },
  low: { band: "bg-low-bg", text: "text-low-text", stamp: "border-low", dot: "bg-low", word: "有點少" },
  info: { band: "bg-cover-50", text: "text-module-700", stamp: "", dot: "", word: "" },
} as const;
const TAPE = ["bg-star/35", "bg-cover-200/80", "bg-ok-line/90", "bg-low-line/90"];
const TILT = ["-rotate-1", "rotate-1", "rotate-[0.5deg]", "-rotate-[0.5deg]"];

const tape = computed(() => TAPE[props.seed % 4]);
const tilt = computed(() => TILT[props.seed % 4]);
const t = computed(() => (props.tone === "gap" ? null : TONE[props.tone]));
const bandH = computed(() => (props.tall ? "min-h-20 flex-1" : "h-20 sm:h-[72px]"));
const clickable = computed(() => props.interactive && props.tone !== "info");
</script>

<template>
  <!-- 空卡：還沒收集 -->
  <article
    v-if="tone === 'gap'"
    :class="[tilt, glow && 'card-glow']"
    class="group relative flex h-full w-full flex-col rounded-[20px] border-2 border-dashed border-line-strong bg-surface/70 text-left transition duration-200 ease-standard focus-within:rotate-0 hover:rotate-0 hover:border-gap-line"
  >
    <div
      class="relative flex w-full items-center justify-center rounded-t-[18px] bg-[repeating-linear-gradient(135deg,var(--color-canvas)_0_10px,var(--color-surface)_10px_20px)]"
      :class="bandH"
    >
      <span class="absolute left-3 top-2 text-caption font-semibold tabular-nums text-ink-subtle">{{ label }}</span>
      <span class="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-xl font-bold text-line-strong" aria-hidden="true">?</span>
    </div>
    <div class="flex flex-1 flex-col px-3 pb-3 pt-2">
      <h3 class="font-bold text-ink-muted">{{ title }}</h3>
      <p v-if="desc" class="text-caption text-ink-subtle" :class="!descAlways && 'hidden sm:block'">{{ desc }}</p>
      <p class="mt-auto pt-2 text-caption font-bold text-gap-text">還沒收集 <span v-if="clickable" class="hidden sm:inline-block">· 看看怎麼補 →</span></p>
    </div>
    <button
      v-if="clickable"
      type="button"
      class="absolute inset-0 rounded-[18px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-module-500"
      :aria-label="ariaLabel ?? `${title}，還沒收集`"
      @click="$emit('select')"
    />
  </article>

  <!-- 已收集／說明卡 -->
  <article
    v-else
    :class="[
      tilt,
      clickable && 'hover:-translate-y-1 hover:rotate-0 hover:shadow-hover focus-within:rotate-0',
      recheck && 'outline-2 outline-dashed outline-offset-2 outline-src-uncertain',
      glow && 'card-glow',
    ]"
    class="group relative flex h-full w-full flex-col rounded-[20px] bg-surface text-left shadow-card ring-1 ring-line transition duration-200 ease-standard"
  >
    <span class="absolute -top-2.5 left-1/2 z-10 h-5 w-14 -translate-x-1/2 -rotate-3 rounded-sm" :class="tape" aria-hidden="true" />
    <div class="relative flex w-full items-center justify-center rounded-t-[20px]" :class="[bandH, t!.band]">
      <span class="absolute left-3 top-2 text-caption font-semibold tabular-nums" :class="t!.text">{{ label }}</span>
      <span
        v-if="recheck"
        class="absolute right-2 top-2 rounded-full border border-dashed border-src-uncertain bg-surface px-1.5 text-caption text-ink-muted"
        aria-hidden="true"
      ><span class="sm:hidden">?</span><span class="hidden sm:inline">再確認</span></span>
      <span class="flex h-11 w-11 items-center justify-center rounded-full bg-surface shadow-card" :class="t!.text">
        <MfIcon v-if="icon" :name="icon" />
      </span>
    </div>
    <div class="flex flex-col px-3 pb-3 pt-2" :class="!tall && 'flex-1'">
      <h3 class="font-bold text-ink">{{ title }}</h3>
      <p v-if="desc" class="text-caption text-ink-subtle" :class="!descAlways && 'hidden sm:block'">{{ desc }}</p>
      <p v-if="value" class="mt-1 text-sm font-semibold tabular-nums text-ink-muted">{{ value }}</p>
      <div v-if="t!.word" class="mt-auto flex items-center gap-1 pt-2" aria-hidden="true">
        <i v-for="d in 3" :key="d" class="h-1.5 w-1.5 rounded-full" :class="d <= level ? t!.dot : 'bg-line'" />
      </div>
      <slot />
    </div>
    <span
      v-if="t!.word"
      class="absolute -bottom-2 -right-2 -rotate-12 rounded-full border-2 bg-surface px-2 py-0.5 text-caption font-bold shadow-card"
      :class="[t!.stamp, t!.text]"
      aria-hidden="true"
    >{{ t!.word }}</span>
    <button
      v-if="clickable"
      type="button"
      class="absolute inset-0 rounded-[20px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-module-500"
      :aria-label="ariaLabel ?? title"
      @click="$emit('select')"
    />
  </article>
</template>
