// 網址的唯一來源：路徑、query 名稱與疊層的值
export const RoutePath = { Landing: "/", Collection: "/collection", AddPolicy: "/add" } as const;

/** demo：看範例；edit：編輯哪個區塊（P-3）；data：我的資料（P-5） */
export const QueryKey = { Demo: "demo", Edit: "edit", Data: "data" } as const;

/** 疊層 query 的值：一般開啟，或開啟後直接捲到「從備份還原」 */
export const OverlayValue = { Open: "1", Restore: "restore" } as const;

export const DEMO_ROUTE = { path: RoutePath.Collection, query: { [QueryKey.Demo]: null } } as const;
