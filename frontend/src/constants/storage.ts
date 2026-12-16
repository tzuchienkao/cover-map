// 瀏覽器儲存的 key。改名會讀不到使用者原本的資料。
// CoverDocument 在 index.html 的開頁程式也有一份（那時 Vue 還沒載入），由 constants.test.ts 確認一致。
export const StorageKey = {
  CoverDocument: "mapfolio:cover:v1",
  AnalyticsConsent: "mapfolio:analytics:v1",
  /** 放 sessionStorage，只記在這個分頁 */
  Passcode: "mapfolio:passcode",
} as const;
