<script setup lang="ts">
// P-2 圖鑑主畫面（含範例模式 DemoBanner、P-6A 空圖鑑）；P-3、P-5 以疊層開在上面
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { track } from "../analytics";
import CoverPyramid from "../components/CoverPyramid.vue";
import DataDrawer from "../components/DataDrawer.vue";
import EditBlockSheet from "../components/EditBlockSheet.vue";
import MfFooter from "../components/MfFooter.vue";
import MfHeader from "../components/MfHeader.vue";
import MfIcon from "../components/MfIcon.vue";
import PaperTape from "../components/PaperTape.vue";
import PrimaryButton from "../components/PrimaryButton.vue";
import ProgressSlots from "../components/ProgressSlots.vue";
import StampBadge from "../components/StampBadge.vue";
import StarHeading from "../components/StarHeading.vue";
import { CARD_GLOW_MS } from "../constants/limits";
import { DEMO_ROUTE, OverlayValue, QueryKey, RoutePath } from "../constants/routes";
import { useOverlay } from "../composables/overlay";
import { useCoverStore } from "../stores/cover";
import { BLOCK_DEFINITIONS, BLOCK_IDS, type BlockId } from "../types/cover";

const store = useCoverStore();
const { doc, isDemo, isEmpty, summary, state } = store;
const edit = useOverlay(QueryKey.Edit);
const data = useOverlay(QueryKey.Data);

const editId = computed(() => {
  const v = edit.value.value;
  return v && (BLOCK_IDS as readonly string[]).includes(v) ? (v as BlockId) : null;
});

const subtitle = computed(() => {
  if (isDemo.value) return "範例資料 · 開始收集後會換成你的";
  if (state.saveError) return "改動沒有存到";
  const at = state.savedAt;
  if (!at || isEmpty.value) return "自動存在這台裝置";
  const today = new Date().toDateString() === at.toDateString();
  const time = at.toLocaleTimeString("zh-TW", { hour: "2-digit", minute: "2-digit", hour12: false });
  const day = today ? "今天" : at.toLocaleDateString("zh-TW", { month: "numeric", day: "numeric" });
  return `自動存在這台裝置 · ${day} ${time}`;
});

// 剛從 P-4 收進圖鑑：更新的卡亮一下（約 3 秒），並用 live region 告訴讀螢幕的使用者
const highlight = ref<BlockId[]>([]);
const updatedNote = ref("");
let glowTimer: ReturnType<typeof setTimeout> | undefined;
onMounted(() => {
  const ids = store.takeRecentlyUpdated();
  if (!ids.length) return;
  highlight.value = ids;
  updatedNote.value = `收進圖鑑了，更新了 ${ids.length} 張卡片：${ids.map((id) => BLOCK_DEFINITIONS[id].label).join("、")}`;
  glowTimer = setTimeout(() => (highlight.value = []), CARD_GLOW_MS);
});
onBeforeUnmount(() => clearTimeout(glowTimer));

// 使用統計：已經有自己資料的圖鑑不記「加入保單」；自己的圖鑑也不記點了哪張卡
function trackAdd() {
  if (isDemo.value) track("add_click", { entry: "demo" });
  else if (isEmpty.value) track("add_click", { entry: "empty" });
}
function openCard(id: BlockId) {
  if (isDemo.value) track("demo_card_open", { card_id: id });
  edit.open(id);
}

const remaining = computed(() => summary.value.total - summary.value.collected);
</script>

