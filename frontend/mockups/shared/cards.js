// CoverMap 看稿用共用物件（P-1、P-2 共用；實作時對應 Vue 元件）
// 原則：頁面上所有「卡」都是同一個 CoverCard 解剖結構，只開關部位，不另做樣式。
//
// CoverCard 解剖（由上到下）：
//   紙膠帶 → 色塊（左上標籤、右上再確認、中央白圓圖示）→ 內文（標題、說明、金額、程度點）→ 右下印章
//   tone：ok / low（燈號）、info（說明用，模組藍）；gap 為未收集空卡
//   印章只代表燈號，info 卡不蓋章。

export const ICON = {
  medical: '<path d="M12 6v12M6 12h12" />',
  bed: '<path d="M3 18V8M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5" /><circle cx="7" cy="11" r="1.5" />',
  bandage: '<rect x="3" y="9" width="18" height="6" rx="3" transform="rotate(-35 12 12)" /><path d="M10.5 10.5h.01M13.5 13.5h.01" />',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />',
  care: '<circle cx="12" cy="5.5" r="2.5" /><path d="M12 8.5v6M8.5 21l3.5-6.5 3.5 6.5M8 11.5h8" />',
  home: '<path d="M4 11l8-6 8 6v9H4z" /><path d="M10 20v-5h4v5" />',
  phone: '<rect x="6" y="2.5" width="12" height="19" rx="2.5" /><path d="M10 18.5h4M9 8h6M9 11h4" />',
  spark: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" /><path d="M18 15l.8 2.2 2.2.8-2.2.8L18 21l-.8-2.2-2.2-.8 2.2-.8z" />',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" /><path d="M9 8h7M9 11h5" />',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2.5" /><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3" />',
  image: '<rect x="3" y="4" width="18" height="16" rx="2.5" /><circle cx="9" cy="10" r="1.8" /><path d="M21 16l-5-5-8 9" />',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14" />',
  upload: '<path d="M12 15V4M7 9l5-5 5 5M5 20h14" />',
  reset: '<path d="M4 12a8 8 0 1 0 2.5-5.8L4 8.5M4 4v4.5h4.5" />',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />',
};
export const svg = (k, cls = "h-6 w-6") =>
  `<svg viewBox="0 0 24 24" class="${cls}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;

const TONE = {
  ok: { band: "bg-ok-bg", text: "text-ok-text", stamp: "border-ok", dot: "bg-ok", level: 3, word: "夠了" },
  low: { band: "bg-low-bg", text: "text-low-text", stamp: "border-low", dot: "bg-low", level: 2, word: "有點少" },
  info: { band: "bg-cover-50", text: "text-module-700" },
};
const TAPE = ["bg-star/35", "bg-cover-200/80", "bg-ok-line/90", "bg-low-line/90"];
const TILT = ["-rotate-1", "rotate-1", "rotate-[0.5deg]", "-rotate-[0.5deg]"];
let k = 0;
const next = () => [TAPE[k % 4], TILT[k++ % 4]];

/**
 * @param {object} c
 * @param {string} c.label   左上標籤（No.02、Step 1）
 * @param {string} c.icon
 * @param {string} c.title
 * @param {string} [c.desc]  說明；手機預設隱藏，descAlways 時一律顯示
 * @param {string} [c.value] 金額
 * @param {"ok"|"low"|"info"|"gap"} c.tone
 * @param {boolean} [c.recheck]
 * @param {boolean} [c.tall]  色塊延展填滿（責任支柱）
 */
export function coverCard(c) {
  const [tape, tilt] = next();
  const bandH = c.tall ? "min-h-20 flex-1" : "h-20 sm:h-[72px]";
  const desc = c.desc ? `<p class="${c.descAlways ? "" : "hidden sm:block"} text-caption text-ink-subtle">${c.desc}</p>` : "";

  if (c.tone === "gap") {
    return `
      <button type="button" class="${tilt} group flex h-full w-full flex-col rounded-[20px] border-2 border-dashed border-line-strong bg-surface/70 text-left transition duration-200 ease-standard hover:rotate-0 hover:border-gap-line">
        <div class="relative flex ${bandH} w-full items-center justify-center rounded-t-[18px] bg-[repeating-linear-gradient(135deg,var(--color-canvas)_0_10px,var(--color-surface)_10px_20px)]">
          <span class="absolute left-3 top-2 text-caption font-semibold tabular-nums text-ink-subtle">${c.label}</span>
          <span class="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-xl font-bold text-line-strong">?</span>
        </div>
        <div class="flex flex-1 flex-col px-3 pb-3 pt-2">
          <h3 class="font-bold text-ink-muted">${c.title}</h3>
          ${desc}
          <p class="mt-auto pt-2 text-caption font-bold text-gap-text">還沒收集 <span class="hidden sm:inline">· 看看怎麼補 →</span></p>
        </div>
      </button>`;
  }

  const t = TONE[c.tone];
  const dots = t.level
    ? `<div class="mt-auto flex items-center gap-1 pt-2">${[0, 1, 2].map((d) => `<i class="h-1.5 w-1.5 rounded-full ${d < t.level ? t.dot : "bg-line"}"></i>`).join("")}</div>`
    : "";
  const stamp = t.word
    ? `<span class="absolute -bottom-2 -right-2 -rotate-12 rounded-full border-2 ${t.stamp} bg-surface px-2 py-0.5 text-caption font-bold ${t.text} shadow-card">${t.word}</span>`
    : "";
  const recheck = c.recheck
    ? '<span class="absolute right-2 top-2 rounded-full border border-dashed border-src-uncertain bg-surface px-1.5 text-caption text-ink-muted"><span class="sm:hidden">?</span><span class="hidden sm:inline">再確認</span></span>'
    : "";
  const tag = c.tone === "info" ? "div" : "button";

  return `
    <${tag} ${tag === "button" ? 'type="button"' : ""} class="${tilt} group relative flex h-full w-full flex-col rounded-[20px] bg-surface text-left shadow-card ring-1 ring-line transition duration-200 ease-standard ${tag === "button" ? "hover:-translate-y-1 hover:rotate-0 hover:shadow-hover" : ""} ${c.recheck ? "outline-2 outline-dashed outline-offset-2 outline-src-uncertain" : ""}">
      <span class="absolute -top-2.5 left-1/2 z-10 h-5 w-14 -translate-x-1/2 -rotate-3 rounded-sm ${tape}" aria-hidden="true"></span>
      <div class="relative flex ${bandH} w-full items-center justify-center rounded-t-[20px] ${t.band}">
        <span class="absolute left-3 top-2 text-caption font-semibold tabular-nums ${t.text}">${c.label}</span>
        ${recheck}
        <span class="flex h-11 w-11 items-center justify-center rounded-full bg-surface ${t.text} shadow-card">${svg(c.icon)}</span>
      </div>
      <div class="flex flex-col px-3 pb-3 pt-2 ${c.tall ? "" : "flex-1"}">
        <h3 class="font-bold text-ink">${c.title}</h3>
        ${desc}
        ${c.value ? `<p class="mt-1 text-sm font-semibold tabular-nums text-ink-muted">${c.value}</p>` : ""}
        ${dots}
      </div>
      ${stamp}
    </${tag}>`;
}

/** ✦ 區塊標題（同一種樣式用在所有頁面） */
export const starHeading = (text, align = "center") =>
  `<h3 class="mb-3 flex items-center ${align === "center" ? "justify-center" : ""} gap-1.5 text-sm font-bold text-ink-muted"><span class="text-star" aria-hidden="true">✦</span>${text}</h3>`;

const no = (n) => `No.${String(n).padStart(2, "0")}`;
const toCard = (i, extra = {}) => coverCard({ label: no(i.no), icon: i.icon, title: i.name, desc: i.desc, value: i.value, tone: i.s, recheck: i.recheck, ...extra });

/** 保障金字塔：頂 1／中 2／底 3（寬度 1:2:3），右側責任支柱；手機支柱排到最下方 */
export function coverPyramid({ tiers, pillar, pillarCol = "lg:grid-cols-[minmax(0,1fr)_180px]" }) {
  return `
    <div class="grid gap-6 ${pillarCol} lg:gap-8">
      <div class="space-y-5">
        ${tiers.map((t) => `
          <section class="mx-auto ${t.width}">
            ${starHeading(t.name)}
            <div class="grid ${t.cols} gap-3 sm:gap-5">${t.items.map((i) => toCard(i)).join("")}</div>
          </section>`).join("")}
      </div>
      <section class="mx-auto flex w-[34%] flex-col lg:w-full">
        ${starHeading(pillar.group)}
        <div class="flex-1">${toCard(pillar, { tall: true })}</div>
      </section>
    </div>`;
}

/** 收集進度格 */
export const slots = (total, missing, size = "h-2.5") =>
  Array.from({ length: total }, (_, i) => `<i class="${size} flex-1 rounded-full ${missing.includes(i + 1) ? "border border-dashed border-line-strong bg-surface" : "bg-module-500"}"></i>`).join("");

/** 範例資料（P-1、P-2 共用） */
export const SAMPLE = {
  tiers: [
    { name: "老了需要照顧時", width: "w-[34%]", cols: "grid-cols-1", items: [
      { no: 6, name: "長照", desc: "每月能領多少照顧費", value: "1.2 萬/月", icon: "care", s: "low" } ] },
    { name: "生大病時", width: "w-[68%]", cols: "grid-cols-2", items: [
      { no: 4, name: "重大傷病", desc: "確診重病領一筆錢", value: "30 萬", icon: "heart", s: "low" },
      { no: 5, name: "癌症一次金", desc: "確診癌症領一筆錢", s: "gap" } ] },
    { name: "看病住院時", width: "w-full", cols: "grid-cols-3", items: [
      { no: 1, name: "醫療實支", desc: "住院花費能報多少", value: "30 萬", icon: "medical", s: "ok" },
      { no: 2, name: "住院日額", desc: "住院一天能領多少", value: "2,000/日", icon: "bed", s: "low", recheck: true },
      { no: 3, name: "意外實支", desc: "受傷看病能報多少", value: "10 萬", icon: "bandage", s: "low" } ] },
  ],
  pillar: { no: 7, group: "留給家人的", name: "壽險", desc: "留給家人的保障", value: "945 萬", icon: "home", s: "ok" },
};
