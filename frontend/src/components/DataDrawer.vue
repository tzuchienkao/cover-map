<script setup lang="ts">
// P-5 我的資料：儲存狀態、備份（匯出）、從備份還原（匯入，只做取代，OQ9）、重新開始。
// 這裡處理的一律是使用者自己的資料，不是範例。
import { computed, nextTick, onMounted, ref } from "vue";
import { analytics, track } from "../analytics";
import { useModal } from "../composables/modal";
import { PRIVACY_DISCLAIMER } from "../constants/content";
import { BYTES_PER_KB, BYTES_PER_MB, DOWNLOAD_URL_TTL_MS, MAX_BACKUP_BYTES, STORAGE_QUOTA_MB } from "../constants/limits";
import { OverlayValue } from "../constants/routes";
import { StorageKey } from "../constants/storage";
import { ImportError } from "../domain/schema";
import { summarize } from "../domain/status";
import { useCoverStore } from "../stores/cover";
import { BLOCK_DEFINITIONS, type CoverMapDocument } from "../types/cover";
import ClearConfirmDialog from "./ClearConfirmDialog.vue";
import MfIcon from "./MfIcon.vue";
import StarHeading from "./StarHeading.vue";

const props = defineProps<{ initial: string }>();
const emit = defineEmits<{ close: [] }>();

const store = useCoverStore();
const { state, isDemo, mineIsEmpty } = store;

const mineSummary = computed(() => summarize(state.mine));
const itemCount = (d: CoverMapDocument) => d.blocks.reduce((n, b) => n + b.items.length, 0);
const fmtDate = (iso: string | Date, withTime = true) => {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return withTime ? `${date} ${pad(d.getHours())}:${pad(d.getMinutes())}` : date;
};
const shortDate = (iso: string) => fmtDate(iso, false).slice(5);

const usedBytes = computed(() => {
  void state.savedAt;
  return new Blob([localStorage.getItem(StorageKey.CoverDocument) ?? ""]).size;
});
const usedLabel = computed(() => `${(usedBytes.value / BYTES_PER_MB).toFixed(usedBytes.value < 100 * BYTES_PER_KB ? 2 : 1)} / ${STORAGE_QUOTA_MB} MB`);

const saveNote = computed(() => {
  if (mineIsEmpty.value) return "還沒有自己的資料";
  if (!state.savedAt) return "自動存在這台裝置";
  return `自動存好了 · ${fmtDate(state.savedAt)}`;
});

// ② 備份
const backupName = computed(() => store.exportJson().filename);
function download(trigger: "manual" | "before_clear" = "manual") {
  track("backup_export", { trigger });
  const { filename, text } = store.exportJson();
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_URL_TTL_MS);
}

// ③ 還原
const fileInput = ref<HTMLInputElement | null>(null);
const dragging = ref(false);
const pending = ref<{ name: string; doc: CoverMapDocument } | null>(null);
const importError = ref<{ name: string; message: string } | null>(null);
const pendingSummary = computed(() => (pending.value ? summarize(pending.value.doc) : null));
const diffNote = computed(() => {
  if (!pending.value || mineIsEmpty.value) return "";
  const dc = pendingSummary.value!.collected - mineSummary.value.collected;
  const di = itemCount(pending.value.doc) - itemCount(state.mine);
  if (dc >= 0 && di >= 0) return "";
  const parts = [dc < 0 && `少 ${-dc} 張卡片`, di < 0 && `${-di} 筆保單`].filter(Boolean).join("、");
  return `這份備份的資料比較少，還原後會少 ${parts}。`;
});

async function readFile(file: File | undefined) {
  if (!file) return;
  importError.value = null;
  pending.value = null;
  try {
    if (file.size > MAX_BACKUP_BYTES) throw new ImportError("檔案太大了，這不像是 CoverMap 的備份檔");
    const doc = store.parseBackup(await file.text());
    pending.value = { name: file.name, doc };
  } catch (e) {
    track("backup_restore", { result: "invalid" });
    importError.value = { name: file.name, message: e instanceof ImportError ? e.message : "讀不懂這個檔案" };
  } finally {
    if (fileInput.value) fileInput.value.value = "";
  }
}
function onDrop(e: DragEvent) {
  dragging.value = false;
  readFile(e.dataTransfer?.files?.[0]);
}
function restore() {
  if (!pending.value) return;
  store.replaceWith(pending.value.doc);
  track("backup_restore", { result: "success" });
  emit("close");
}

