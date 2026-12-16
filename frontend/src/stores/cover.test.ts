import { beforeEach, describe, expect, it, vi } from "vitest";
import { StorageKey } from "../constants/storage";
import { createSampleDocument } from "../domain/sample";
import type { useCoverStore } from "./cover";

let store: ReturnType<typeof useCoverStore>;
let saved: Map<string, string>;
let writeCount: number;

beforeEach(async () => {
  saved = new Map();
  writeCount = 0;
  vi.resetModules();
  vi.stubGlobal("window", { addEventListener: () => {} });
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => {
      writeCount++;
      saved.set(key, value);
    },
    removeItem: (key: string) => saved.delete(key),
  });
  vi.useFakeTimers();
  vi.clearAllTimers(); // 上一個測試的 store 不要再寫進來
  store = (await import("./cover")).useCoverStore();
  store.replaceWith(createSampleDocument());
});

describe("編輯圖鑑", () => {
  it("移到別張卡片：原本那張少一筆，目標多一筆並算核對過", () => {
    const { id } = store.block("life").items[0];
    store.moveItem("life", id, "cancer");
    expect(store.block("life").items.map((i) => i.id)).not.toContain(id);
    expect(store.block("cancer").items).toMatchObject([{ id, verified: true }]);
  });
  it("移到同一張卡片不會有變化", () => {
    const before = store.snapshotBlocks();
    store.moveItem("life", store.block("life").items[0].id, "life");
    expect(store.snapshotBlocks()).toBe(before);
  });
  it("取消時還原所有改動，包含移到別張卡片的明細", () => {
    const before = store.snapshotBlocks();
    const [first, second] = store.block("life").items;
    store.moveItem("life", first.id, "cancer");
    store.editItem("life", second.id, { name: "改過", amount: 1 });
    store.setTarget("life", 1);
    store.setNote("life", "筆記");
    expect(store.snapshotBlocks()).not.toBe(before);
    store.restoreBlocks(before);
    expect(store.snapshotBlocks()).toBe(before);
  });
  it("新增、刪除、確認整張卡片", () => {
    store.addItem("cancer", { id: "manual-1", company: "", name: "自己加的", raw_text: "", amount: 50, included: true, verified: true, manual: true });
    expect(store.block("cancer").items).toHaveLength(1);
    store.removeItem("cancer", "manual-1");
    expect(store.block("cancer").items).toHaveLength(0);
    store.confirmBlock("hospital_daily");
    expect(store.block("hospital_daily").verified).toBe(true);
    expect(store.block("hospital_daily").items.every((i) => i.verified)).toBe(true);
  });
  it("還是要算：勾回自動排除的明細", () => {
    const excluded = store.block("hospital_daily").items.find((i) => i.excluded_reason)!;
    store.setItemIncluded("hospital_daily", excluded.id, true);
    expect(excluded).toMatchObject({ included: true, verified: true, excluded_reason: undefined });
  });
  it("重設單張與全部目標", () => {
    store.setTarget("life", 1);
    store.resetTarget("life");
    expect(store.block("life").target).toBe(500);
    store.resetAllTargets();
    expect(store.block("accident_medical").target).toBe(10);
  });
});

it("看範例時：編輯只改範例，重設全部目標只改自己的", () => {
  store.setTarget("life", 123);
  store.enterDemo();
  store.setTarget("life", 456);
  expect(store.state.mine.blocks.find((b) => b.id === "life")!.target).toBe(123);
  store.resetAllTargets();
  expect(store.block("life").target).toBe(456);
  expect(store.state.mine.blocks.find((b) => b.id === "life")!.target).toBe(500);
});

describe("自動存檔", () => {
  const savedDoc = () => JSON.parse(saved.get(StorageKey.CoverDocument)!);

  beforeEach(async () => {
    await vi.advanceTimersByTimeAsync(5000); // 等 replaceWith 的存檔結束
    writeCount = 0;
  });

  it("改一次只存一次，並更新 updated_at", async () => {
    const before = savedDoc().updated_at;
    store.setNote("life", "筆記");
    await vi.advanceTimersByTimeAsync(5000);
    expect(writeCount).toBe(1);
    expect(savedDoc().updated_at > before).toBe(true);
    expect(savedDoc().blocks.find((b: { id: string }) => b.id === "life").note).toBe("筆記");
    expect(JSON.parse(store.exportJson().text).updated_at).toBe(savedDoc().updated_at);
  });
  it("連續輸入合併成一次，之後再改仍會存", async () => {
    for (const note of ["a", "ab", "abc"]) {
      store.setNote("life", note);
      await vi.advanceTimersByTimeAsync(100);
    }
    await vi.advanceTimersByTimeAsync(5000);
    expect(writeCount).toBe(1);
    store.setNote("life", "abcd");
    await vi.advanceTimersByTimeAsync(5000);
    expect(writeCount).toBe(2);
  });
  it("清空後不會再把資料寫回去，之後的修改照常存檔", async () => {
    store.setNote("life", "筆記");
    store.clearAll();
    await vi.advanceTimersByTimeAsync(5000);
    expect(saved.has(StorageKey.CoverDocument)).toBe(false);
    store.setNote("life", "新的");
    await vi.advanceTimersByTimeAsync(5000);
    expect(saved.has(StorageKey.CoverDocument)).toBe(true);
  });
  it("看範例時的修改不會存檔", async () => {
    store.enterDemo();
    store.setNote("life", "範例");
    await vi.advanceTimersByTimeAsync(5000);
    expect(writeCount).toBe(0);
  });
});
