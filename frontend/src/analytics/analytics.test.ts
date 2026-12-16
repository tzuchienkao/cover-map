import { beforeEach, describe, expect, it, vi } from "vitest";
import { createAnalytics } from "./index";
import { StorageKey } from "../constants/storage";
import { parseConsent } from "./consent";
import { cleanReferrer, pageParams, virtualPath } from "./page";

const ID = "G-TEST000";
let store: Map<string, string>;
let scripts: { src: string }[];
let win: Record<string, any>;
let cookies: string[];

beforeEach(() => {
  store = new Map();
  scripts = [];
  cookies = [];
  win = { addEventListener: (_: string, fn: unknown) => (win.onStorage = fn) };
  vi.stubGlobal("window", win);
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
  vi.stubGlobal("location", { origin: "https://cover.test", hostname: "cover.test", search: "?utm_source=resume&token=abc" });
  vi.stubGlobal("document", {
    referrer: "https://cover.test/?token=abc",
    createElement: () => ({}),
    head: { appendChild: (s: { src: string }) => scripts.push(s) },
    get cookie() { return "_ga=1; _ga_TEST000=2; other=3"; },
    set cookie(v: string) { cookies.push(v); },
  });
});

const events = () => ((win.dataLayer ?? []) as IArguments[]).map((a) => [...a]).filter((a) => a[0] === "event");
const names = () => events().map((e) => e[1]);

describe("網址清理", () => {
  it("只剩固定路徑，疊層參數不外流", () => {
    expect(virtualPath("/collection", { edit: "cancer" })).toBe("/collection");
    expect(virtualPath("/collection", { demo: null, edit: "cancer" })).toBe("/collection/demo");
    expect(virtualPath("/whatever/secret", {})).toBe("/");
  });
  it("來源網址只留網域", () => {
    expect(cleanReferrer("https://mail.test/inbox/42?q=secret")).toBe("https://mail.test/");
    expect(cleanReferrer("")).toBeNull();
  });
  it("只保留 utm_*", () => {
    expect(pageParams("/add", "https://x.test", "?utm_source=a&edit=cancer&token=1").page_location).toBe("https://x.test/add?utm_source=a");
  });
});

describe("同意設定", () => {
  it("預設：訪客體驗開、資料管理未詢問；壞掉的內容退回預設", () => {
    expect(parseConsent(null)).toEqual({ visit: true, data: "unset" });
    expect(parseConsent("{oops")).toEqual({ visit: true, data: "unset" });
    expect(parseConsent('{"visit":false,"data":"x"}')).toEqual({ visit: false, data: "unset" });
  });
});

describe("analytics", () => {
  it("沒有 ID（或格式不對）時不載入也不送", () => {
    for (const id of [undefined, "", "UA-1"]) {
      const a = createAnalytics({ id });
      a.init();
      a.trackPage({ path: "/", query: {} });
      a.track("add_click", { entry: "landing" });
      a.setConsent({ visit: true, data: "granted" });
      expect(a.enabled).toBe(false);
    }
    expect(scripts).toHaveLength(0);
    expect(win.dataLayer).toBeUndefined();
    expect(store.size).toBe(0);
  });

  it("頁面瀏覽用清理過的網址，只換 query 不重複送", () => {
    const a = createAnalytics({ id: ID });
    a.init();
    a.trackPage({ path: "/collection", query: { demo: null } });
    a.trackPage({ path: "/collection", query: { demo: null, edit: "cancer" } });
    a.trackPage({ path: "/add", query: {} });
    expect(names()).toEqual(["page_view", "page_view"]);
    expect(scripts).toHaveLength(1);
    expect(events()[0][2].page_location).toBe("https://cover.test/collection/demo?utm_source=resume");
    expect(events()[0][2].page_referrer).toBe("https://cover.test/");
    expect(JSON.stringify(win.dataLayer.map((x: IArguments) => [...x]))).not.toMatch(/edit|cancer|token/);
  });

  it("資料管理事件要同意才送，之前的不補送", () => {
    const a = createAnalytics({ id: ID });
    a.init();
    a.trackPage({ path: "/collection", query: {} });
    a.track("backup_export", { trigger: "manual" });
    a.setConsent({ data: "granted" });
    expect(names()).toEqual(["page_view"]);
    a.track("data_clear", { with_backup: true });
    expect(names()).toEqual(["page_view", "data_clear"]);
    a.setConsent({ data: "denied" });
    a.track("targets_reset", {});
    expect(names()).toHaveLength(2);
  });

  it("關閉後全部不送並刪掉 _ga cookie；重新打開時補目前頁面", () => {
    const a = createAnalytics({ id: ID });
    a.init();
    a.trackPage({ path: "/", query: {} });
    a.setConsent({ visit: false, data: "granted" });
    expect(win[`ga-disable-${ID}`]).toBe(true);
    expect(cookies.some((c) => c.startsWith("_ga="))).toBe(true);
    expect(cookies.some((c) => c.startsWith("_ga_TEST000="))).toBe(true);
    expect(cookies.some((c) => c.startsWith("other"))).toBe(false);
    a.trackPage({ path: "/add", query: {} });
    a.track("add_click", { entry: "landing" });
    a.track("targets_reset", {});
    expect(names()).toEqual(["page_view"]);
    a.setConsent({ visit: true });
    expect(win[`ga-disable-${ID}`]).toBe(false);
    expect(events()[1][2].page_location).toContain("/add");
  });

  it("之前關閉過：一開始就不載入；別的分頁改了選擇會跟上", () => {
    store.set(StorageKey.AnalyticsConsent, '{"visit":false,"data":"granted"}');
    const a = createAnalytics({ id: ID });
    a.init();
    a.trackPage({ path: "/", query: {} });
    expect(scripts).toHaveLength(0);
    win.onStorage({ key: StorageKey.AnalyticsConsent, newValue: '{"visit":true,"data":"denied"}' });
    expect(scripts).toHaveLength(1);
    expect(a.consent.data).toBe("denied");
  });
});