// ④ 重新開始
const targetsReset = ref(false);
function resetTargets() {
  for (const b of state.mine.blocks) b.target = BLOCK_DEFINITIONS[b.id].defaultTarget;
  targetsReset.value = true;
  track("targets_reset", {});
}
const confirming = ref(false);
function clearAll(backup: boolean) {
  if (backup && !mineIsEmpty.value) download("before_clear");
  track("data_clear", { with_backup: backup });
  store.clearAll();
  confirming.value = false;
  emit("close");
}

const panel = ref<HTMLElement | null>(null);
const restoreSection = ref<HTMLElement | null>(null);
useModal(panel, () => emit("close"));

// 資料管理的使用紀錄：先問再記，回答過就不再問
const answered = ref(false);
function answer(data: "granted" | "denied") {
  analytics.setConsent({ data });
  answered.value = true;
  panel.value?.focus(); // 按鈕會消失，焦點留在抽屜裡
}

onMounted(async () => {
  track("data_open", { entry: props.initial === OverlayValue.Restore ? "restore" : "menu" });
  if (props.initial === OverlayValue.Restore) {
    await nextTick();
    restoreSection.value?.scrollIntoView({ block: "start" });
  }
});
</script>

<template>
  <div class="fixed inset-0 z-40">
    <div class="absolute inset-0 bg-ink/40 backdrop-blur-[2px]" @click="emit('close')" />
    <aside
      ref="panel"
      data-modal-layer
      data-slide="right"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-title"
      tabindex="-1"
      class="absolute inset-0 flex flex-col bg-canvas outline-none sm:inset-y-0 sm:left-auto sm:right-0 sm:w-[440px] sm:rounded-l-[28px] sm:shadow-overlay"
    >
      <header class="flex items-center gap-3 border-b border-line/70 bg-surface/80 px-5 py-4 sm:rounded-tl-[28px]">
        <span class="flex h-10 w-10 items-center justify-center rounded-full bg-cover-50 text-module-600"><MfIcon name="book" cls="h-5 w-5" /></span>
        <div class="min-w-0 flex-1">
          <h2 id="drawer-title" class="text-lg font-bold text-ink">我的資料</h2>
          <p class="text-caption text-ink-subtle">{{ saveNote }}</p>
        </div>
        <button type="button" aria-label="關閉" class="rounded-full p-2 text-ink-subtle hover:bg-canvas hover:text-ink" @click="emit('close')"><MfIcon name="close" cls="h-5 w-5" /></button>
      </header>

      <div class="flex-1 space-y-9 overflow-y-auto bg-map-grid px-5 pb-10 pt-7">
        <p v-if="isDemo" class="rounded-2xl bg-surface px-3 py-2.5 text-caption text-ink-muted ring-1 ring-line">現在看的是<b class="text-ink">範例</b>，範例不會存起來。下面處理的都是你自己的資料。</p>

        <section v-if="analytics.enabled && analytics.consent.visit && analytics.consent.data === 'unset'" class="rounded-[20px] bg-surface p-4 shadow-card ring-1 ring-line" aria-label="使用紀錄">
          <p class="text-sm font-bold text-ink">可以記錄這些功能有沒有人用嗎？</p>
          <p class="mt-1 text-caption text-ink-muted">像是有沒有用到備份、還原和清空。不會包含保單內容。</p>
          <div class="mt-3 flex gap-2">
            <button type="button" class="flex-1 rounded-full border border-line-strong px-4 py-2 text-sm font-semibold text-ink-muted hover:bg-canvas" @click="answer('denied')">不要</button>
            <button type="button" class="flex-1 rounded-full border border-line-strong px-4 py-2 text-sm font-semibold text-ink-muted hover:bg-canvas" @click="answer('granted')">可以</button>
          </div>
        </section>
        <p v-else-if="answered" role="status" class="text-caption text-ink-subtle">記下來了，之後可以從頁尾「使用統計」改。</p>

        <!-- ① 資料放在哪裡 -->
        <section>
          <StarHeading align="left">資料放在哪裡</StarHeading>
          <div class="relative -rotate-[0.5deg] rounded-[20px] bg-surface shadow-card ring-1 ring-line">
            <span class="absolute -top-2.5 left-10 z-10 h-5 w-14 -rotate-3 rounded-sm bg-star/35" aria-hidden="true" />
            <div class="flex items-center gap-3 rounded-t-[20px] bg-cover-50 px-4 py-3">
              <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface text-module-600 shadow-card"><MfIcon name="lock" cls="h-5 w-5" /></span>
              <div>
                <p class="font-bold text-ink">只存在這台裝置的瀏覽器</p>
                <p class="text-caption text-module-700">保單資料沒有上傳到我們的資料庫</p>
              </div>
            </div>
            <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 px-4 py-4 text-sm">
              <dt class="text-ink-subtle">收集到</dt>
              <dd class="font-semibold tabular-nums text-ink">{{ mineSummary.collected }} / {{ mineSummary.total }} 張卡片 · {{ itemCount(state.mine) }} 筆保單</dd>
              <dt class="text-ink-subtle">最後更新</dt>
              <dd class="tabular-nums text-ink">{{ state.savedAt ? fmtDate(state.savedAt) : "—" }}</dd>
              <dt class="text-ink-subtle">用了多少空間</dt>
              <dd>
                <div class="flex items-center gap-2">
                  <div class="h-2 flex-1 overflow-hidden rounded-full bg-canvas"><div class="h-full rounded-full bg-module-500" :style="{ width: `${Math.max(1, Math.min(100, (usedBytes / (STORAGE_QUOTA_MB * BYTES_PER_MB)) * 100))}%` }" /></div>
                  <span class="text-caption tabular-nums text-ink-subtle">{{ usedLabel }}</span>
                </div>
              </dd>
            </dl>
            <p class="mx-4 mb-4 rounded-2xl bg-low-bg px-3 py-2.5 text-caption text-low-text">清除瀏覽器資料、用無痕模式、換手機或電腦，資料都會不見。記得偶爾備份一份。</p>
          </div>
        </section>

        <!-- ② 備份一份 -->
        <section>
          <StarHeading align="left">備份一份</StarHeading>
          <div class="relative rotate-[0.5deg] rounded-[20px] bg-surface p-4 shadow-card ring-1 ring-line">
            <span class="absolute -top-2.5 right-10 z-10 h-5 w-14 rotate-3 rounded-sm bg-cover-200/80" aria-hidden="true" />
            <p class="text-sm text-ink-muted">把整本圖鑑存成一個檔案，換裝置時可以還原。檔案裡<b class="text-ink">不會有任何截圖</b>。</p>
            <div class="mt-3 flex items-center gap-2 rounded-2xl bg-canvas px-3 py-2 text-caption text-ink-muted"><MfIcon name="book" cls="h-4 w-4 text-ink-subtle" /><span class="truncate font-mono">{{ backupName }}</span></div>
            <button type="button" :disabled="mineIsEmpty" class="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-module-600 px-5 py-2.5 text-sm font-semibold text-white shadow-card hover:bg-module-700 disabled:cursor-not-allowed disabled:bg-line-strong disabled:shadow-none" @click="download()">
              <MfIcon name="download" cls="h-4 w-4" />下載備份檔
            </button>
            <p v-if="mineIsEmpty" class="mt-2 text-center text-caption text-ink-subtle">還沒有自己的資料可以備份</p>
          </div>
        </section>

        <!-- ③ 從備份還原 -->
        <section ref="restoreSection" class="scroll-mt-4">
          <StarHeading align="left">從備份還原</StarHeading>
          <input ref="fileInput" type="file" accept="application/json,.json" class="sr-only" tabindex="-1" aria-hidden="true" @change="readFile(($event.target as HTMLInputElement).files?.[0])" />

          <div v-if="pending && pendingSummary" class="relative rounded-[20px] bg-surface shadow-card ring-1 ring-line">
            <span class="absolute -top-2.5 left-10 z-10 h-5 w-14 -rotate-3 rounded-sm bg-ok-line/90" aria-hidden="true" />
            <div class="flex items-center gap-3 rounded-t-[20px] bg-ok-bg px-4 py-3">
              <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface text-ok-text shadow-card"><MfIcon name="book" cls="h-5 w-5" /></span>
              <div class="min-w-0 flex-1">
                <p class="truncate font-mono text-sm font-semibold text-ink">{{ pending.name }}</p>
                <p class="text-caption text-ok-text">檔案沒問題，可以還原</p>
              </div>
              <span class="-rotate-6 rounded-full border-2 border-ok bg-surface px-2 py-0.5 text-caption font-bold text-ok-text">讀好了</span>
            </div>
            <div class="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 px-4 py-4 text-center text-sm">
              <div class="rounded-2xl bg-canvas px-2 py-2.5">
                <p class="text-caption text-ink-subtle">現在</p>
                <p class="font-bold tabular-nums text-ink">{{ mineSummary.collected }} / {{ mineSummary.total }} 張</p>
                <p class="text-caption tabular-nums text-ink-subtle">{{ itemCount(state.mine) }} 筆<template v-if="state.savedAt"> · {{ shortDate(state.savedAt.toISOString()) }}</template></p>
              </div>
              <span class="text-ink-subtle" aria-hidden="true">→</span>
              <div class="rounded-2xl bg-cover-50 px-2 py-2.5 ring-1 ring-module-300">
                <p class="text-caption text-module-700">還原後</p>
                <p class="font-bold tabular-nums text-ink">{{ pendingSummary.collected }} / {{ pendingSummary.total }} 張</p>
                <p class="text-caption tabular-nums text-ink-subtle">{{ itemCount(pending.doc) }} 筆 · {{ shortDate(pending.doc.updated_at) }}</p>
              </div>
            </div>
            <p v-if="diffNote" class="mx-4 text-caption text-low-text">{{ diffNote }}</p>
            <div class="flex gap-2 p-4">
              <button type="button" class="flex-1 rounded-full border border-line-strong px-4 py-2.5 text-sm font-semibold text-ink-muted hover:bg-canvas" @click="pending = null">取消</button>
              <button type="button" class="flex-[2] rounded-full bg-module-600 px-4 py-2.5 text-sm font-semibold text-white shadow-card hover:bg-module-700" @click="restore">換成這份</button>
            </div>
          </div>

          <template v-else>
            <div v-if="importError" role="alert" class="relative mb-3 rounded-[20px] bg-surface shadow-card ring-1 ring-line">
              <span class="absolute right-4 top-3 rotate-12 rounded-full border-2 border-gap bg-surface px-2 py-0.5 text-caption font-bold text-gap-text shadow-card">沒讀到</span>
              <div class="rounded-t-[20px] bg-gap-bg py-3 pl-4 pr-24">
                <p class="truncate font-mono text-sm font-semibold text-ink">{{ importError.name }}</p>
              </div>
              <p class="px-4 py-3 text-sm text-ink-muted">{{ importError.message }}。圖鑑沒有任何變動。</p>
            </div>
            <button
              type="button"
              class="flex w-full flex-col items-center gap-2 rounded-[20px] border-2 border-dashed px-5 py-6 text-center transition duration-200 ease-standard"
              :class="dragging ? 'border-module-500 bg-cover-50' : 'border-line-strong bg-[repeating-linear-gradient(135deg,var(--color-canvas)_0_10px,var(--color-surface)_10px_20px)]'"
              @click="fileInput?.click()"
              @dragover.prevent="dragging = true"
              @dragleave="dragging = false"
              @drop.prevent="onDrop"
            >
              <span class="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-module-600 shadow-card"><MfIcon name="upload" cls="h-5 w-5" /></span>
              <span class="text-sm font-semibold text-ink">把備份檔拖到這裡，或 <span class="text-module-700 underline">選擇檔案</span></span>
              <span class="rounded-full bg-surface px-3 py-0.5 text-caption text-ink-muted">還原會<b class="text-ink">換掉</b>現在整本圖鑑</span>
            </button>
          </template>
        </section>

        <!-- ④ 重新開始（危險區） -->
        <section>
          <StarHeading align="left">重新開始</StarHeading>
          <div class="rounded-[20px] border-2 border-dashed border-gap-line bg-surface/80 p-4">
            <div class="flex items-start gap-3">
              <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gap-bg text-gap-text"><MfIcon name="reset" cls="h-5 w-5" /></span>
              <div class="min-w-0 text-sm">
                <p class="font-bold text-ink">只重設「希望至少」的金額</p>
                <p class="text-caption text-ink-muted">保單都留著，只把每張卡片的目標改回建議值。</p>
                <button type="button" class="mt-2 rounded-full border border-line-strong bg-surface px-4 py-1.5 text-xs font-semibold text-ink-muted hover:bg-canvas" @click="resetTargets">{{ targetsReset ? "✓ 改回建議值了" : "重設目標" }}</button>
              </div>
            </div>
            <div class="mt-4 flex items-start gap-3 border-t border-dashed border-gap-line pt-4">
              <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gap-bg text-gap-text"><MfIcon name="trash" cls="h-5 w-5" /></span>
              <div class="min-w-0 text-sm">
                <p class="font-bold text-ink">清空整本圖鑑</p>
                <p class="text-caption text-ink-muted">刪掉所有保單和目標，回到空白。刪了就救不回來。</p>
                <button type="button" :disabled="mineIsEmpty" class="mt-2 rounded-full border-2 border-gap bg-surface px-4 py-1.5 text-xs font-bold text-gap-text hover:bg-gap-bg disabled:cursor-not-allowed disabled:border-line disabled:text-ink-subtle disabled:hover:bg-surface" @click="confirming = true">清空全部…</button>
              </div>
            </div>
          </div>
        </section>

        <p class="text-caption text-ink-subtle">{{ PRIVACY_DISCLAIMER }}</p>
      </div>
    </aside>

    <Transition name="mf-overlay">
    <ClearConfirmDialog
      v-if="confirming"
      :cards="mineSummary.collected"
      :items="itemCount(state.mine)"
      @cancel="confirming = false"
      @confirm="clearAll"
    />
    </Transition>
  </div>
</template>
