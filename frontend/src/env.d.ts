/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Worker 網址（W8）；未設定時用本機 wrangler dev */
  readonly VITE_WORKER_URL?: string;
}
