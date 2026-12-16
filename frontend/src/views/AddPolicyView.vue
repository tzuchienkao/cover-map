<script setup lang="ts">
// P-4 加入保單：① 通關密碼 → ② 放截圖 → ③ AI 整理中 → ④ 看看結果 → ⑤ 收進圖鑑
// 截圖與縮圖只在這次操作的記憶體裡；存檔只記檔名與雜湊（OQ4）。錯誤狀態見 P-6 B／C。
import { computed, onBeforeUnmount, reactive, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { parseScreenshot, passcodeStore, verifyPasscode, WorkerError, WorkerErrorKind } from "../api/worker";
import { getTapeClass, getTiltClass, TONE_STYLES } from "../components/card-styles";
import CoverCard from "../components/CoverCard.vue";
import MfIcon from "../components/MfIcon.vue";
import ProgressSlots from "../components/ProgressSlots.vue";
import StarHeading from "../components/StarHeading.vue";
import { OWNER_CONTACT_URL, PRIVACY_DISCLAIMER } from "../constants/content";
import { MAX_SCREENSHOT_COUNT } from "../constants/limits";
import { DEMO_ROUTE, RoutePath } from "../constants/routes";
import { IMPORT_STEPS, ImportStep, JobStatus, type ScreenshotJob } from "../domain/import-flow";
import { ImportMode, newId, type ItemEdit } from "../domain/merge";
import { blockRules, itemRule } from "../domain/rules";
import { fmt, formatShort, summarize, Tone, TONE_WORD, viewBlock } from "../domain/status";
import { useCoverStore } from "../stores/cover";
import { BLOCK_DEFINITIONS, createEmptyDocument, ScreenshotType, tierName, Unit, type BlockId, type CoverMapDocument, type PolicyItem } from "../types/cover";
import { compressImageToDataUrl, hashFileSha256 } from "../utils/image";
import { AMOUNT_ERROR, parseAmount } from "../composables/modal";
import ShotViewer from "../components/ShotViewer.vue";

const router = useRouter();
const store = useCoverStore();

const step = ref<ImportStep>(passcodeStore.get() ? ImportStep.Screenshots : ImportStep.Passcode);
const stepLabel = computed(() => IMPORT_STEPS.find((s) => s.step === step.value)!.label);
// 換步驟：舊的淡出後才捲回頂端（見 <Transition @after-leave>）
const toTop = () => window.scrollTo({ top: 0 });

function leave() {
  if (store.isDemo.value) router.push(DEMO_ROUTE);
  else router.push(store.mineIsEmpty.value ? RoutePath.Landing : RoutePath.Collection);
}

// ---------- ① 通關密碼 ----------
const passcode = ref("");
const showPasscode = ref(false);
const verifying = ref(false);
const passError = ref<WorkerErrorKind | null>(null);
async function submitPasscode() {
  if (!passcode.value.trim() || verifying.value) return;
  verifying.value = true;
  passError.value = null;
  try {
    await verifyPasscode(passcode.value.trim());
    passcodeStore.set(passcode.value.trim());
    step.value = ImportStep.Screenshots;
  } catch (e) {
    const kind = e instanceof WorkerError ? e.kind : WorkerErrorKind.Service;
    passError.value = kind === WorkerErrorKind.Unreadable ? WorkerErrorKind.Service : kind;
  } finally {
    verifying.value = false;
  }
}

// ---------- ② 放截圖 ----------
const ack = ref(false);
const jobs = reactive<ScreenshotJob[]>([]);
const fileInput = ref<HTMLInputElement | null>(null);
const dragging = ref(false);
const tooMany = ref(false);
const toParse = computed(() => jobs.filter((j) => !j.parsedBefore));

async function addFiles(list: FileList | File[] | null | undefined) {
  if (!list || !ack.value) return;
  const files = [...list].filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name));
  const room = MAX_SCREENSHOT_COUNT - jobs.length;
  tooMany.value = files.length > room;
  const known = store.knownHashes();
  for (const file of files.slice(0, Math.max(0, room))) {
    const hash = await hashFileSha256(file);
    if (jobs.some((j) => j.hash === hash)) continue;
    jobs.push({ id: newId("job"), name: file.name, file, url: URL.createObjectURL(file), hash, parsedBefore: known.has(hash), status: JobStatus.Waiting });
  }
  if (fileInput.value) fileInput.value.value = "";
}
function removeJob(job: ScreenshotJob) {
  URL.revokeObjectURL(job.url);
  jobs.splice(jobs.indexOf(job), 1);
  tooMany.value = false;
}
onBeforeUnmount(() => jobs.forEach((j) => URL.revokeObjectURL(j.url)));

// ---------- ③ AI 整理中 ----------
const JOB_BAR_CLASS: Readonly<Record<JobStatus, string>> = {
  [JobStatus.Done]: "bg-module-500",
  [JobStatus.Failed]: "bg-gap-line",
  [JobStatus.Running]: "animate-pulse bg-module-300",
  [JobStatus.Waiting]: "border border-dashed border-line-strong bg-surface",
  [JobStatus.Skipped]: "bg-line",
};
const running = ref(false);
const stopRequested = ref(false);
/** 整批暫停的原因；null 代表沒有暫停 */
const serviceDown = ref<WorkerErrorKind | null>(null);
const queue = computed(() => toParse.value);
const doneJobs = computed(() => queue.value.filter((j) => j.status === JobStatus.Done));
const current = computed(() => queue.value.findIndex((j) => j.status === JobStatus.Running) + 1 || doneJobs.value.length);
const finished = computed(() => !running.value && queue.value.every((j) => j.status !== JobStatus.Waiting && j.status !== JobStatus.Running));
const failedCount = computed(() => queue.value.filter((j) => j.status === JobStatus.Failed).length);

async function runJob(job: ScreenshotJob, pc: string): Promise<"ok" | "stop"> {
  job.status = JobStatus.Running;
  try {
    const dataUrl = await compressImageToDataUrl(job.file).catch(() => {
      throw new WorkerError(WorkerErrorKind.Unreadable, "IMAGE");
    });
    const response = await parseScreenshot(pc, dataUrl);
    response.blocks.forEach((b) => b.items.forEach((it) => (it.id = newId())));
    job.result = { name: job.name, hash: job.hash, response };
    job.status = JobStatus.Done;
    return "ok";
  } catch (e) {
    const kind = e instanceof WorkerError ? e.kind : WorkerErrorKind.Service;
    if (kind === WorkerErrorKind.Unreadable) {
      job.status = JobStatus.Failed;
      return "ok";
    }
    job.status = JobStatus.Waiting;
    if (kind === WorkerErrorKind.Unauthorized || kind === WorkerErrorKind.Locked) {
      passcodeStore.clear();
      passError.value = kind;
      step.value = ImportStep.Passcode;
    } else serviceDown.value = kind;
    return "stop";
  }
}

