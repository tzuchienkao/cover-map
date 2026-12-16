// 加入保單依狀態切換的文案
import { WorkerErrorKind } from "../../api/worker";
import { ImportMode } from "../../domain/merge";

interface PasscodeError {
  readonly text: string;
  readonly toneClass: string;
}
const PASSCODE_SERVICE_ERROR: PasscodeError = { text: "現在連不上 AI 服務，請稍後再試一次。", toneClass: "text-low-text" };
export const PASSCODE_ERRORS: Readonly<Record<WorkerErrorKind, PasscodeError>> = {
  [WorkerErrorKind.Unauthorized]: { text: "通關密碼不正確，請再確認一次", toneClass: "text-gap-text" },
  [WorkerErrorKind.Limited]: { text: "試太多次了，請等一分鐘再試。", toneClass: "text-low-text" },
  [WorkerErrorKind.Locked]: { text: "密碼錯太多次了，請過 10 分鐘再試。", toneClass: "text-gap-text" },
  [WorkerErrorKind.Service]: PASSCODE_SERVICE_ERROR,
  [WorkerErrorKind.Unreadable]: PASSCODE_SERVICE_ERROR,
};

interface PauseMessage {
  readonly title: string;
  readonly description: string;
}
const LIMITED_PAUSE: PauseMessage = { title: "送得太快了，先等一分鐘", description: "短時間內整理太多張，過一分鐘再按「再試一次」就可以繼續" };
const SERVICE_PAUSE: PauseMessage = { title: "AI 現在有點忙，先休息一下", description: "可能是網路斷了、使用的人太多，或今天的額度用完了" };
/** 整批暫停時的說明（P-6B） */
export const getPauseMessage = (reason: WorkerErrorKind) => (reason === WorkerErrorKind.Limited ? LIMITED_PAUSE : SERVICE_PAUSE);

export const IMPORT_MODE_OPTIONS = [
  { mode: ImportMode.Merge, title: "加進現有的圖鑑", description: "原本的保單都留著，再加上這次的。" },
  { mode: ImportMode.Replace, title: "整本換成這次的", description: "清掉原本的保單，只留這次整理的。" },
] as const;
