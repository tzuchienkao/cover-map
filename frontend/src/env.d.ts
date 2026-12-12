/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Worker 網址（W8）；未設定時用本機 wrangler dev */
  readonly VITE_WORKER_URL?: string;
  /** GA4 評估 ID（G-XXXX）；未設定時完全不載入使用統計 */
  readonly VITE_GA_ID?: string;
  /** 設為 1 時事件會出現在 GA4 的 DebugView */
  readonly VITE_GA_DEBUG?: string;
}