<template>
  <div class="min-h-svh bg-map-grid">
    <MfHeader :subtitle="subtitle">
      <div class="hidden items-center gap-2 lg:flex">
        <PrimaryButton :to="RoutePath.AddPolicy" class="px-5 py-2 transition duration-200 ease-standard" @click="trackAdd">＋ 加入保單</PrimaryButton>
        <button type="button" class="rounded-full px-4 py-2 text-sm font-semibold text-ink-muted hover:bg-canvas" @click="data.open()">我的資料</button>
      </div>
    </MfHeader>

    <main class="pb-28 lg:pb-4">
      <section class="border-b border-line/70 bg-surface/50">
        <div class="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8 lg:px-10">
          <!-- DemoBanner -->
          <div v-if="isDemo" role="note" class="relative mb-8 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-[20px] bg-surface py-3.5 pl-5 pr-4 shadow-card ring-1 ring-line">
            <PaperTape color="star" placement="left" />
            <StampBadge color="demo" size="large" class="shrink-0 -rotate-6">範例</StampBadge>
            <p class="min-w-0 flex-1 text-sm text-ink-muted"><b class="text-ink">這是範例圖鑑</b>，數字都是假的，隨便點都沒關係，也不會用到 AI 額度。</p>
            <PrimaryButton :to="RoutePath.AddPolicy" class="w-full px-5 py-2 text-center sm:w-auto" @click="trackAdd">開始收集我的 →</PrimaryButton>
          </div>

          <div v-if="state.saveError" role="alert" class="mb-8 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-[20px] border-2 border-gap-line bg-gap-bg px-5 py-3.5">
            <p class="min-w-0 flex-1 basis-60 text-sm text-gap-text"><b>剛剛的改動沒有存到。</b>可能是這台裝置的儲存空間滿了，或瀏覽器不讓網站存資料。關掉分頁前，請先下載備份。</p>
            <PrimaryButton class="w-full px-5 py-2 sm:w-auto" @click="data.open()">去下載備份</PrimaryButton>
          </div>

          <!-- P-6A 空圖鑑 -->
          <div v-if="isEmpty" class="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
            <div>
              <p class="text-caption font-semibold text-module-700">我的保障圖鑑 <span class="ml-1 inline-block rounded-full bg-module-50 px-2 py-0.5 font-semibold text-module-700 ring-1 ring-module-200">商業保險</span></p>
              <h2 class="mt-1 text-[26px] font-bold text-ink sm:text-[30px]">收集到 <span class="tabular-nums text-ink-subtle">0</span><span class="text-ink-subtle"> / {{ summary.total }}</span> 張</h2>
              <p class="mt-1 text-sm text-ink-muted">圖鑑還是空白的，從第一張開始吧。</p>
              <ProgressSlots class="mt-4 max-w-xs" :missing="summary.missingNos" />
            </div>
            <div class="relative -rotate-[0.5deg] rounded-[20px] bg-surface p-4 shadow-card ring-1 ring-line">
              <PaperTape color="star" />
              <StarHeading align="left">從這裡開始</StarHeading>
              <div class="grid gap-2">
                <RouterLink :to="RoutePath.AddPolicy" @click="trackAdd" class="flex items-center gap-3 rounded-2xl bg-module-600 px-4 py-3 text-left text-white shadow-card transition duration-200 ease-standard hover:bg-module-700">
                  <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/20"><MfIcon name="phone" cls="h-5 w-5" /></span>
                  <span><b class="block text-sm">放保單截圖</b><span class="text-caption text-white/80">AI 幫你分到 {{ summary.total }} 張卡片裡</span></span>
                </RouterLink>
                <RouterLink :to="DEMO_ROUTE" @click="track('demo_start', { entry: 'empty' })" class="flex items-center gap-3 rounded-2xl bg-surface px-4 py-3 text-left ring-1 ring-line transition duration-200 ease-standard hover:ring-module-300">
                  <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-cover-50 text-module-600"><MfIcon name="book" cls="h-5 w-5" /></span>
                  <span><b class="block text-sm">先看看範例</b><span class="text-caption text-ink-subtle">用假資料看看圖鑑長什麼樣子</span></span>
                </RouterLink>
                <button type="button" class="flex items-center gap-3 rounded-2xl bg-surface px-4 py-3 text-left ring-1 ring-line transition duration-200 ease-standard hover:ring-module-300" @click="data.open(OverlayValue.Restore)">
                  <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-cover-50 text-module-600"><MfIcon name="upload" cls="h-5 w-5" /></span>
                  <span><b class="block text-sm">從備份還原</b><span class="text-caption text-ink-subtle">之前下載過備份檔的話</span></span>
                </button>
              </div>
              <p class="mt-3 text-caption text-ink-subtle">也可以直接點下面任何一張空白卡片，自己填金額。</p>
            </div>
          </div>

          <!-- CollectionHeader -->
          <div v-else class="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p class="text-caption font-semibold text-module-700">{{ isDemo ? "範例圖鑑" : "我的保障圖鑑" }} <span class="ml-1 inline-block rounded-full bg-module-50 px-2 py-0.5 font-semibold text-module-700 ring-1 ring-module-200">商業保險</span></p>
              <h2 class="mt-1 text-[26px] font-bold text-ink sm:text-[30px]">
                收集到 <span class="tabular-nums text-module-600">{{ summary.collected }}</span><span class="text-ink-subtle"> / {{ summary.total }}</span> 張
              </h2>
              <p v-if="remaining > 0" class="mt-1 text-sm text-ink-muted">
                再收集
                <span class="relative font-bold text-ink">{{ remaining }} 張<svg class="absolute -bottom-1 left-0 h-2 w-full text-star" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><path d="M2 7 Q 30 2, 55 6 T 98 5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" /></svg></span>
                就集滿了
              </p>
              <p v-else class="mt-1 text-sm text-ink-muted">{{ summary.total }} 張都收集到了，看看哪幾張還有點少。</p>
            </div>
            <div class="w-full sm:w-72">
              <ProgressSlots :missing="summary.missingNos" />
              <div class="mt-2 flex justify-between text-caption text-ink-subtle">
                <span><b class="text-ok-text">{{ summary.ok }}</b> 夠了 · <b class="text-low-text">{{ summary.low }}</b> 有點少 · <b class="text-gap-text">{{ summary.gap }}</b> 還缺</span>
                <span>點卡片可修改</span>
              </div>
            </div>
          </div>

          <CoverPyramid :class="isEmpty ? 'mt-10' : 'mt-6'" :blocks="doc.blocks" :highlight="highlight" @select="openCard" />
          <p class="sr-only" role="status">{{ updatedNote }}</p>
        </div>
      </section>

      <MfFooter />
    </main>

    <!-- 手機底部動作列 -->
    <nav class="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 px-4 py-3 shadow-toast backdrop-blur lg:hidden" aria-label="主要操作">
      <div class="mx-auto flex max-w-lg gap-2">
        <PrimaryButton flat :to="RoutePath.AddPolicy" class="flex-1 py-2.5 text-center" @click="trackAdd">＋ 加入保單</PrimaryButton>
        <button type="button" class="rounded-full border border-line-strong px-4 py-2.5 text-sm font-semibold text-ink-muted" @click="data.open()">我的資料</button>
      </div>
    </nav>

    <Transition name="mf-overlay"><EditBlockSheet v-if="editId" :key="editId" :block-id="editId" @close="edit.close()" /></Transition>
    <Transition name="mf-overlay"><DataDrawer v-if="data.value.value" :initial="data.value.value" @close="data.close()" /></Transition>
  </div>
</template>
