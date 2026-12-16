const pad = (n: number) => String(n).padStart(2, "0");

/** 2026-12-17（裝置所在時區） */
export function formatDate(value: string | Date): string {
  const d = new Date(value);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 2026-12-17 09:05 */
export function formatDateTime(value: string | Date): string {
  const d = new Date(value);
  return `${formatDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** 12-17 */
export const formatMonthDay = (value: string | Date) => formatDate(value).slice(5);
