/**
 * 次數限制用的來源識別。IPv6 只取前 64 位元：一個用戶通常拿到整段 /64，
 * 用完整位址當 key 的話，換個位址就能繞過限制。
 */
export function clientKey(ip: string | null): string {
  if (!ip) return "unknown";
  if (!ip.includes(":")) return ip;
  const [head, tail] = ip.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  if (tail === undefined) return `${left.slice(0, 4).map(trim).join(":")}::/64`;
  const right = tail ? tail.split(":") : [];
  const fill = Array(Math.max(0, 8 - left.length - right.length)).fill("0");
  return `${[...left, ...fill, ...right].slice(0, 4).map(trim).join(":")}::/64`;
}
const trim = (g: string) => g.replace(/^0+(?=.)/, "");
