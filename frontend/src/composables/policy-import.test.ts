import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { effectScope, type EffectScope } from "vue";
import { StorageKey } from "../constants/storage";
import { ImportStep, JobStatus } from "../domain/import-flow";
import { ImportMode, type ParseResponse } from "../domain/merge";
import { createSampleDocument } from "../domain/sample";
import { ScreenshotType, type BlockId } from "../types/cover";

// 用檔名當雜湊，同名就是同一張截圖
vi.mock("../utils/image", () => ({
  compressImageToDataUrl: async (file: File) => {
    if (file.name.startsWith("broken")) throw new Error("圖片格式無法載入");
    return `data:${file.name}`;
  },
  hashFileSha256: async (file: File) => `hash-${file.name}`,
  isLoadableImage: async (url: string) => !url.includes("unsupported"),
}));

type Reply = Response | Promise<Response> | Error;
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const policy = (amount: number, type: ScreenshotType = ScreenshotType.Detail, id: BlockId = "hospital_daily"): ParseResponse => ({
  screenshot_type: type,
  blocks: [{ id, uncertain: false, items: [{ company: "甲人壽", name: "住院日額", raw_text: `日額 ${amount} 元`, amount }] }],
});
const REJECTED = { wrong: () => reply({}, 401), locked: () => reply({ code: "PASSCODE_LOCKED" }, 429) };
const LIMITED = () => reply({ code: "RATE_LIMITED" }, 429);
const UNREADABLE = () => reply({ code: "AI_NO_JSON" }, 502);

let scope: EffectScope;
let session: Map<string, string>;
let sent: string[];
let respond: (image: string) => Reply;
let isOnline: boolean;
let revoked: string[];
const onLeave = vi.fn();
const onSaved = vi.fn();

const image = (name: string) => new File([name], name, { type: "image/png" });
const images = (count: number) => Array.from({ length: count }, (_, i) => image(`${i}.png`));

async function startImport() {
  const { usePolicyImport } = await import("./policy-import");
  return scope.run(() => usePolicyImport({ onLeave, onSaved }))!;
}
async function getStore() {
  return (await import("../stores/cover")).useCoverStore();
}
/** 已經輸入過密碼、確認過個資，並放好截圖 */
async function startWithScreenshots(...names: string[]) {
  session.set(StorageKey.Passcode, "secret");
  const flow = await startImport();
  flow.queue.setPrivacyConfirmed(true);
  await flow.queue.addFiles(names.map(image));
  return flow;
}
const waitUntilStopped = (flow: Awaited<ReturnType<typeof startImport>>) => vi.waitUntil(() => !flow.queue.isRunning);
const getStatuses = (flow: Awaited<ReturnType<typeof startImport>>) => flow.queue.jobs.map((job) => job.status);

