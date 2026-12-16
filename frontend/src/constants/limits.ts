export const BYTES_PER_KB = 1024;
export const BYTES_PER_MB = 1024 * BYTES_PER_KB;

/** 一次最多放幾張截圖 */
export const MAX_SCREENSHOT_COUNT = 10;
/** 超過這個大小就不像是備份檔 */
export const MAX_BACKUP_BYTES = 2 * BYTES_PER_MB;
/** 瀏覽器 localStorage 的大概上限，只用來顯示用量 */
export const STORAGE_QUOTA_MB = 5;

export const AUTO_SAVE_DELAY_MS = 300;
/** 更新的卡片亮多久；要比 base.css 的 .card-glow 動畫（1.6s × 2）長 */
export const CARD_GLOW_MS = 3400;
export const DOWNLOAD_URL_TTL_MS = 1000;
