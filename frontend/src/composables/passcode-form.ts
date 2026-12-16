// 加入保單第 1 步：輸入並確認通關密碼
import { computed, reactive, ref } from "vue";
import { passcodeStore, verifyPasscode, WorkerError, WorkerErrorKind } from "../api/worker";

export type PasscodeForm = ReturnType<typeof usePasscodeForm>;

export function usePasscodeForm(onVerified: () => void) {
  const text = ref("");
  const isVisible = ref(false);
  const isVerifying = ref(false);
  const error = ref<WorkerErrorKind | null>(null);
  const canSubmit = computed(() => text.value.trim() !== "" && !isVerifying.value);

  async function submit() {
    if (!canSubmit.value) return;
    const passcode = text.value.trim();
    isVerifying.value = true;
    error.value = null;
    try {
      await verifyPasscode(passcode);
      passcodeStore.set(passcode);
      onVerified();
    } catch (e) {
      const kind = e instanceof WorkerError ? e.kind : WorkerErrorKind.Service;
      // 「這張沒讀到」只會發生在截圖；確認密碼時當成服務問題
      error.value = kind === WorkerErrorKind.Unreadable ? WorkerErrorKind.Service : kind;
    } finally {
      isVerifying.value = false;
    }
  }

  return reactive({
    text,
    isVisible,
    isVerifying,
    error,
    canSubmit,
    submit,
    setText(value: string) {
      text.value = value;
      error.value = null;
    },
    toggleVisible() {
      isVisible.value = !isVisible.value;
    },
    /** 整理途中密碼失效：清掉記住的密碼，並顯示原因 */
    reject(kind: WorkerErrorKind) {
      passcodeStore.clear();
      error.value = kind;
    },
  });
}
