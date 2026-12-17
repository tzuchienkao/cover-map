// 加入保單第 2、3 步：放截圖，再一張一張交給 AI 整理。截圖與縮圖只在記憶體裡。
import { computed, onScopeDispose, reactive, ref } from "vue";
import { parseScreenshot, passcodeStore, WorkerError, WorkerErrorKind } from "../api/worker";
import { MAX_SCREENSHOT_COUNT } from "../constants/limits";
import { JobStatus, type ScreenshotJob } from "../domain/import-flow";
import { newId } from "../domain/merge";
import { useCoverStore } from "../stores/cover";
import { compressImageToDataUrl, hashFileSha256, isLoadableImage } from "../utils/image";

export type ScreenshotQueue = ReturnType<typeof useScreenshotQueue>;

interface QueueEvents {
  /** 沒有通關密碼，要先輸入 */
  onPasscodeMissing: () => void;
  /** 通關密碼失效或被鎖住 */
  onPasscodeRejected: (kind: WorkerErrorKind) => void;
}

const isImageFile = (file: File) => file.type.startsWith("image/") || /\.(heic|heif)$/i.test(file.name);

export function useScreenshotQueue({ onPasscodeMissing, onPasscodeRejected }: QueueEvents) {
  const store = useCoverStore();

  // ---------- 放截圖 ----------
  /** 使用者已確認遮好個資；沒確認前不能放截圖 */
  const isPrivacyConfirmed = ref(false);
  const screenshots = reactive<ScreenshotJob[]>([]);
  const hasOverflow = ref(false);
  /** 上一次放檔案時沒放進來的張數，依原因分開 */
  const skipped = reactive({ notImage: 0, duplicate: 0, unsupported: 0 });
  const clearSkipped = () => Object.assign(skipped, { notImage: 0, duplicate: 0, unsupported: 0 });
  const isFull = computed(() => screenshots.length >= MAX_SCREENSHOT_COUNT);
  const parsedBeforeCount = computed(() => screenshots.filter((job) => job.parsedBefore).length);

  async function addFiles(list: Iterable<File> | null | undefined) {
    if (!list || !isPrivacyConfirmed.value) return;
    clearSkipped();
    const picked = [...list];
    const files = picked.filter(isImageFile);
    skipped.notImage = picked.length - files.length;
    const room = MAX_SCREENSHOT_COUNT - screenshots.length;
    hasOverflow.value = files.length > room;
    const knownHashes = store.knownHashes();
    for (const file of files.slice(0, Math.max(0, room))) {
      const hash = await hashFileSha256(file);
      if (screenshots.some((job) => job.hash === hash)) {
        skipped.duplicate++;
        continue;
      }
      const url = URL.createObjectURL(file);
      if (!(await isLoadableImage(url))) {
        URL.revokeObjectURL(url);
        skipped.unsupported++;
        continue;
      }
      screenshots.push({
        id: newId("job"),
        name: file.name,
        file,
        url,
        hash,
        parsedBefore: knownHashes.has(hash),
        status: JobStatus.Waiting,
      });
    }
  }
  function removeScreenshot(job: ScreenshotJob) {
    URL.revokeObjectURL(job.url);
    screenshots.splice(screenshots.indexOf(job), 1);
    hasOverflow.value = false;
    clearSkipped();
  }
  /** 之前整理過的也要重新讀一次 */
  function parseAgain(job: ScreenshotJob) {
    job.parsedBefore = false;
  }

  // ---------- AI 整理 ----------
  /** 要整理的截圖；之前整理過的不再送出 */
  const jobs = computed(() => screenshots.filter((job) => !job.parsedBefore));
  const doneJobs = computed(() => jobs.value.filter((job) => job.status === JobStatus.Done));
  const failedCount = computed(() => jobs.value.filter((job) => job.status === JobStatus.Failed).length);
  const isRunning = ref(false);
  /** 使用者按了「剩下的先不要」 */
  const isStopRequested = ref(false);
  /** 離開第 3 步或整個頁面：正在整理的那張跑完就停，剩下的留著不送 */
  let isSuspended = false;
  /** 整批暫停的原因；null 代表沒有暫停 */
  const pauseReason = ref<WorkerErrorKind | null>(null);
  const isFinished = computed(
    () => !isRunning.value && jobs.value.every((job) => job.status !== JobStatus.Waiting && job.status !== JobStatus.Running),
  );
  /** 正在整理第幾張（從 1 開始） */
  const currentPosition = computed(() => {
    const runningIndex = jobs.value.findIndex((job) => job.status === JobStatus.Running);
    return Math.max(1, runningIndex + 1 || doneJobs.value.length);
  });
  const isNothingRead = computed(() => isFinished.value && doneJobs.value.length === 0 && pauseReason.value === null);
  const results = computed(() => doneJobs.value.map((job) => job.result!));

  async function parseJob(job: ScreenshotJob, passcode: string) {
    const dataUrl = await compressImageToDataUrl(job.file).catch(() => {
      throw new WorkerError(WorkerErrorKind.Unreadable, "IMAGE");
    });
    const response = await parseScreenshot(passcode, dataUrl);
    for (const block of response.blocks) for (const item of block.items) item.id = newId();
    job.result = { name: job.name, hash: job.hash, response };
  }

  /** 整理一張；回傳 false 代表問題不在這張截圖，整批要先停下來 */
  async function runJob(job: ScreenshotJob, passcode: string): Promise<boolean> {
    job.status = JobStatus.Running;
    try {
      await parseJob(job, passcode);
      job.status = JobStatus.Done;
      return true;
    } catch (e) {
      const kind = e instanceof WorkerError ? e.kind : WorkerErrorKind.Service;
      if (kind === WorkerErrorKind.Unreadable) {
        job.status = JobStatus.Failed;
        return true;
      }
      job.status = JobStatus.Waiting;
      if (kind === WorkerErrorKind.Unauthorized || kind === WorkerErrorKind.Locked) onPasscodeRejected(kind);
      else pauseReason.value = kind;
      return false;
    }
  }

  /** 開始整理，或接著上次停下的地方繼續；同時只會有一輪在跑，同一張不會重複送出 */
  async function run() {
    const passcode = passcodeStore.get();
    if (!passcode) {
      onPasscodeMissing();
      return;
    }
    pauseReason.value = null;
    isStopRequested.value = false;
    isSuspended = false;
    if (isRunning.value) return; // 上一輪還沒停下來，讓它接著跑

    isRunning.value = true;
    while (!isSuspended) {
      if (isStopRequested.value) {
        skipWaiting();
        break;
      }
      // 每次重新找，途中重試或新放的截圖才不會漏掉
      const job = jobs.value.find(({ status }) => status === JobStatus.Waiting);
      if (!job) break;
      if (!navigator.onLine) {
        pauseReason.value = WorkerErrorKind.Service;
        break;
      }
      if (!(await runJob(job, passcode))) break;
    }
    isRunning.value = false;
  }
  function retry(job: ScreenshotJob) {
    job.status = JobStatus.Waiting;
    if (!isRunning.value) run();
  }
  function skip(job: ScreenshotJob) {
    job.status = JobStatus.Skipped;
  }
  function skipWaiting() {
    for (const job of jobs.value) if (job.status === JobStatus.Waiting) skip(job);
  }
  /** 剩下的先不要：正在整理的那張會跑完 */
  function stop() {
    isStopRequested.value = true;
    if (isRunning.value) return;
    skipWaiting();
    pauseReason.value = null; // 剩下的不整理了，直接看整理好的
  }
  /** 回到放截圖：沒讀好的下次重新整理；正在整理的那張會跑完，不必重送 */
  function reset() {
    isSuspended = true;
    for (const job of jobs.value) if (job.status === JobStatus.Failed || job.status === JobStatus.Skipped) job.status = JobStatus.Waiting;
  }
  onScopeDispose(() => {
    isSuspended = true;
    for (const job of screenshots) URL.revokeObjectURL(job.url);
  });

  return reactive({
    isPrivacyConfirmed,
    screenshots,
    hasOverflow,
    skipped,
    isFull,
    parsedBeforeCount,
    setPrivacyConfirmed(value: boolean) {
      isPrivacyConfirmed.value = value;
    },
    addFiles,
    removeScreenshot,
    parseAgain,

    jobs,
    doneJobs,
    failedCount,
    isRunning,
    isStopRequested,
    pauseReason,
    isFinished,
    currentPosition,
    isNothingRead,
    results,
    run,
    retry,
    skip,
    stop,
    reset,
  });
}
