// Worker 呼叫（W7～W9）。畫面文案由錯誤種類決定，不直接顯示 Worker 回傳的訊息。
import { StorageKey } from "../constants/storage";
import type { ParseResponse } from "../domain/merge";

const WORKER_URL = import.meta.env.VITE_WORKER_URL || "http://localhost:8787";

/**
 * unauthorized：通關密碼錯誤（P-6C）
 * unreadable：這張沒讀到，可重試或跳過（P-6B 單張）
 * limited：短時間內試太多次，等一分鐘再試
 * locked：通關密碼錯太多次，等 10 分鐘再試
 * service：AI 或連線暫時不能用，整批暫停（P-6B 服務層）
 */
export const WorkerErrorKind = {
  Unauthorized: "unauthorized",
  Unreadable: "unreadable",
  Limited: "limited",
  Locked: "locked",
  Service: "service",
} as const;
export type WorkerErrorKind = (typeof WorkerErrorKind)[keyof typeof WorkerErrorKind];

/** 這張截圖讀不到，但其他張還可以繼續的錯誤代碼 */
const UNREADABLE_CODES: readonly string[] = ["AI_NO_JSON", "AI_PARSE_FAILED", "NO_IMAGE", "TOO_LARGE"];
const PASSCODE_LOCKED_CODE = "PASSCODE_LOCKED";

export class WorkerError extends Error {
  constructor(public kind: WorkerErrorKind, public code?: string) {
    super(code ?? kind);
  }
}

// 通關密碼只記在這個分頁（OQ8）
export const passcodeStore = {
  get: () => sessionStorage.getItem(StorageKey.Passcode) ?? "",
  set: (v: string) => sessionStorage.setItem(StorageKey.Passcode, v),
  clear: () => sessionStorage.removeItem(StorageKey.Passcode),
};

async function call(passcode: string, body: unknown): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(WORKER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Admin-Passcode": passcode },
      body: JSON.stringify(body),
    });
  } catch {
    throw new WorkerError(WorkerErrorKind.Service, "NETWORK");
  }
  if (res.status === 401) throw new WorkerError(WorkerErrorKind.Unauthorized, "UNAUTHORIZED");
  if (!res.ok) {
    const code = ((await res.json().catch(() => null)) as { code?: string } | null)?.code;
    if (code && UNREADABLE_CODES.includes(code)) throw new WorkerError(WorkerErrorKind.Unreadable, code);
    if (code === PASSCODE_LOCKED_CODE) throw new WorkerError(WorkerErrorKind.Locked, code);
    if (res.status === 429) throw new WorkerError(WorkerErrorKind.Limited, code ?? "RATE_LIMITED");
    throw new WorkerError(WorkerErrorKind.Service, code ?? `HTTP_${res.status}`);
  }
  return res;
}

export async function verifyPasscode(passcode: string): Promise<void> {
  await call(passcode, { verify: true });
}

export async function parseScreenshot(passcode: string, dataUrl: string): Promise<ParseResponse> {
  const res = await call(passcode, { images: [dataUrl] });
  const data = (await res.json().catch(() => null)) as ParseResponse | null;
  if (!data || !Array.isArray(data.blocks)) throw new WorkerError(WorkerErrorKind.Unreadable, "BAD_SHAPE");
  return data;
}
