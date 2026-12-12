// 請求上限。放在獨立檔案：Worker 入口檔的具名匯出必須是函式，不能匯出數字常數。
/** 前端一次只送 1 張（已壓到長邊 1280px）；上限留一點餘裕，避免單一請求耗掉大量 AI 額度 */
export const MAX_IMAGES = 2;
export const MAX_BODY_BYTES = 4 * 1024 * 1024;
/** 同一來源在這段時間內密碼錯滿次數，就鎖住同樣長的時間 */
export const MAX_WRONG_PASSCODES = 10;
export const LOCK_MS = 10 * 60 * 1000;
