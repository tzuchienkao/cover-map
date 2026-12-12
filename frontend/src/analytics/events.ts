// GA4 事件的唯一來源：名稱、參數與所屬層級。
// 參數只允許列舉值和布林，不開放自由文字，避免保單內容、檔名或錯誤原文被送出去。
import type { BlockId } from "../types/cover";

export interface EventParams {
  // A 訪客體驗（預設開，可關閉）
  demo_start: { entry: "landing" | "empty" };
  demo_card_open: { card_id: BlockId };
  demo_edit_save: { card_id: BlockId; changed: boolean };
  add_click: { entry: "landing" | "demo" | "empty" };
  // B 資料管理（同意後才送）。自己的圖鑑不送是哪一張卡
  data_open: { entry: "menu" | "restore" };
  backup_export: { trigger: "manual" | "before_clear" };
  backup_restore: { result: "success" | "invalid" };
  targets_reset: Record<string, never>;
  data_clear: { with_backup: boolean };
  own_edit_save: { changed: boolean; manual_add: boolean };
}
export type EventName = keyof EventParams;

/** visit：訪客體驗；data：資料管理 */
export type Tier = "visit" | "data";

export const EVENT_TIER: Record<EventName, Tier> = {
  demo_start: "visit",
  demo_card_open: "visit",
  demo_edit_save: "visit",
  add_click: "visit",
  data_open: "data",
  backup_export: "data",
  backup_restore: "data",
  targets_reset: "data",
  data_clear: "data",
  own_edit_save: "data",
};
