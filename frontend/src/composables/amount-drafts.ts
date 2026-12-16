// 金額欄位輸入中的文字：離開欄位才重新排版；格式看不懂時保留使用者打的字並提示，不寫入 0
import { reactive } from "vue";
import { parseAmount } from "../domain/amount";
import { formatNumber } from "../domain/status";

export type AmountDrafts = ReturnType<typeof useAmountDrafts>;

/** 錯誤訊息的元素 id，給 aria-describedby 用 */
export const getAmountErrorId = (key: string) => `amt-err-${key}`;

export function useAmountDrafts() {
  const drafts = reactive<Record<string, string>>({});

  const isInvalid = (key: string) => key in drafts && parseAmount(drafts[key]) === null;

  return {
    isInvalid,
    getText: (key: string, amount: number) => drafts[key] ?? formatNumber(amount),

    /** 記下輸入中的文字，回傳解析後的金額；看不懂時回傳 null */
    update(key: string, text: string): number | null {
      drafts[key] = text;
      return parseAmount(text);
    },

    /** 離開欄位：格式正確就清掉草稿並回傳 true，否則留著讓使用者修 */
    commit(key: string): boolean {
      if (isInvalid(key)) return false;
      delete drafts[key];
      return true;
    },
  };
}
