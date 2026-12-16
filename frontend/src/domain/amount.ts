// 使用者輸入的金額

/**
 * 接受千分位逗號、空白、全形數字；空白當 0。
 * 看不懂的格式（例如 3.5.0、abc、負數）回傳 null，由畫面提示，不要默默變成 0。
 */
export function parseAmount(text: string): number | null {
  const normalized = String(text)
    .replace(/[０-９．]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[,，\s]/g, "");
  if (normalized === "") return 0;
  if (!/^\d+(\.\d+)?$/.test(normalized)) return null;
  return Number(normalized);
}
export const AMOUNT_ERROR = "請輸入數字，例如 1,000 或 3.5";
