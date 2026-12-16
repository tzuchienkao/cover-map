// 使用統計的選擇。和圖鑑資料分開存：不進備份檔，「清空整本圖鑑」也不影響。
import { StorageKey } from "../constants/storage";

export interface Consent {
  /** 訪客體驗統計：預設開，可關閉。關閉等於全部不送 */
  visit: boolean;
  /** 資料管理統計：問過並同意才送 */
  data: "unset" | "granted" | "denied";
}

export function parseConsent(raw: string | null): Consent {
  const fallback: Consent = { visit: true, data: "unset" };
  if (!raw) return fallback;
  try {
    const v = JSON.parse(raw) as Partial<Consent> | null;
    return {
      visit: v?.visit !== false,
      data: v?.data === "granted" || v?.data === "denied" ? v.data : "unset",
    };
  } catch {
    return fallback;
  }
}

export function loadConsent(): Consent {
  try {
    return parseConsent(localStorage.getItem(StorageKey.AnalyticsConsent));
  } catch {
    return parseConsent(null);
  }
}

export function saveConsent(c: Consent) {
  try {
    localStorage.setItem(StorageKey.AnalyticsConsent, JSON.stringify({ visit: c.visit, data: c.data }));
  } catch {
    // 存不進去就只在這次有效
  }
}
