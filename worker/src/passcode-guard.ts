import { DurableObject } from "cloudflare:workers";
import { LOCK_MS, MAX_WRONG_PASSCODES } from "./limits";

interface Wrong {
  count: number;
  /** 到這個時間就重新計算 */
  until: number;
}

/**
 * 通關密碼錯誤次數（W6）。每個來源一個物件，請求會依序處理，
 * 所以換連線、換機房或同時送大量請求都算在一起。
 */
export class PasscodeGuard extends DurableObject {
  /**
   * 登記一次密碼比對結果，回傳還要鎖多少秒（0 代表沒有鎖）。
   * 鎖住時密碼正確也不放行；鎖住期間再試不會延長時間。
   */
  async check(correct: boolean): Promise<number> {
    const now = Date.now();
    const saved = await this.ctx.storage.get<Wrong>("wrong");
    const wrong = saved && saved.until > now ? saved : { count: 0, until: now + LOCK_MS };
    if (wrong.count >= MAX_WRONG_PASSCODES) return Math.ceil((wrong.until - now) / 1000);
    if (correct) return 0;

    const count = wrong.count + 1;
    // 剛好到上限時從現在起算，鎖滿整段時間
    const until = count >= MAX_WRONG_PASSCODES ? now + LOCK_MS : wrong.until;
    await this.ctx.storage.put<Wrong>("wrong", { count, until });
    await this.ctx.storage.setAlarm(until);
    return 0;
  }

  /** 時間到就清掉，不留下任何來源的紀錄 */
  async alarm() {
    await this.ctx.storage.deleteAll();
  }
}
