// 單筆保單明細的共用行為
import type { PolicyItem } from "../types/cover";

export const formatItemLabel = (item: Pick<PolicyItem, "company" | "name">) => (item.company ? `${item.company} · ${item.name}` : item.name);

/** 勾選要不要算進去。把系統自動排除的勾回來，代表使用者明確選擇「還是要算」 */
export function setItemIncluded(item: PolicyItem, included: boolean) {
  item.included = included;
  if (included && item.excluded_reason) {
    item.excluded_reason = undefined;
    item.verified = true;
  }
}
