// P-4 加入保單的流程狀態
import type { ParsedFileResult } from "./merge";

export const ImportStep = { Passcode: 1, Screenshots: 2, Parsing: 3, Review: 4, Confirm: 5 } as const;
export type ImportStep = (typeof ImportStep)[keyof typeof ImportStep];

export const IMPORT_STEPS: readonly { readonly step: ImportStep; readonly label: string }[] = [
  { step: ImportStep.Passcode, label: "通關密碼" },
  { step: ImportStep.Screenshots, label: "放截圖" },
  { step: ImportStep.Parsing, label: "AI 整理中" },
  { step: ImportStep.Review, label: "看看結果" },
  { step: ImportStep.Confirm, label: "收進圖鑑" },
];

export const JobStatus = { Waiting: "wait", Running: "run", Done: "done", Failed: "fail", Skipped: "skipped" } as const;
export type JobStatus = (typeof JobStatus)[keyof typeof JobStatus];

/** 一張截圖的整理工作 */
export interface ScreenshotJob {
  id: string;
  name: string;
  file: File;
  url: string;
  hash: string;
  parsedBefore: boolean;
  status: JobStatus;
  result?: ParsedFileResult;
}
