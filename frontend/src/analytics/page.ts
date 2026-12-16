// 網址清理：GA4 只會看到固定的虛擬路徑，不含 ?edit=cancer 這類參數。
import { QueryKey, RoutePath } from "../constants/routes";

export type VirtualPath = (typeof RoutePath)[keyof typeof RoutePath] | typeof DEMO_VIRTUAL_PATH;

/** 範例圖鑑在統計裡的路徑；網站本身沒有這個網址 */
const DEMO_VIRTUAL_PATH = "/collection/demo";

const TITLES: Record<VirtualPath, string> = {
  [RoutePath.Landing]: "首頁",
  [RoutePath.Collection]: "我的圖鑑",
  [DEMO_VIRTUAL_PATH]: "範例圖鑑",
  [RoutePath.AddPolicy]: "加入保單",
};
const UTM = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "utm_id"];

export function virtualPath(path: string, query: Record<string, unknown>): VirtualPath {
  if (path === RoutePath.AddPolicy) return RoutePath.AddPolicy;
  if (path === RoutePath.Collection) return QueryKey.Demo in query ? DEMO_VIRTUAL_PATH : RoutePath.Collection;
  return RoutePath.Landing;
}

/** 來源網址只留網域。沒有來源時回傳 null（不能送空字串，gtag 會改用原本的 document.referrer） */
export function cleanReferrer(referrer: string): string | null {
  try {
    const { origin } = new URL(referrer);
    return origin === "null" ? null : `${origin}/`;
  } catch {
    return null;
  }
}

/** `search` 是網址的查詢字串；只保留 utm_*，供來源分析 */
export function pageParams(path: VirtualPath, origin: string, search: string) {
  const from = new URLSearchParams(search);
  const keep = new URLSearchParams();
  for (const k of UTM) {
    const v = from.get(k);
    if (v) keep.set(k, v);
  }
  const qs = keep.toString();
  return { page_location: `${origin}${path}${qs ? `?${qs}` : ""}`, page_title: TITLES[path] };
}