async function runQueue() {
  const pc = passcodeStore.get();
  if (!pc) {
    step.value = ImportStep.Passcode;
    return;
  }
  running.value = true;
  serviceDown.value = null;
  stopRequested.value = false;
  for (const job of queue.value) {
    if (job.status !== JobStatus.Waiting) continue;
    if (stopRequested.value) {
      job.status = JobStatus.Skipped;
      continue;
    }
    if (!navigator.onLine) {
      serviceDown.value = WorkerErrorKind.Service;
      break;
    }
    if ((await runJob(job, pc)) === "stop") break;
  }
  running.value = false;
}
function startParsing() {
  step.value = ImportStep.Parsing;
  runQueue();
}
function retry(job: ScreenshotJob) {
  job.status = JobStatus.Waiting;
  if (!running.value) runQueue();
}
function stopRest() {
  stopRequested.value = true;
  if (!running.value) queue.value.forEach((j) => j.status === JobStatus.Waiting && (j.status = JobStatus.Skipped));
}

// ---------- ④ 看看結果 ／ ⑤ 收進圖鑑 ----------
const results = computed(() => doneJobs.value.map((j) => j.result!));
const mode = ref<ImportMode>(ImportMode.Merge);
// 第 4 步的修改（勾選、公司、險種、金額）記在這裡；每次重算預覽時先套上，再判斷重複
const edits = reactive(new Map<string, ItemEdit>());
const edit = (id: string, patch: ItemEdit) => edits.set(id, { ...edits.get(id), ...patch });
// 公司、險種名稱不影響加總，另外記；收進圖鑑時才套上，打字時不必重算整份預覽
const textEdits = new Map<string, { company?: string; name?: string }>();
const editText = (id: string, patch: { company?: string; name?: string }) => textEdits.set(id, { ...textEdits.get(id), ...patch });
const textOf = (it: PolicyItem, key: "company" | "name") => textEdits.get(it.id)?.[key] ?? it[key];
// 看範例時也以使用者自己的圖鑑為基礎，範例不會被收進去，也不會蓋掉自己的資料
const showMode = computed(() => !store.mineIsEmpty.value);
const baseDoc = computed<CoverMapDocument>(() => store.state.mine);

const plan = computed(() => store.previewImport(results.value, showMode.value ? mode.value : ImportMode.Merge, edits));
const newIds = computed(() => new Set(plan.value.newIds));
// 原本就在圖鑑裡、這次被判定重複（或使用者改過）的項目也要列出來
const shownExisting = computed(() => new Set([...plan.value.excludedExisting, ...[...edits.keys()].filter((id) => !newIds.value.has(id))]));
const includedNew = computed(() => plan.value.added);
const autoExcluded = computed(() => plan.value.duplicates + plan.value.excludedExisting.length);

// 第 4 步固定和「加進現有的」比較；第 5 步依選擇的方式
const beforeDoc = computed(() => (showMode.value && mode.value === ImportMode.Replace && step.value === ImportStep.Confirm ? createEmptyDocument() : baseDoc.value));
const touched = computed<BlockId[]>(() => plan.value.touched);
const diffs = computed(() =>
  touched.value.map((id, i) => {
    const before = viewBlock(beforeDoc.value.blocks.find((b) => b.id === id)!);
    const after = viewBlock(plan.value.doc.blocks.find((b) => b.id === id)!);
    const def = BLOCK_DEFINITIONS[id];
    const items = after.block.items.filter((it) => newIds.value.has(it.id) || shownExisting.value.has(it.id));
    return { id, def, before, after, items, defaultOpen: i === 0 || items.some((it) => itemRule(it, def.unit)) };
  }),
);
// 進到第 4 步時決定哪幾張先展開；之後改好金額也不會自己收起來
const openIds = ref(new Set<BlockId>());
watch(step, (s, prev) => {
  if (s === ImportStep.Review && prev === ImportStep.Parsing) openIds.value = new Set(diffs.value.filter((d) => d.defaultOpen).map((d) => d.id));
});
function toggleOpen(id: BlockId) {
  const set = new Set(openIds.value);
  if (set.has(id)) set.delete(id);
  else set.add(id);
  openIds.value = set;
}
const recheckItems = computed(() => diffs.value.reduce((n, d) => n + d.items.filter((it) => itemRule(it, d.def.unit)).length, 0));

function toggleItem(item: PolicyItem, on: boolean) {
  edit(item.id, { included: on });
}
// 金額輸入中的文字（離開欄位才重新排版）；改了金額就算核對過
const amountDrafts = reactive<Record<string, string>>({});
function onAmountInput(item: PolicyItem, v: string) {
  amountDrafts[item.id] = v;
  const n = parseAmount(v);
  if (n !== null) edit(item.id, { amount: n });
}
/** 格式看不懂：保留使用者打的字並提示，不寫入 0、不算核對過 */
const amountInvalid = (id: string) => id in amountDrafts && parseAmount(amountDrafts[id]) === null;
function onAmountChange(item: PolicyItem) {
  if (amountInvalid(item.id)) return;
  delete amountDrafts[item.id];
  edit(item.id, { verified: true });
}

// 看截圖：縮圖還在這次操作的記憶體裡，收進圖鑑後就不會保存
const itemShot = computed(() => {
  const m = new Map<string, ScreenshotJob>();
  for (const j of doneJobs.value) for (const b of j.result!.response.blocks) for (const it of b.items) m.set(it.id!, j);
  return m;
});
const viewing = ref<ScreenshotJob | null>(null);
const shortVal = (v: number, unit: Unit) => (unit === Unit.Wan ? fmt(v) : formatShort(v, unit).replace(/\/[日月]$/, ""));
const unitShort = (unit: Unit) => (unit === Unit.Wan ? "萬" : unit);

