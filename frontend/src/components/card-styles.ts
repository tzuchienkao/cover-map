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

const toStampClass = (tone: Tone) => `${TONE_STYLES[tone].border} ${TONE_STYLES[tone].text}`;
export const STAMP_COLOR_CLASSES = {
  [Tone.Ok]: toStampClass(Tone.Ok),
  [Tone.Low]: toStampClass(Tone.Low),
  [Tone.Gap]: toStampClass(Tone.Gap),
  muted: "border-ink-muted text-ink-muted",
  uncertain: "border-dashed border-src-uncertain text-ink-muted",
  demo: "border-dashed border-src-demo text-src-demo",
} as const;
export type StampColor = keyof typeof STAMP_COLOR_CLASSES;

export const TAPE_COLOR_CLASSES = { star: "bg-star/35", cover: "bg-cover-200/80", ok: "bg-ok-line/90", low: "bg-low-line/90" } as const;
export type TapeColor = keyof typeof TAPE_COLOR_CLASSES;

const TAPE_COLORS: readonly TapeColor[] = ["star", "cover", "ok", "low"];
const TILT_CLASSES = ["-rotate-1", "rotate-1", "rotate-[0.5deg]", "-rotate-[0.5deg]"] as const;

/** 依編號輪流取用，重新渲染也不會變 */
export const getTapeColor = (seed: number) => TAPE_COLORS[seed % TAPE_COLORS.length];
export const getTiltClass = (seed: number) => TILT_CLASSES[seed % TILT_CLASSES.length];

export const PYRAMID_LAYOUT = {
  [PyramidTier.Top]: { width: "w-[34%] sm:w-1/4", cols: "grid-cols-1" },
  [PyramidTier.Mid]: { width: "w-[68%] sm:w-1/2", cols: "grid-cols-2" },
  [PyramidTier.Base]: { width: "w-full", cols: "grid-cols-2 max-sm:gap-y-6 sm:grid-cols-4" },
} as const;