beforeEach(() => {
  const storage = (map: Map<string, string>) => ({
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  });
  vi.resetModules();
  onLeave.mockReset();
  onSaved.mockReset();
  scope = effectScope();
  session = new Map();
  sent = [];
  revoked = [];
  isOnline = true;
  respond = () => reply(policy(1000));
  vi.stubGlobal("window", { addEventListener: () => {} });
  vi.stubGlobal("localStorage", storage(new Map()));
  vi.stubGlobal("sessionStorage", storage(session));
  vi.stubGlobal("navigator", { get onLine() { return isOnline; } });
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as { images?: string[] };
    const name = body.images?.[0] ?? "verify";
    sent.push(name.replace("data:", ""));
    const result = await respond(name);
    if (result instanceof Error) throw result;
    return result;
  });
  vi.spyOn(URL, "createObjectURL").mockImplementation((file) => `blob:${(file as File).name}`);
  vi.spyOn(URL, "revokeObjectURL").mockImplementation((url) => void revoked.push(url));
});
afterEach(() => {
  scope.stop();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("① 通關密碼", () => {
  it("密碼正確：記在這個分頁並進到放截圖", async () => {
    const flow = await startImport();
    expect(flow.step).toBe(ImportStep.Passcode);
    flow.passcodeForm.setText("  secret ");
    await flow.passcodeForm.submit();
    expect(session.get(StorageKey.Passcode)).toBe("secret");
    expect(flow.step).toBe(ImportStep.Screenshots);
  });
  it.each([
    ["密碼錯誤", REJECTED.wrong, "unauthorized"],
    ["錯太多次", REJECTED.locked, "locked"],
    ["試太快", LIMITED, "limited"],
    ["服務中斷", () => reply({}, 500), "service"],
    ["連不上", () => new Error("offline"), "service"],
    ["不會顯示截圖才有的錯誤", UNREADABLE, "service"],
  ])("%s：留在這一步並顯示原因，重新輸入就清掉", async (_name, response, kind) => {
    respond = response;
    const flow = await startImport();
    flow.passcodeForm.setText("wrong");
    await flow.passcodeForm.submit();
    expect(flow.step).toBe(ImportStep.Passcode);
    expect(flow.passcodeForm.error).toBe(kind);
    expect(session.has(StorageKey.Passcode)).toBe(false);
    flow.passcodeForm.setText("wrong2");
    expect(flow.passcodeForm.error).toBeNull();
  });
  it("空白不送出；這個分頁輸入過就直接放截圖", async () => {
    const flow = await startImport();
    flow.passcodeForm.setText("   ");
    await flow.passcodeForm.submit();
    expect(sent).toEqual([]);
    session.set(StorageKey.Passcode, "secret");
    expect((await startImport()).step).toBe(ImportStep.Screenshots);
  });
});

describe("② 放截圖", () => {
  it("沒確認遮好個資前，不能放截圖也不能繼續", async () => {
    session.set(StorageKey.Passcode, "secret");
    const flow = await startImport();
    await flow.queue.addFiles([image("a.png")]);
    expect(flow.queue.screenshots).toHaveLength(0);
    flow.goNext();
    expect(flow.step).toBe(ImportStep.Screenshots);
  });
  it("略過不是圖片的檔案和重複的截圖，收 HEIC", async () => {
    const flow = await startWithScreenshots("a.png", "a.png");
    await flow.queue.addFiles([new File(["x"], "note.txt", { type: "text/plain" }), new File(["x"], "b.HEIC")]);
    expect(flow.queue.screenshots.map((job) => job.name)).toEqual(["a.png", "b.HEIC"]);
  });
  it("沒放進來的會說明原因；再放一次就重新計算", async () => {
    const flow = await startWithScreenshots("a.png");
    await flow.queue.addFiles([image("a.png"), image("unsupported.heic"), new File(["x"], "保單.pdf", { type: "application/pdf" })]);
    expect(flow.queue.skipped).toEqual({ notImage: 1, duplicate: 1, unsupported: 1 });
    expect(flow.queue.screenshots).toHaveLength(1);
    expect(revoked).toEqual(["blob:unsupported.heic"]);
    await flow.queue.addFiles([image("b.png")]);
    expect(flow.queue.skipped).toEqual({ notImage: 0, duplicate: 0, unsupported: 0 });
  });
  it("之前整理過的會跳過，可以選擇再整理一次", async () => {
    const store = await getStore();
    store.state.mine.parsed_files.push({ name: "a.png", hash: "hash-a.png" });
    const flow = await startWithScreenshots("a.png");
    expect(flow.canGoNext).toBe(false);
    flow.queue.parseAgain(flow.queue.screenshots[0]);
    expect(flow.queue.parsedBeforeCount).toBe(0);
    expect(flow.canGoNext).toBe(true);
  });
  it("最多 10 張，多的不放並提示；拿掉一張就清掉提示與縮圖", async () => {
    const flow = await startWithScreenshots();
    await flow.queue.addFiles(images(12));
    expect(flow.queue.screenshots).toHaveLength(10);
    expect(flow.queue).toMatchObject({ hasOverflow: true, isFull: true });
    flow.queue.removeScreenshot(flow.queue.screenshots[0]);
    expect(flow.queue).toMatchObject({ hasOverflow: false, isFull: false });
    expect(revoked).toEqual(["blob:0.png"]);
  });
  it("離開時釋放所有縮圖", async () => {
    await startWithScreenshots("a.png", "b.png");
    scope.stop();
    expect(revoked).toEqual(["blob:a.png", "blob:b.png"]);
  });
  it("取消會離開", async () => {
    (await startWithScreenshots()).goBack();
    expect(onLeave).toHaveBeenCalledOnce();
  });
});

describe("③ AI 整理中", () => {
  it("一張沒讀到不影響其他張，可以重試或跳過", async () => {
    respond = (name) => (name.includes("b.png") ? UNREADABLE() : reply(policy(1000)));
    const flow = await startWithScreenshots("a.png", "b.png", "broken.png", "c.png");
    flow.goNext();
    await waitUntilStopped(flow);
    expect(getStatuses(flow)).toEqual([JobStatus.Done, JobStatus.Failed, JobStatus.Failed, JobStatus.Done]);
    expect(sent).toEqual(["a.png", "b.png", "c.png"]);
    respond = () => reply(policy(2000));
    flow.queue.retry(flow.queue.jobs[1]);
    await waitUntilStopped(flow);
    flow.queue.skip(flow.queue.jobs[2]);
    expect(getStatuses(flow)).toEqual([JobStatus.Done, JobStatus.Done, JobStatus.Skipped, JobStatus.Done]);
    expect(flow.canGoNext).toBe(true);
  });
  it("服務忙線：整批暫停，後面的不送出；再試一次會接著整理", async () => {
    respond = (name) => (name.includes("b.png") ? LIMITED() : reply(policy(1000)));
    const flow = await startWithScreenshots("a.png", "b.png", "c.png");
    flow.goNext();
    await waitUntilStopped(flow);
    expect(flow.queue.pauseReason).toBe("limited");
    expect(getStatuses(flow)).toEqual([JobStatus.Done, JobStatus.Waiting, JobStatus.Waiting]);
    expect(flow.canGoNext).toBe(false);
    respond = () => reply(policy(1000));
    await flow.queue.run();
    expect(sent).toEqual(["a.png", "b.png", "b.png", "c.png"]);
    expect(flow.queue).toMatchObject({ pauseReason: null, isFinished: true });
  });
  it("暫停後不等了：跳過剩下的，用整理好的繼續", async () => {
    respond = (name) => (name.includes("b.png") ? reply({ code: "AI_CALL_FAILED" }, 502) : reply(policy(1000)));
    const flow = await startWithScreenshots("a.png", "b.png");
    flow.goNext();
    await waitUntilStopped(flow);
    expect(flow.canGoNext).toBe(false);
    flow.queue.stop();
    expect(getStatuses(flow)).toEqual([JobStatus.Done, JobStatus.Skipped]);
    expect(flow.queue.pauseReason).toBeNull();
    flow.goNext();
    expect(flow.step).toBe(ImportStep.Review);
  });
  it("離線時不送出", async () => {
    isOnline = false;
    const flow = await startWithScreenshots("a.png");
    flow.goNext();
    await waitUntilStopped(flow);
    expect(flow.queue.pauseReason).toBe("service");
    expect(sent).toEqual([]);
  });
  it.each([
    ["失效", REJECTED.wrong, "unauthorized"],
    ["被鎖住", REJECTED.locked, "locked"],
  ])("密碼%s：清掉密碼、回到第 1 步，截圖還留著", async (_name, response, kind) => {
    respond = response;
    const flow = await startWithScreenshots("a.png", "b.png");
    flow.goNext();
    await waitUntilStopped(flow);
    expect(flow.step).toBe(ImportStep.Passcode);
    expect(flow.passcodeForm.error).toBe(kind);
    expect(session.has(StorageKey.Passcode)).toBe(false);
    expect(getStatuses(flow)).toEqual([JobStatus.Waiting, JobStatus.Waiting]);
  });
  it("剩下的先不要：正在整理的跑完，其他跳過；回上一步後可以重來", async () => {
    let finish = (_response: Response) => {};
    respond = () => new Promise<Response>((resolve) => (finish = resolve));
    const flow = await startWithScreenshots("a.png", "b.png");
    flow.goNext();
    await vi.waitUntil(() => sent.length === 1);
    flow.queue.stop();
    finish(reply(policy(1000)));
    await waitUntilStopped(flow);
    expect(getStatuses(flow)).toEqual([JobStatus.Done, JobStatus.Skipped]);
    flow.goBack();
    expect(flow.step).toBe(ImportStep.Screenshots);
    expect(getStatuses(flow)).toEqual([JobStatus.Done, JobStatus.Waiting]);
  });
  describe("整理到一半", () => {
    let finishCurrent: (response?: Response) => void;
    const waitForSent = (count: number) => vi.waitFor(() => expect(sent).toHaveLength(count));
    /** 等一下，確認沒有再多送 */
    const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
    beforeEach(() => {
      respond = () => new Promise<Response>((resolve) => (finishCurrent = (response = reply(policy(1000))) => resolve(response)));
    });

    it("離開頁面：剩下的不再送出", async () => {
      const flow = await startWithScreenshots("a.png", "b.png", "c.png");
      flow.goNext();
      await waitForSent(1);
      scope.stop();
      finishCurrent();
      await settle();
      expect(sent).toEqual(["a.png"]);
    });
    it("回上一步：剩下的不再送出，正在整理的那張會留下結果", async () => {
      const flow = await startWithScreenshots("a.png", "b.png");
      flow.goNext();
      await waitForSent(1);
      flow.goBack();
      finishCurrent();
      await waitUntilStopped(flow);
      expect(sent).toEqual(["a.png"]);
      expect(getStatuses(flow)).toEqual([JobStatus.Done, JobStatus.Waiting]);
    });
    it("回上一步又馬上開始：接著整理，同一張不會送兩次，新放的也會整理", async () => {
      const flow = await startWithScreenshots("a.png", "b.png");
      flow.goNext();
      await waitForSent(1);
      flow.goBack();
      await flow.queue.addFiles([image("new.png")]);
      flow.goNext();
      await settle();
      expect(sent).toEqual(["a.png"]);
      for (const count of [2, 3]) {
        finishCurrent();
        await waitForSent(count);
      }
      finishCurrent();
      await waitUntilStopped(flow);
      expect(sent).toEqual(["a.png", "b.png", "new.png"]);
      expect(flow.queue.isFinished).toBe(true);
    });
    it("先按剩下的不要、再回上一步重新開始：剩下的會照常整理", async () => {
      const flow = await startWithScreenshots("a.png", "b.png");
      flow.goNext();
      await waitForSent(1);
      flow.queue.stop();
      flow.goBack();
      flow.goNext();
      finishCurrent();
      await waitForSent(2);
      finishCurrent();
      await waitUntilStopped(flow);
      expect(getStatuses(flow)).toEqual([JobStatus.Done, JobStatus.Done]);
    });
    it("重試前面沒讀到的那張：這一輪就會補整理", async () => {
      const flow = await startWithScreenshots("a.png", "b.png");
      flow.goNext();
      await waitForSent(1);
      finishCurrent(UNREADABLE());
      await waitForSent(2);
      flow.queue.retry(flow.queue.jobs[0]);
      finishCurrent();
      await waitForSent(3);
      finishCurrent();
      await waitUntilStopped(flow);
      expect(sent).toEqual(["a.png", "b.png", "a.png"]);
      expect(getStatuses(flow)).toEqual([JobStatus.Done, JobStatus.Done]);
    });
  });
  it("一張都沒讀到就不能看結果", async () => {
    respond = UNREADABLE;
    const flow = await startWithScreenshots("a.png");
    flow.goNext();
    await waitUntilStopped(flow);
    expect(flow.queue.isNothingRead).toBe(true);
    expect(flow.canGoNext).toBe(false);
  });
});

describe("④ 看看結果 ⑤ 收進圖鑑", () => {
  async function startReview(...names: string[]) {
    const flow = await startWithScreenshots(...names);
    flow.goNext();
    await waitUntilStopped(flow);
    flow.goNext();
    return flow;
  }

  it("金額看不懂時留在這一步，並展開那張卡片；改好才能繼續", async () => {
    const flow = await startReview("a.png");
    const { id, items } = flow.preview.cardChanges[0];
    const { drafts } = flow.preview;
    drafts.update(items[0].item.id, "1.2.3", 1000);
    flow.preview.toggleCard(id);
    expect(flow.preview.isCardOpen(id)).toBe(false);
    flow.goNext();
    expect(flow.step).toBe(ImportStep.Review);
    expect(flow.preview.isCardOpen(id)).toBe(true);
    drafts.update(items[0].item.id, "1200", 1000);
    flow.goNext();
    expect(flow.step).toBe(ImportStep.Confirm);
  });
  it("兩張截圖拍到同一筆：核對時就提醒可能算了兩次", async () => {
    const flow = await startReview("a.png", "b.png");
    expect(flow.preview.cardChanges[0].items.map((row) => row.ruleHit?.rule)).toEqual([undefined, "R4"]);
  });
  it("修改會一起收進去；收進去之前不動存檔", async () => {
    const store = await getStore();
    const flow = await startReview("a.png");
    const { item } = flow.preview.cardChanges[0].items[0];
    flow.preview.editText(item.id, { company: "改過人壽" });
    flow.preview.editItem(item.id, { amount: 2500 });
    expect(flow.preview.cardChanges[0].after.current).toBe(2500);
    expect(store.mineIsEmpty.value).toBe(true);
    flow.goNext();
    flow.goNext();
    expect(onSaved).toHaveBeenCalledOnce();
    expect(store.block("hospital_daily").items).toMatchObject([{ company: "改過人壽", name: "住院日額", amount: 2500, source_file: "a.png" }]);
    expect(store.takeRecentlyUpdated()).toEqual(["hospital_daily"]);
  });
  it("總覽頁和明細頁重複時拿掉總覽頁；取消明細頁會自動補回來", async () => {
    respond = (name) => reply(name.includes("sum") ? policy(3000, ScreenshotType.Summary) : policy(1000));
    const flow = await startReview("sum.png", "detail.png");
    expect(flow.preview).toMatchObject({ excludedCount: 1 });
    const detail = flow.preview.cardChanges[0].items[1].item;
    flow.preview.editItem(detail.id, { included: false });
    expect(flow.preview.excludedCount).toBe(0);
    expect(flow.preview.cardChanges[0].after.current).toBe(3000);
  });
  it("進到第 4 步展開第一張和要再確認的；手動收合後，從第 5 步回來仍保持", async () => {
    respond = (name) => reply(name.includes("a") ? policy(1000) : policy(300, ScreenshotType.Detail, "life"));
    const flow = await startReview("a.png", "b.png");
    expect(flow.preview.isCardOpen("hospital_daily")).toBe(true);
    flow.preview.toggleCard("hospital_daily");
    flow.goNext();
    expect(flow.step).toBe(ImportStep.Confirm);
    flow.goBack();
    expect(flow.step).toBe(ImportStep.Review);
    expect(flow.preview.isCardOpen("hospital_daily")).toBe(false);
  });
  it("已經有圖鑑：可以整本換掉，只留這次的", async () => {
    const store = await getStore();
    store.replaceWith(createSampleDocument());
    const flow = await startReview("a.png");
    expect(flow.preview.canChooseMode).toBe(true);
    flow.goNext();
    flow.preview.setMode(ImportMode.Replace);
    expect(flow.preview.beforeSummary.collected).toBe(0);
    flow.goNext();
    expect(store.state.mine.blocks.filter((block) => block.items.length).map((block) => block.id)).toEqual(["hospital_daily"]);
  });
  it("看範例時不能選方式，範例也不會被收進去", async () => {
    const store = await getStore();
    store.enterDemo();
    const flow = await startReview("a.png");
    expect(flow.preview.canChooseMode).toBe(false);
    flow.goNext();
    flow.goNext();
    expect(store.isDemo.value).toBe(false);
    expect(store.state.mine.blocks.flatMap((block) => block.items)).toHaveLength(1);
  });
  it("整理過的截圖下次會跳過", async () => {
    const flow = await startReview("a.png");
    flow.goNext();
    flow.goNext();
    const next = await startWithScreenshots("a.png", "b.png");
    expect(next.queue.parsedBeforeCount).toBe(1);
    expect(next.queue.jobs.map((job) => job.name)).toEqual(["b.png"]);
  });
});