const beforeSummary = computed(() => summarize(beforeDoc.value));
const afterSummary = computed(() => summarize(plan.value.doc));
const recheckCount = (d: CoverMapDocument) => d.blocks.filter((b) => viewBlock(b).tone !== Tone.Gap && blockRules(b).length > 0).length;
const tally = computed(() => [
  { tone: Tone.Ok, a: beforeSummary.value.ok, b: afterSummary.value.ok },
  { tone: Tone.Low, a: beforeSummary.value.low, b: afterSummary.value.low },
  { tone: Tone.Gap, a: beforeSummary.value.gap, b: afterSummary.value.gap },
]);
const updatedCards = computed(() =>
  touched.value.map((id) => {
    const v = viewBlock(plan.value.doc.blocks.find((b) => b.id === id)!);
    const def = BLOCK_DEFINITIONS[id];
    return {
      id,
      label: `No.${String(def.no).padStart(2, "0")}`,
      title: def.label,
      desc: def.desc,
      icon: def.icon,
      seed: def.no,
      tone: v.tone,
      level: v.level,
      value: v.tone === Tone.Gap ? undefined : formatShort(v.current, def.unit),
      recheck: v.tone !== Tone.Gap && blockRules(v.block).length > 0,
    };
  }),
);

function commit() {
  const doc: CoverMapDocument = JSON.parse(JSON.stringify(plan.value.doc));
  for (const b of doc.blocks)
    for (const i of b.items) {
      const t = textEdits.get(i.id);
      if (t?.company !== undefined) i.company = t.company;
      if (t?.name !== undefined) i.name = t.name;
    }
  store.commitImport(doc, touched.value);
  router.push(RoutePath.Collection);
}

// ---------- 底部動作列 ----------
const nextLabel = computed(() => {
  if (step.value === ImportStep.Screenshots) return toParse.value.length ? `開始整理 ${toParse.value.length} 張` : "開始整理";
  if (step.value === ImportStep.Parsing) return finished.value ? "看看結果" : "整理中…";
  if (step.value === ImportStep.Review) return "下一步";
  return "收進圖鑑";
});
const nextDisabled = computed(() => {
  if (step.value === ImportStep.Screenshots) return !ack.value || toParse.value.length === 0;
  if (step.value === ImportStep.Parsing) return !finished.value || doneJobs.value.length === 0;
  if (step.value === ImportStep.Review) return touched.value.length === 0;
  return false;
});
const footNote = computed(() => {
  if (step.value === ImportStep.Screenshots) {
    const before = jobs.filter((j) => j.parsedBefore).length;
    return before ? `${jobs.length} 張裡有 ${before} 張之前整理過，會自動跳過` : "截圖不會存起來，只記下檔名";
  }
  if (step.value === ImportStep.Parsing) return "全部跑完就能看結果";
  if (step.value === ImportStep.Review) return "這裡改的會一起收進去，之後也能在卡片裡改";
  return "收進去後回到圖鑑";
});
function next() {
  if (nextDisabled.value) return;
  if (step.value === ImportStep.Screenshots) startParsing();
  else if (step.value === ImportStep.Parsing) step.value = ImportStep.Review;
  else if (step.value === ImportStep.Review) step.value = ImportStep.Confirm;
  else commit();
}
function back() {
  if (step.value === ImportStep.Screenshots) leave();
  else if (step.value === ImportStep.Parsing) {
    stopRest();
    queue.value.forEach((j) => j.status !== JobStatus.Done && (j.status = JobStatus.Waiting));
    step.value = ImportStep.Screenshots;
  } else step.value = step.value === ImportStep.Confirm ? ImportStep.Review : ImportStep.Parsing;
}

const stamp = (tone: Tone) => `mf-state border-2 ${TONE_STYLES[tone].border} ${TONE_STYLES[tone].text}`;
</script>

