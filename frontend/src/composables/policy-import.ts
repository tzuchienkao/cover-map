// P-4 加入保單的流程：五個步驟怎麼前進、後退，以及底部動作列。各步驟的細節在各自的 composable。
import { computed, reactive, ref } from "vue";
import { passcodeStore } from "../api/worker";
import { ImportStep } from "../domain/import-flow";
import { useImportPreview } from "./import-preview";
import { usePasscodeForm } from "./passcode-form";
import { useScreenshotQueue } from "./screenshot-queue";

interface ImportEvents {
  /** 取消，離開加入保單 */
  onLeave: () => void;
  /** 已經收進圖鑑 */
  onSaved: () => void;
}

export function usePolicyImport({ onLeave, onSaved }: ImportEvents) {
  const step = ref<ImportStep>(passcodeStore.get() ? ImportStep.Screenshots : ImportStep.Passcode);

  const passcodeForm = usePasscodeForm(() => (step.value = ImportStep.Screenshots));
  const queue = useScreenshotQueue({
    onPasscodeMissing: () => (step.value = ImportStep.Passcode),
    onPasscodeRejected(kind) {
      passcodeForm.reject(kind);
      step.value = ImportStep.Passcode;
    },
  });
  const preview = useImportPreview(
    computed(() => queue.results),
    computed(() => step.value === ImportStep.Confirm),
  );

  const canGoNext = computed(() => {
    switch (step.value) {
      case ImportStep.Screenshots:
        return queue.isPrivacyConfirmed && queue.jobs.length > 0;
      case ImportStep.Parsing:
        return queue.isFinished && queue.doneJobs.length > 0;
      case ImportStep.Review:
        return preview.plan.touched.length > 0;
      default:
        return true;
    }
  });
  function goNext() {
    if (!canGoNext.value) return;
    switch (step.value) {
      case ImportStep.Screenshots:
        step.value = ImportStep.Parsing;
        queue.run();
        break;
      case ImportStep.Parsing:
        preview.openDefaultCards();
        step.value = ImportStep.Review;
        break;
      case ImportStep.Review:
        // 金額看不懂就留在這一步
        if (preview.hasInvalidAmount) preview.openInvalidCards();
        else step.value = ImportStep.Confirm;
        break;
      case ImportStep.Confirm:
        preview.save();
        onSaved();
        break;
    }
  }
  function goBack() {
    switch (step.value) {
      case ImportStep.Screenshots:
        onLeave();
        break;
      case ImportStep.Parsing:
        queue.reset();
        step.value = ImportStep.Screenshots;
        break;
      case ImportStep.Review:
        step.value = ImportStep.Parsing;
        break;
      case ImportStep.Confirm:
        step.value = ImportStep.Review;
        break;
    }
  }

  return reactive({ step, passcodeForm, queue, preview, canGoNext, goNext, goBack });
}
