// 疊層共用行為：Esc 關閉、鎖住背景捲動、開啟時把焦點移進去、關閉後還給原本的元素
import { nextTick, onBeforeUnmount, onMounted, type Ref } from "vue";

let openCount = 0;

export function useModal(panel: Ref<HTMLElement | null>, onEscape: () => void) {
  let returnTo: HTMLElement | null = null;

  function onKey(e: KeyboardEvent) {
    if (e.key !== "Escape") return;
    // 只讓最上層的疊層處理
    const layers = [...document.querySelectorAll("[data-modal-layer]")].filter((l) => !l.closest(".mf-overlay-leave-active"));
    if (layers[layers.length - 1] !== panel.value) return;
    // 正在淡出的疊層不再處理（見 base.css 的 .mf-overlay-leave-active）
    if (panel.value?.closest(".mf-overlay-leave-active")) return;
    e.preventDefault();
    onEscape();
  }

  onMounted(async () => {
    returnTo = document.activeElement as HTMLElement | null;
    if (openCount++ === 0) document.documentElement.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    await nextTick();
    panel.value?.focus();
  });

  onBeforeUnmount(() => {
    document.removeEventListener("keydown", onKey);
    if (--openCount === 0) document.documentElement.style.overflow = "";
    returnTo?.focus?.();
  });
}

/**
 * 解析使用者輸入的金額：接受千分位逗號、空白、全形數字；空白當 0。
 * 看不懂的格式（例如 3.5.0、abc、負數）回傳 null，由畫面提示，不要默默變成 0。
 */
export function parseAmount(v: string): number | null {
  const s = String(v)
    .replace(/[０-９．]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[,，\s]/g, "");
  if (s === "") return 0;
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
}
export const AMOUNT_ERROR = "請輸入數字，例如 1,000 或 3.5";
