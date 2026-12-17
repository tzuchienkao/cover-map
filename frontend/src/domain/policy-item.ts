// 單筆保單明細的共用行為
import { Unit, YUAN_PER_WAN, type PolicyItem } from "../types/cover";

export const formatItemLabel = (item: Pick<PolicyItem, "company" | "name">) => (item.company ? `${item.company} · ${item.name}` : item.name);

/** 換到單位不同的卡片時換算金額；元/日與元/月都以元計，數字不變 */
export function convertUnit(amount: number, from: Unit, to: Unit): number {
  if ((from === Unit.Wan) === (to === Unit.Wan)) return amount;
  return Number((from === Unit.Wan ? amount * YUAN_PER_WAN : amount / YUAN_PER_WAN).toFixed(4));
}

/** 去掉「保險」「股份有限公司」等字，讓簡稱和全名比得起來；總覽、存摺這類不是公司名稱，當成不知道 */
const normalizeCompany = (company: string) =>
  /存摺|總覽|合計|彙總/.test(company) ? "" : company.replace(/臺/g, "台").replace(/產物保險/g, "產險").replace(/保險|股份|有限|公司|\s/g, "");

/** 兩筆是不是同一家公司；有一邊不知道時當成可能相同 */
export function isSameCompany(a: Pick<PolicyItem, "company">, b: Pick<PolicyItem, "company">): boolean {
  const [x, y] = [normalizeCompany(a.company), normalizeCompany(b.company)];
  return x.includes(y) || y.includes(x);
}

/** 勾選要不要算進去。把系統自動排除的勾回來，代表使用者明確選擇「還是要算」 */
export function setItemIncluded(item: PolicyItem, included: boolean) {
  item.included = included;
  if (included && item.excluded_reason) {
    item.excluded_reason = undefined;
    item.verified = true;
  }
}
