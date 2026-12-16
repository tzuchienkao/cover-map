// 卡片外觀的共用樣式表：燈號配色、紙膠帶、傾斜、金字塔寬度
import { Tone } from "../domain/status";
import { PyramidTier } from "../types/cover";

export interface ToneStyle {
  readonly band: string;
  readonly text: string;
  readonly border: string;
  /** 程度點、進度條 */
  readonly fill: string;
}

export const TONE_STYLES: Readonly<Record<Tone, ToneStyle>> = {
  [Tone.Ok]: { band: "bg-ok-bg", text: "text-ok-text", border: "border-ok", fill: "bg-ok" },
  [Tone.Low]: { band: "bg-low-bg", text: "text-low-text", border: "border-low", fill: "bg-low" },
  [Tone.Gap]: { band: "bg-gap-bg", text: "text-gap-text", border: "border-gap", fill: "bg-gap" },
};

/** 說明卡片（首頁的步驟與隱私說明），沒有燈號 */
export const INFO_STYLE: ToneStyle = { band: "bg-cover-50", text: "text-module-700", border: "", fill: "" };

const TAPE_CLASSES = ["bg-star/35", "bg-cover-200/80", "bg-ok-line/90", "bg-low-line/90"] as const;
const TILT_CLASSES = ["-rotate-1", "rotate-1", "rotate-[0.5deg]", "-rotate-[0.5deg]"] as const;

/** 依編號輪流取用，重新渲染也不會變 */
export const getTapeClass = (seed: number) => TAPE_CLASSES[seed % TAPE_CLASSES.length];
export const getTiltClass = (seed: number) => TILT_CLASSES[seed % TILT_CLASSES.length];

export const PYRAMID_LAYOUT = {
  [PyramidTier.Top]: { width: "w-[34%] sm:w-1/4", cols: "grid-cols-1" },
  [PyramidTier.Mid]: { width: "w-[68%] sm:w-1/2", cols: "grid-cols-2" },
  [PyramidTier.Base]: { width: "w-full", cols: "grid-cols-2 max-sm:gap-y-6 sm:grid-cols-4" },
} as const;