<template>
  <div class="min-h-svh bg-map-grid">
    <header class="sticky top-0 z-30 border-b border-line/70 bg-surface/90 backdrop-blur">
      <div class="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
        <button type="button" class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-canvas" aria-label="回到保障圖鑑" @click="leave"><MfIcon name="back" cls="h-5 w-5" /></button>
        <img src="/brand/icon-01-covermap.svg" alt="" class="hidden h-10 w-10 shrink-0 sm:block" />
        <div class="min-w-0">
          <h1 class="truncate text-lg font-bold tracking-tight text-ink">加入保單</h1>
          <p class="hidden text-caption text-ink-subtle sm:block">整理好的結果只存在這台裝置</p>
        </div>
        <ol class="ml-auto hidden items-center gap-1.5 text-sm md:flex" aria-label="步驟">
          <li v-for="s in IMPORT_STEPS" :key="s.step" class="flex items-center gap-1.5 rounded-full py-1 pl-1 pr-3" :class="s.step === step && 'bg-cover-50'" :aria-current="s.step === step ? 'step' : undefined">
            <span
              class="flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold"
              :class="s.step < step ? 'bg-cover-100 text-module-700' : s.step === step ? 'bg-module-600 text-white' : 'border border-dashed border-line-strong text-ink-subtle'"
            >{{ s.step < step ? "✓" : s.step }}</span>
            <span :class="s.step === step ? 'font-semibold text-ink' : s.step < step ? 'text-ink-muted' : 'text-ink-subtle'">{{ s.label }}</span>
          </li>
        </ol>
      </div>
      <div class="px-4 pb-3 md:hidden">
        <p class="text-caption font-semibold text-ink">第 {{ step }} 步 / 共 {{ IMPORT_STEPS.length }} 步 · {{ stepLabel }}</p>
        <div class="mt-1.5 flex gap-1" aria-hidden="true">
          <i v-for="n in IMPORT_STEPS.length" :key="n" class="h-2 flex-1 rounded-full" :class="n <= step ? 'bg-module-500' : 'border border-dashed border-line-strong bg-surface'" />
        </div>
      </div>
    </header>

    <main class="pb-28">
      <section class="border-b border-line/70 bg-surface/50">
        <div class="mx-auto min-h-[calc(100svh-15rem)] max-w-6xl px-4 py-8 sm:px-8 sm:py-10 lg:px-10">
          <!-- ① 通關密碼 -->
          <Transition name="mf-step" mode="out-in" @after-leave="toTop">
          <section v-if="step === ImportStep.Passcode">
            <form class="relative mx-auto max-w-md -rotate-[0.5deg] rounded-[20px] bg-surface shadow-card ring-1 ring-line" @submit.prevent="submitPasscode">
              <span class="absolute -top-2.5 left-1/2 z-10 h-5 w-14 -translate-x-1/2 -rotate-3 rounded-sm bg-star/35" aria-hidden="true" />
              <div class="flex h-24 items-center justify-center rounded-t-[20px] bg-cover-50">
                <span class="flex h-12 w-12 items-center justify-center rounded-full bg-surface text-module-600 shadow-card"><MfIcon name="lock" /></span>
              </div>
              <div class="p-6 sm:p-8">
                <h2 class="text-xl font-bold text-ink">輸入通關密碼</h2>
                <p class="mt-2 text-sm text-ink-muted">AI 整理需要花費服務額度，目前只開放版主本人使用。</p>
                <label for="passcode" class="mt-5 block text-sm font-semibold text-ink">通關密碼</label>
                <div class="mt-1.5 flex gap-2">
                  <input
                    id="passcode"
                    v-model="passcode"
                    :type="showPasscode ? 'text' : 'password'"
                    autocomplete="off"
                    :aria-invalid="passError === WorkerErrorKind.Unauthorized"
                    aria-describedby="pc-msg"
                    class="w-full rounded-full bg-surface px-4 py-2.5 text-sm outline-none"
                    :class="passError === WorkerErrorKind.Unauthorized ? 'border-2 border-gap ring-2 ring-gap-bg' : 'border border-line-strong focus:border-module-500 focus:ring-2 focus:ring-module-100'"
                    @input="passError = null"
                  />
                  <button type="button" class="shrink-0 rounded-full border border-line-strong px-4 text-sm text-ink-muted hover:bg-canvas" :aria-pressed="showPasscode" @click="showPasscode = !showPasscode">{{ showPasscode ? "隱藏" : "顯示" }}</button>
                </div>
                <p v-if="passError === WorkerErrorKind.Unauthorized" id="pc-msg" role="alert" class="mt-2 flex items-center gap-1.5 text-sm font-semibold text-gap-text">
                  <span class="flex h-5 w-5 items-center justify-center rounded-full bg-gap text-xs text-white" aria-hidden="true">×</span>通關密碼不正確，請再確認一次
                </p>
                <p v-else-if="passError === WorkerErrorKind.Limited" id="pc-msg" role="alert" class="mt-2 text-sm font-semibold text-low-text">試太多次了，請等一分鐘再試。</p>
                <p v-else-if="passError === WorkerErrorKind.Locked" id="pc-msg" role="alert" class="mt-2 text-sm font-semibold text-gap-text">密碼錯太多次了，請過 10 分鐘再試。</p>
                <p v-else-if="passError === WorkerErrorKind.Service" id="pc-msg" role="alert" class="mt-2 text-sm font-semibold text-low-text">現在連不上 AI 服務，請稍後再試一次。</p>
                <p v-else id="pc-msg" class="mt-2 text-caption text-ink-subtle">只記在這個分頁，關掉就會清除。</p>
                <button type="submit" :disabled="!passcode.trim() || verifying" class="mt-6 w-full rounded-full bg-module-600 px-4 py-3 text-sm font-semibold text-white shadow-card transition duration-200 ease-standard hover:bg-module-700 disabled:cursor-not-allowed disabled:bg-line-strong disabled:shadow-none">
                  {{ verifying ? "確認中…" : "確認，下一步" }}
                </button>
                <p class="mt-5 border-t border-dashed border-line-strong pt-4 text-center text-sm text-ink-muted">
                  沒有通關密碼？<RouterLink :to="DEMO_ROUTE" class="font-semibold text-module-700 hover:underline">先看看範例</RouterLink>，或
                  <RouterLink :to="RoutePath.Collection" class="font-semibold text-module-700 hover:underline">自己輸入金額</RouterLink>
                </p>
                <p class="mt-1 text-center text-sm text-ink-muted">想試用 AI 整理？<a :href="OWNER_CONTACT_URL" target="_blank" rel="noopener noreferrer" class="font-semibold text-module-700 hover:underline">聯絡版主</a></p>
              </div>
            </form>
          </section>

          <!-- ② 放截圖 -->
          <section v-else-if="step === ImportStep.Screenshots">
            <h2 class="text-[26px] font-bold text-ink">把保單截圖放進來</h2>
            <p class="mt-1 text-sm text-ink-muted">保險存摺的總覽頁、各家保單的明細頁都可以。兩種一起放也沒關係，重複的會自動拿掉。</p>
            <p class="mt-1 text-sm text-ink-muted">放跟<b class="text-ink">保險公司</b>買的保單就好，公司幫你保的團保也可以。勞保、健保、車險、火險先不用放。</p>

            <div class="relative mt-8 rounded-[20px] bg-surface p-5 shadow-card ring-1 ring-line sm:p-6">
              <span class="absolute -top-2.5 left-10 h-5 w-16 -rotate-3 rounded-sm bg-low-line/90" aria-hidden="true" />
              <div class="flex items-start gap-4">
                <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-low-bg text-lg font-bold text-low-text" aria-hidden="true">!</span>
                <div class="min-w-0 text-sm text-ink">
                  <p class="font-bold">放進來之前，先把個資遮起來</p>
                  <p class="mt-1 text-ink-muted">姓名、身分證字號、保單號碼、生日、地址、電話。</p>
                  <p class="mt-2 font-semibold text-low-text">{{ PRIVACY_DISCLAIMER }}</p>
                  <label class="mt-3 flex cursor-pointer items-start gap-2.5 rounded-2xl bg-canvas px-3 py-2.5">
                    <input v-model="ack" type="checkbox" class="mt-0.5 h-4 w-4 shrink-0 accent-cover-600" />
                    <span>我已自行遮蔽機敏資料，並了解上述聲明</span>
                  </label>
                </div>
              </div>
            </div>

            <input ref="fileInput" type="file" accept="image/*,.heic,.heif" multiple class="sr-only" tabindex="-1" aria-hidden="true" @change="addFiles(($event.target as HTMLInputElement).files)" />
            <button
              type="button"
              :disabled="!ack || jobs.length >= MAX_SCREENSHOT_COUNT"
              class="mt-6 flex w-full flex-col items-center justify-center gap-2 rounded-[20px] border-2 border-dashed px-6 py-8 text-center transition duration-200 ease-standard disabled:cursor-not-allowed disabled:opacity-50"
              :class="dragging ? 'border-module-500 bg-cover-50' : 'border-line-strong bg-[repeating-linear-gradient(135deg,var(--color-canvas)_0_10px,var(--color-surface)_10px_20px)] enabled:hover:border-module-400'"
              @click="fileInput?.click()"
              @dragover.prevent="ack && (dragging = true)"
              @dragleave="dragging = false"
              @drop.prevent="dragging = false; addFiles($event.dataTransfer?.files)"
            >
              <span class="flex h-12 w-12 items-center justify-center rounded-full bg-surface text-module-600 shadow-card"><MfIcon name="image" /></span>
              <span class="hidden text-sm font-semibold text-ink sm:block">把截圖拖到這裡，或 <span class="text-module-700 underline">選擇檔案</span></span>
              <span class="text-sm font-semibold text-ink sm:hidden"><span class="text-module-700">從相簿選</span> 或拍照</span>
              <span class="text-caption text-ink-subtle">JPG / PNG / HEIC · 一次最多 {{ MAX_SCREENSHOT_COUNT }} 張 · 會自動壓縮</span>
              <span v-if="!ack" class="rounded-full bg-surface px-3 py-0.5 text-caption font-semibold text-low-text">先勾選上面的聲明，才能放截圖</span>
              <span v-else-if="tooMany || jobs.length >= MAX_SCREENSHOT_COUNT" class="rounded-full bg-surface px-3 py-0.5 text-caption font-semibold text-low-text">一次最多 {{ MAX_SCREENSHOT_COUNT }} 張，多的先不放進來</span>
            </button>

            <template v-if="jobs.length">
              <h3 class="mt-10 flex items-center gap-1.5 text-sm font-bold text-ink-muted">
                <span class="text-star" aria-hidden="true">✦</span>放了 {{ jobs.length }} 張 <span class="font-normal text-ink-subtle">· 縮圖只在這次顯示，不會存起來</span>
              </h3>
              <ul class="mt-4 grid grid-cols-3 gap-4 sm:grid-cols-6 lg:grid-cols-7">
                <li v-for="(j, i) in jobs" :key="j.id" class="relative rounded-2xl bg-surface p-1.5 pb-0 shadow-card ring-1 ring-line" :class="[getTiltClass(i), j.parsedBefore && 'opacity-70']">
                  <span class="absolute -top-2 left-1/2 z-10 h-4 w-10 -translate-x-1/2 -rotate-3 rounded-sm" :class="getTapeClass(i)" aria-hidden="true" />
                  <img :src="j.url" alt="" class="aspect-[4/5] w-full rounded-xl bg-canvas object-cover object-top" />
                  <div class="truncate px-1 py-1.5 text-caption leading-snug text-ink-muted sm:overflow-visible sm:whitespace-normal sm:break-all">{{ j.name }}</div>
                  <span v-if="j.parsedBefore" class="absolute bottom-7 left-1/2 -translate-x-1/2 -rotate-12 whitespace-nowrap rounded-full border-2 border-ink-muted bg-surface px-2 py-0.5 text-caption font-bold text-ink-muted">解析過</span>
                  <button type="button" class="absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-surface/90 text-xs text-ink-muted shadow-card" :aria-label="`拿掉 ${j.name}`" @click="removeJob(j)">✕</button>
                </li>
                <li v-if="jobs.length < MAX_SCREENSHOT_COUNT">
                  <button type="button" class="flex aspect-[4/5] w-full flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-line-strong text-ink-subtle hover:border-module-300 hover:text-module-700" @click="fileInput?.click()">
                    <span class="text-xl" aria-hidden="true">＋</span><span class="text-caption">再放幾張</span>
                  </button>
                </li>
              </ul>
            </template>
          </section>

          <!-- ③ AI 整理中 -->
          <section v-else-if="step === ImportStep.Parsing">
            <div class="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 v-if="!finished" class="text-[26px] font-bold text-ink" aria-live="polite">
                  AI 正在整理第 <span class="tabular-nums text-module-600">{{ Math.max(1, current) }}</span><span class="text-ink-subtle"> / {{ queue.length }}</span> 張
                </h2>
                <h2 v-else class="text-[26px] font-bold text-ink" aria-live="polite">整理好了 <span class="tabular-nums text-module-600">{{ doneJobs.length }}</span><span class="text-ink-subtle"> / {{ queue.length }}</span> 張</h2>
                <p class="mt-1 text-sm text-ink-muted">一張大約 10～20 秒。可以先去做別的事，但不要關掉這個分頁。</p>
              </div>
              <button v-if="running" type="button" class="rounded-full px-4 py-2 text-sm font-semibold text-ink-muted hover:bg-surface" :disabled="stopRequested" @click="stopRest">{{ stopRequested ? "這張整理完就停" : "剩下的先不要" }}</button>
            </div>
            <div class="mt-5 flex max-w-md gap-1" aria-hidden="true">
              <i
                v-for="j in queue"
                :key="j.id"
                class="h-2.5 flex-1 rounded-full"
                :class="JOB_BAR_CLASS[j.status]"
              />
            </div>

            <!-- P-6B 服務層失敗 -->
            <div v-if="serviceDown" role="alert" class="relative mt-8 rounded-[20px] bg-surface shadow-card ring-1 ring-line">
              <span class="absolute -top-2.5 left-10 z-10 h-5 w-14 -rotate-3 rounded-sm bg-cover-200/80" aria-hidden="true" />
              <div class="flex items-center gap-4 rounded-t-[20px] bg-low-bg px-5 py-4">
                <span class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-surface text-xl font-bold text-low-text shadow-card">!</span>
                <div class="min-w-0">
                  <p class="font-bold text-ink">{{ serviceDown === WorkerErrorKind.Limited ? "送得太快了，先等一分鐘" : "AI 現在有點忙，先休息一下" }}</p>
                  <p class="text-caption text-low-text">{{ serviceDown === WorkerErrorKind.Limited ? "短時間內整理太多張，過一分鐘再按「再試一次」就可以繼續" : "可能是網路斷了、使用的人太多，或今天的額度用完了" }}</p>
                </div>
              </div>
              <div class="px-5 py-4 text-sm text-ink-muted">
                <p class="flex items-start gap-2 rounded-2xl bg-ok-bg px-3 py-2.5 text-ok-text"><span class="font-bold">✓</span><span>還沒整理的截圖都沒有送出，<b>你的圖鑑也沒有任何變動</b>。</span></p>
                <div class="mt-4 flex flex-wrap gap-2">
                  <RouterLink :to="RoutePath.Collection" class="rounded-full border border-line-strong bg-surface px-4 py-2 text-sm font-semibold text-ink-muted hover:bg-canvas">改成自己輸入</RouterLink>
                  <button type="button" class="rounded-full bg-module-600 px-5 py-2 text-sm font-semibold text-white shadow-card hover:bg-module-700" @click="runQueue">再試一次</button>
                </div>
              </div>
            </div>

            <ul class="mt-8 space-y-4">
              <li
                v-for="(j, i) in queue"
                :key="j.id"
                class="flex flex-wrap items-center gap-4 rounded-[20px] bg-surface px-4 py-3 shadow-card ring-1"
                :class="[j.status === JobStatus.Running ? 'ring-module-300' : 'ring-line', (j.status === JobStatus.Waiting || j.status === JobStatus.Skipped) && 'opacity-70']"
              >
                <div class="relative h-14 w-11 shrink-0 rounded-lg bg-surface p-1 shadow-card ring-1 ring-line" :class="getTiltClass(i)"><img :src="j.url" alt="" class="h-full w-full rounded object-cover object-top" /></div>
                <div class="min-w-0 flex-1">
                  <div class="truncate text-sm font-semibold sm:overflow-visible sm:whitespace-normal sm:break-all" :class="j.status === JobStatus.Waiting ? 'text-ink-muted' : 'text-ink'">{{ j.name }}</div>
                  <div v-if="j.status === JobStatus.Running" class="mt-1.5 h-1.5 w-full max-w-48 overflow-hidden rounded-full bg-canvas"><div class="h-full w-2/5 animate-pulse rounded-full bg-module-400" /></div>
                  <div v-else-if="j.status === JobStatus.Done" class="text-caption text-ink-subtle">
                    看起來是<b class="text-ink-muted">{{ j.result!.response.screenshot_type === ScreenshotType.Summary ? "總覽頁" : "明細頁" }}</b> · 讀到 {{ j.result!.response.blocks.reduce((n, b) => n + b.items.length, 0) }} 筆
                  </div>
                  <div v-else-if="j.status === JobStatus.Failed" class="text-caption text-gap-text">沒讀到保單資料，可能是太模糊，或不是保單頁面。</div>
                  <div v-else-if="j.status === JobStatus.Skipped" class="text-caption text-ink-subtle">跳過了</div>
                  <div v-else class="text-caption text-ink-subtle">排隊中</div>
                </div>
                <div class="shrink-0">
                  <span v-if="j.status === JobStatus.Done" class="-rotate-6 inline-block rounded-full border-2 border-ok bg-surface px-2 py-0.5 text-caption font-bold text-ok-text">讀好了</span>
                  <div v-else-if="j.status === JobStatus.Failed" class="flex items-center gap-2">
                    <button type="button" class="rounded-full border border-line-strong bg-surface px-3 py-1 text-xs font-semibold text-ink-muted hover:bg-canvas" @click="retry(j)">再試一次</button>
                    <button type="button" class="rounded-full px-3 py-1 text-xs font-semibold text-ink-subtle hover:bg-canvas" @click="j.status = JobStatus.Skipped">跳過</button>
                    <span class="-rotate-6 rounded-full border-2 border-gap bg-surface px-2 py-0.5 text-caption font-bold text-gap-text">沒讀到</span>
                  </div>
                  <span v-else-if="j.status === JobStatus.Running" class="rounded-full bg-cover-50 px-3 py-1 text-caption font-semibold text-module-700">整理中…</span>
                  <span v-else-if="j.status === JobStatus.Waiting" class="rounded-full border border-dashed border-line-strong px-3 py-1 text-caption font-semibold text-ink-subtle">等一下</span>
                </div>
              </li>
            </ul>
            <p class="mt-5 text-caption text-ink-subtle">
              {{ failedCount ? `有 ${failedCount} 張沒讀到，可以再試一次或跳過，不會影響其他張。` : "有一張沒讀到也不會影響其他張，全部跑完就能看結果。" }}
            </p>
            <p v-if="finished && doneJobs.length === 0 && !serviceDown" class="mt-3 text-sm font-semibold text-gap-text">一張都沒讀到，可以回上一步換幾張截圖。</p>
          </section>

          <!-- ④ 看看結果 -->
          <section v-else-if="step === ImportStep.Review">
            <h2 class="text-[26px] font-bold text-ink">
              讀到 <span class="tabular-nums text-module-600">{{ plan.read }}</span> 筆，會加進 <span class="tabular-nums text-module-600">{{ includedNew }}</span> 筆
            </h2>
            <p class="mt-1 text-sm text-ink-muted">
              <template v-if="autoExcluded">有 {{ autoExcluded }} 筆和明細頁重複，先幫你拿掉了。</template>保單名稱和金額都可以直接改，沒勾的不會算進去。
            </p>
            <p v-if="plan.read === 0" class="mt-6 rounded-2xl bg-surface px-4 py-3 text-sm text-ink-muted ring-1 ring-line">這幾張截圖裡沒有找到保障項目。可以回上一步換幾張，或回到圖鑑自己輸入金額。</p>

            <div v-if="recheckItems" class="mt-6 flex items-start gap-3 rounded-2xl border-2 border-dashed border-src-uncertain bg-surface px-4 py-3">
              <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-canvas text-sm font-bold text-ink-muted" aria-hidden="true">?</span>
              <p class="text-sm text-ink-muted"><b class="text-ink">還有 {{ recheckItems }} 筆要再確認</b>，已經用虛線圈起來。可以按「看截圖」對照後直接改金額，也可以收進圖鑑後再改。</p>
            </div>

            <div class="mt-8 space-y-6">
              <div v-for="(d, i) in diffs" :key="d.id" class="relative">
                <span class="absolute -top-2.5 left-12 z-10 h-5 w-14 -rotate-3 rounded-sm" :class="getTapeClass(i)" aria-hidden="true" />
                <div class="overflow-hidden rounded-[20px] bg-surface shadow-card ring-1 ring-line">
                  <button
                    :id="`diff-head-${d.id}`"
                    type="button"
                    class="mf-state flex w-full cursor-pointer flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-module-500 sm:px-5"
                    :class="TONE_STYLES[d.after.tone].band"
                    :aria-expanded="openIds.has(d.id)"
                    :aria-controls="`diff-body-${d.id}`"
                    @click="toggleOpen(d.id)"
                  >
                    <span class="mf-state flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface shadow-card" :class="TONE_STYLES[d.after.tone].text"><MfIcon :name="d.def.icon" /></span>
                    <span class="block min-w-0">
                      <span class="mf-state block text-caption font-semibold tabular-nums" :class="TONE_STYLES[d.after.tone].text">No.{{ String(d.def.no).padStart(2, "0") }} · {{ tierName(d.id) }}</span>
                      <b class="text-base text-ink">{{ d.def.label }}</b>
                    </span>
                    <span class="ml-auto flex items-baseline gap-1.5 text-sm tabular-nums">
                      <span class="text-ink-subtle">{{ shortVal(d.before.current, d.def.unit) }}</span><span class="text-ink-subtle" aria-hidden="true">→</span>
                      <b class="text-lg text-ink">{{ shortVal(d.after.current, d.def.unit) }}</b><span class="text-caption text-ink-subtle">{{ unitShort(d.def.unit) }}</span>
                    </span>
                    <span class="flex items-center gap-1.5">
                      <span class="inline-block rounded-full bg-surface px-2 py-0.5 text-caption font-bold opacity-50" :class="stamp(d.before.tone)">{{ TONE_WORD[d.before.tone] }}</span>
                      <span class="text-ink-subtle" aria-hidden="true">→</span>
                      <span class="inline-block -rotate-6 rounded-full bg-surface px-2 py-0.5 text-caption font-bold shadow-card" :class="stamp(d.after.tone)">{{ TONE_WORD[d.after.tone] }}</span>
                    </span>
                    <span class="text-ink-subtle transition-transform duration-[var(--duration-slow)] ease-standard" :class="openIds.has(d.id) && 'rotate-180'" aria-hidden="true">▾</span>
                  </button>
                  <!-- 收合用 grid 0fr ↔ 1fr 做高度過渡；收起時 inert，鍵盤不會跳進看不見的欄位 -->
                  <div
                    :id="`diff-body-${d.id}`"
                    role="region"
                    :aria-labelledby="`diff-head-${d.id}`"
                    class="mf-collapse"
                    :class="openIds.has(d.id) && 'is-open'"
                    :inert="!openIds.has(d.id)"
                  >
                  <div class="min-h-0">
                  <ul class="divide-y divide-line">
                    <li
                      v-for="it in d.items"
                      :key="it.id"
                      class="mf-state grid grid-cols-[16px_minmax(0,1fr)] gap-x-3 gap-y-2 border-l-4 px-4 py-3 [border-left-style:dashed] sm:grid-cols-[16px_minmax(0,1fr)_auto] sm:px-5"
                      :class="[it.included ? 'bg-surface' : 'bg-canvas/60', it.included && itemRule(it, d.def.unit) ? 'border-l-src-uncertain' : 'border-l-transparent']"
                    >
                      <input type="checkbox" :checked="it.included" class="mt-2.5 h-4 w-4 accent-cover-600" :aria-label="`${it.company} ${it.name} 算進去`" @change="toggleItem(it, ($event.target as HTMLInputElement).checked)" />
                      <div class="min-w-0">
                        <div class="flex flex-wrap items-center gap-1.5">
                          <input
                            type="text"
                            :value="textOf(it, 'company')"
                            placeholder="保險公司"
                            aria-label="保險公司"
                            class="mf-state w-28 min-w-0 rounded-control border border-line px-2 py-1 text-sm font-semibold line-through outline-none hover:border-line-strong focus:border-module-500 focus:ring-2 focus:ring-module-100 sm:w-32"
                            :class="it.included ? 'text-ink decoration-transparent' : 'text-ink-subtle decoration-ink-subtle'"
                            @input="editText(it.id, { company: ($event.target as HTMLInputElement).value })"
                          />
                          <input
                            type="text"
                            :value="textOf(it, 'name')"
                            placeholder="險種名稱"
                            aria-label="險種名稱"
                            class="mf-state min-w-0 flex-1 basis-48 rounded-control border border-line px-2 py-1 text-sm font-semibold line-through outline-none hover:border-line-strong focus:border-module-500 focus:ring-2 focus:ring-module-100"
                            :class="it.included ? 'text-ink decoration-transparent' : 'text-ink-subtle decoration-ink-subtle'"
                            @input="editText(it.id, { name: ($event.target as HTMLInputElement).value })"
                          />
                          <template v-if="it.included">
                            <span v-if="itemRule(it, d.def.unit)" class="rounded-full border border-dashed border-src-uncertain px-2 py-px text-caption font-medium text-ink-muted">? 再確認</span>
                            <span v-else-if="it.verified" class="rounded-full bg-module-50 px-2 py-px text-caption font-semibold text-src-verified">✓ 確認過</span>
                            <span v-else class="rounded-full bg-canvas px-2 py-px text-caption font-medium text-src-ai">✦ AI 讀的</span>
                          </template>
                        </div>
                        <div v-if="!it.included && it.excluded_reason" class="mt-1 text-caption text-ink-subtle">沒算進去：和明細頁重複了<template v-if="!newIds.has(it.id)">（原本就在圖鑑裡）</template> · {{ it.source_file }}</div>
                        <div v-else class="mt-1 text-caption text-ink-subtle">截圖寫：「{{ it.raw_text }}」· {{ it.source_file }}</div>
                        <p v-if="amountInvalid(it.id)" :id="`amt-err-${it.id}`" class="mt-1 text-caption font-semibold text-gap-text">金額{{ AMOUNT_ERROR }}</p>
                        <div v-if="it.included && itemRule(it, d.def.unit)" class="mt-1 text-caption text-ink-muted">{{ itemRule(it, d.def.unit)!.message.split("：").slice(1).join("：") }}</div>
                      </div>
                      <div class="col-start-2 flex items-center gap-2 sm:col-start-auto sm:justify-end sm:self-start">
                        <button v-if="itemShot.get(it.id)" type="button" class="inline-flex items-center gap-1 rounded-full border border-line-strong bg-surface px-3 py-1 text-xs font-semibold text-ink-muted hover:bg-canvas" @click="viewing = itemShot.get(it.id)!">
                          <MfIcon name="image" cls="h-3.5 w-3.5" />看截圖
                        </button>
                        <label
                          class="flex items-center gap-1.5 rounded-control border bg-surface px-2 py-1 focus-within:ring-2"
                          :class="amountInvalid(it.id) ? 'border-gap focus-within:ring-gap-line' : 'border-line-strong focus-within:border-module-500 focus-within:ring-module-100'"
                        >
                          <span class="sr-only">{{ it.company }} {{ it.name }} 金額（{{ d.def.unit }}）</span>
                          <input
                            type="text"
                            inputmode="decimal"
                            :value="amountDrafts[it.id] ?? fmt(it.amount)"
                            :aria-invalid="amountInvalid(it.id)"
                            :aria-describedby="amountInvalid(it.id) ? `amt-err-${it.id}` : undefined"
                            class="mf-state w-20 min-w-0 bg-transparent text-right text-sm tabular-nums outline-none"
                            :class="it.included ? 'font-semibold text-ink' : 'text-ink-subtle'"
                            @input="onAmountInput(it, ($event.target as HTMLInputElement).value)"
                            @change="onAmountChange(it)"
                          />
                          <span class="shrink-0 text-caption text-ink-subtle">{{ unitShort(d.def.unit) }}</span>
                        </label>
                      </div>
                    </li>
                  </ul>
                  </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <!-- ⑤ 收進圖鑑 -->
          <section v-else>
            <h2 class="text-[26px] font-bold text-ink">收進去之後，圖鑑會變成這樣</h2>
            <div class="mt-4 grid max-w-lg grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 text-sm">
              <span class="text-ink-subtle">現在</span>
              <ProgressSlots class="opacity-50" :missing="beforeSummary.missingNos" />
              <span class="tabular-nums text-ink-subtle">{{ beforeSummary.collected }} / {{ beforeSummary.total }}</span>
              <span class="font-semibold text-ink">收進去</span>
              <ProgressSlots :missing="afterSummary.missingNos" />
              <span class="font-bold tabular-nums text-module-600">{{ afterSummary.collected }} / {{ afterSummary.total }}</span>
            </div>

            <StarHeading align="left" class="mt-10">這 {{ updatedCards.length }} 張卡片會更新</StarHeading>
            <div class="mt-4 grid max-w-3xl grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-5">
              <CoverCard v-for="c in updatedCards" :key="c.id" v-bind="c" :interactive="false" />
            </div>

            <StarHeading align="left" class="mt-10">整本圖鑑</StarHeading>
            <div class="mt-4 grid max-w-3xl grid-cols-2 gap-4 sm:grid-cols-4">
              <div v-for="(t, i) in tally" :key="t.tone" class="relative rounded-[20px] bg-surface p-4 pt-5 shadow-card ring-1 ring-line" :class="getTiltClass(i)">
                <span class="inline-block -rotate-6 rounded-full bg-surface px-2 py-0.5 text-caption font-bold" :class="stamp(t.tone)">{{ TONE_WORD[t.tone] }}</span>
                <div class="mt-3 text-number-md font-bold tabular-nums text-ink"><span class="text-base font-medium text-ink-subtle">{{ t.a }} →</span> {{ t.b }} <span class="text-sm font-medium text-ink-subtle">張</span></div>
              </div>
              <div class="relative rounded-[20px] bg-surface p-4 pt-5 shadow-card outline-2 outline-offset-2 outline-dashed outline-src-uncertain ring-1 ring-line" :class="getTiltClass(tally.length)">
                <span class="inline-block -rotate-6 rounded-full border-2 border-dashed border-src-uncertain bg-surface px-2 py-0.5 text-caption font-bold text-ink-muted">再確認</span>
                <div class="mt-3 text-number-md font-bold tabular-nums text-ink"><span class="text-base font-medium text-ink-subtle">{{ recheckCount(beforeDoc) }} →</span> {{ recheckCount(plan.doc) }} <span class="text-sm font-medium text-ink-subtle">張</span></div>
              </div>
            </div>

            <template v-if="showMode">
              <StarHeading align="left" class="mt-10">要怎麼收進去？</StarHeading>
              <fieldset class="mt-4 grid max-w-3xl gap-4 sm:grid-cols-2">
                <legend class="sr-only">收進圖鑑的方式</legend>
                <label class="flex cursor-pointer items-start gap-3 rounded-[20px] bg-surface p-4 shadow-card" :class="mode === ImportMode.Merge ? 'ring-2 ring-module-500' : 'ring-1 ring-line'">
                  <input v-model="mode" type="radio" :value="ImportMode.Merge" class="mt-0.5 h-4 w-4 accent-cover-600" />
                  <span><b class="block text-sm text-ink">加進現有的圖鑑</b><span class="text-caption text-ink-muted">原本的保單都留著，再加上這次的。</span></span>
                </label>
                <label class="flex cursor-pointer items-start gap-3 rounded-[20px] bg-surface p-4 shadow-card" :class="mode === ImportMode.Replace ? 'ring-2 ring-module-500' : 'ring-1 ring-line'">
                  <input v-model="mode" type="radio" :value="ImportMode.Replace" class="mt-0.5 h-4 w-4 accent-cover-600" />
                  <span><b class="block text-sm text-ink">整本換成這次的</b><span class="text-caption text-ink-muted">清掉原本的保單，只留這次整理的。</span></span>
                </label>
              </fieldset>
            </template>
            <p v-else-if="store.isDemo.value" class="mt-6 text-caption text-ink-subtle">收進去後會離開範例，回到你自己的圖鑑；範例資料不會被收進去。</p>
            <p class="mt-6 text-caption text-ink-subtle">資料只存在這台裝置的瀏覽器。截圖不會存起來，只記下檔名，用來避免重複整理。</p>
          </section>
          </Transition>
        </div>
      </section>
    </main>

    <Transition name="mf-overlay"><ShotViewer v-if="viewing" :src="viewing.url" :name="viewing.name" @close="viewing = null" /></Transition>

    <footer v-if="step !== ImportStep.Passcode" class="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 shadow-toast backdrop-blur">
      <div class="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-8 lg:px-10">
        <p class="hidden flex-1 text-caption text-ink-subtle sm:block">{{ footNote }}</p>
        <button type="button" class="flex-1 rounded-full border border-line-strong bg-surface px-5 py-2.5 text-sm font-semibold text-ink-muted hover:bg-canvas sm:flex-none" @click="back">{{ step === ImportStep.Screenshots ? "取消" : "上一步" }}</button>
        <button
          type="button"
          :disabled="nextDisabled"
          class="flex-[2] rounded-full bg-module-600 px-6 py-2.5 text-sm font-semibold text-white shadow-card transition duration-200 ease-standard hover:bg-module-700 disabled:cursor-not-allowed disabled:bg-line-strong disabled:shadow-none sm:flex-none"
          @click="next"
        >{{ nextLabel }}</button>
      </div>
    </footer>
  </div>
</template>
