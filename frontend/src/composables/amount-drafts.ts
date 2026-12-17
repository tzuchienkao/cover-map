// 金額欄位輸入中的文字：離開欄位才重新排版；格式看不懂時保留使用者打的字並提示，金額回到輸入前的數字
import { reactive } from "vue";
import { parseAmount } from "../domain/amount";
import { formatNumber } from "../domain/status";

export type AmountDrafts = ReturnType<typeof useAmountDrafts>;

/** 錯誤訊息的元素 id，給 aria-describedby 用 */
export const getAmountErrorId = (key: string) => `amt-err-${key}`;

export function useAmountDrafts() {
  const drafts = reactive<Record<string, string>>({});
  /** 開始輸入前的金額 */
  const originals = new Map<string, number>();

  const isInvalid = (key: string) => key in drafts && parseAmount(drafts[key]) === null;

  function reset(key: string) {
    delete drafts[key];
    originals.delete(key);
  }

  return {
    isInvalid,
    reset,
    getText: (key: string, amount: number) => drafts[key] ?? formatNumber(amount),

    /** 記下輸入中的文字，回傳要套用的金額；看不懂時回到輸入前的金額（打 1.2.3 時不會留下 1.2） */
    update(key: string, text: string, currentAmount: number): number {
      if (!originals.has(key)) originals.set(key, currentAmount);
      drafts[key] = text;
      return parseAmount(text) ?? originals.get(key)!;
    },

    /** 離開欄位：格式正確就清掉草稿並回傳 true，否則留著讓使用者修 */
    commit(key: string): boolean {
      if (isInvalid(key)) return false;
      reset(key);
      return true;
    },
  };
}
