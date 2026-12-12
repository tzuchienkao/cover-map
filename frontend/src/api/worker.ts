// Worker 呼叫（W7～W9）。畫面文案由錯誤種類決定，不直接顯示 Worker 回傳的訊息。
import type { ParseResponse } from "../domain/merge";

const WORKER_URL = import.meta.env.VITE_WORKER_URL || "http://localhost:8787";
const PASSCODE_KEY = "mapfolio:passcode";

/**
 * unauthorized：通關密碼錯誤（P-6C）
 * unreadable：這張沒讀到，可重試或跳過（P-6B 單張）
 * limited：短時間內試太多次，等一分鐘再試
 * locked：通關密碼錯太多次，等 10 分鐘再試
 * service：AI 或連線暫時不能用，整批暫停（P-6B 服務層）
 */
export type WorkerErrorKind = "unauthorized" | "unreadable" | "limited" | "locked" | "service";

export class WorkerError extends Error {
  constructor(public kind: WorkerErrorKind, public code?: string) {
    super(code ?? kind);
  }
}

// 通關密碼只記在這個分頁（OQ8）
export const passcodeStore = {
  get: () => sessionStorage.getItem(PASSCODE_KEY) ?? "",
  set: (v: string) => sessionStorage.setItem(PASSCODE_KEY, v),
  clear: () => sessionStorage.removeItem(PASSCODE_KEY),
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
    throw new WorkerError("service", "NETWORK");
  }
  if (res.status === 401) throw new WorkerError("unauthorized", "UNAUTHORIZED");
  if (!res.ok) {
    const code = ((await res.json().catch(() => null)) as { code?: string } | null)?.code;
    if (code === "AI_NO_JSON" || code === "AI_PARSE_FAILED" || code === "NO_IMAGE" || code === "TOO_LARGE") throw new WorkerError("unreadable", code);
    if (code === "PASSCODE_LOCKED") throw new WorkerError("locked", code);
    if (res.status === 429) throw new WorkerError("limited", code ?? "RATE_LIMITED");
    throw new WorkerError("service", code ?? `HTTP_${res.status}`);
  }
  return res;
}

export async function verifyPasscode(passcode: string): Promise<void> {
  await call(passcode, { verify: true });
}

export async function parseScreenshot(passcode: string, dataUrl: string): Promise<ParseResponse> {
  const res = await call(passcode, { images: [dataUrl] });
  const data = (await res.json().catch(() => null)) as ParseResponse | null;
  if (!data || !Array.isArray(data.blocks)) throw new WorkerError("unreadable", "BAD_SHAPE");
  return data;
}
