import { expect, it } from "vitest";
import indexHtml from "../../index.html?raw";
import { StorageKey } from "./storage";

it("index.html 開頁程式讀的存檔 key 和 StorageKey 一致", () => {
  const keys = [...indexHtml.matchAll(/localStorage\.getItem\("([^"]+)"\)/g)].map((m) => m[1]);
  expect(keys).toEqual([StorageKey.CoverDocument]);
});
