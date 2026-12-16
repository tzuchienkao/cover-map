// GA4 使用統計。只記「做了什麼操作」，不含任何保單內容（事件清單見 events.ts）。
// 沒有設定 VITE_GA_ID 時完全不動作：不載入 gtag.js、不送事件、不顯示相關介面。
import { reactive, readonly } from "vue";
import { StorageKey } from "../constants/storage";
import { loadConsent, parseConsent, saveConsent, type Consent } from "./consent";
import { EVENT_TIER, type EventName, type EventParams } from "./events";
import { cleanReferrer, pageParams, virtualPath, type VirtualPath } from "./page";

// 歐洲經濟區與英國：預設不寫 cookie（ISO 3166-1）
const NO_COOKIE_REGIONS =
  "AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO GB".split(" ");

export function createAnalytics(opts: { id?: string; debug?: boolean }) {
  const id = /^G-[A-Z0-9]+$/.test(opts.id ?? "") ? opts.id! : "";
  const enabled = id !== "";
  const consent = reactive<Consent>(enabled ? loadConsent() : { visit: false, data: "unset" });

  let started = false;
  let current: VirtualPath | null = null;
  let sent: VirtualPath | null = null;

  const w = () => window as unknown as Record<string, unknown> & { dataLayer?: unknown[] };
  // gtag.js 只認 arguments 物件，不能改成展開的陣列
  function gtag(..._args: unknown[]) {
    // eslint-disable-next-line prefer-rest-params
    w().dataLayer!.push(arguments);
  }
  const page = () => {
    const ref = cleanReferrer(document.referrer);
    return { ...pageParams(current ?? "/", location.origin, location.search), ...(ref ? { page_referrer: ref } : {}) };
  };

  function start() {
    w()[`ga-disable-${id}`] = false;
    if (started) return;
    started = true;
    w().dataLayer = w().dataLayer ?? [];
    const ads = { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" };
    gtag("consent", "default", { ...ads, analytics_storage: "denied", region: NO_COOKIE_REGIONS });
    gtag("consent", "default", { ...ads, analytics_storage: "granted" });
    gtag("js", new Date());
    // set 讓 session_start、user_engagement 等自動事件也用清理過的網址
    gtag("set", page());
    gtag("config", id, {
      ...page(),
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      ...(opts.debug ? { debug_mode: true } : {}),
    });
    const s = document.createElement("script");
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
    document.head.appendChild(s); // 被擋或離線時事件只會留在 dataLayer，不影響畫面
  }

  function stop() {
    w()[`ga-disable-${id}`] = true;
    sent = null;
    const parts = location.hostname.split(".");
    for (const pair of document.cookie.split(";")) {
      const name = pair.split("=")[0].trim();
      if (!/^_ga(_|$)/.test(name)) continue;
      const expire = `${name}=; Max-Age=0; path=/`;
      document.cookie = expire;
      for (let i = 0; i < parts.length; i++) document.cookie = `${expire}; domain=${parts.slice(i).join(".")}`;
    }
  }

  function sendPage() {
    if (!enabled || !consent.visit || !current || current === sent) return;
    sent = current;
    start();
    gtag("set", page());
    gtag("event", "page_view", page());
  }

  function apply(next: Consent) {
    const was = consent.visit;
    Object.assign(consent, next);
    if (was && !consent.visit) stop();
    else if (!was && consent.visit) sendPage();
  }

  return {
    enabled,
    consent: readonly(consent),

    init() {
      if (!enabled) return;
      if (!consent.visit) stop();
      // 在別的分頁改了選擇，這個分頁也要跟上
      window.addEventListener("storage", (e) => {
        if (e.key === StorageKey.AnalyticsConsent || e.key === null) apply(parseConsent(e.key === null ? null : e.newValue));
      });
    },

    /** 同一頁只換 query（開關疊層）不算新的瀏覽 */
    trackPage(to: { path: string; query: Record<string, unknown> }) {
      current = virtualPath(to.path, to.query);
      sendPage();
    },

    track<K extends EventName>(name: K, params: EventParams[K]) {
      if (!enabled || !consent.visit) return;
      if (EVENT_TIER[name] === "data" && consent.data !== "granted") return;
      start();
      gtag("event", name, { ...params, ...page() });
    },

    setConsent(patch: Partial<Consent>) {
      if (!enabled) return;
      const next = { ...consent, ...patch };
      saveConsent(next);
      apply(next);
    },
  };
}

export const analytics = createAnalytics({
  id: import.meta.env.VITE_GA_ID,
  debug: import.meta.env.VITE_GA_DEBUG === "1",
});
export const track = analytics.track;
