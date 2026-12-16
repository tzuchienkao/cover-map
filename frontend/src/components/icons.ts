// 線條圖示（24×24，stroke），沿用設計稿 shared/cards.js
export const ICON = {
  medical: '<path d="M12 6v12M6 12h12" />',
  bed: '<path d="M3 18V8M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5" /><circle cx="7" cy="11" r="1.5" />',
  bandage: '<rect x="3" y="9" width="18" height="6" rx="3" transform="rotate(-35 12 12)" /><path d="M10.5 10.5h.01M13.5 13.5h.01" />',
  wheelchair: '<circle cx="9.5" cy="4" r="1.8" /><path d="M9.5 8v6h6l3 5.5M9.5 10.5h5M7 11.5a5 5 0 1 0 7.2 6" />',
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
  close: '<path d="M6 6l12 12M18 6L6 18" />',
  back: '<path d="M15 5l-7 7 7 7" />',
} as const satisfies Record<string, string>;

export type IconName = keyof typeof ICON;
