<template>
  <!-- 卡片右上角的「再確認」；手機只顯示 ?，重點由卡片按鈕的 aria-label 唸出來 -->
  <span class="absolute right-2 top-2 rounded-full border border-dashed border-src-uncertain bg-surface px-1.5 text-caption text-ink-muted" aria-hidden="true">
    <span class="sm:hidden">?</span><span class="hidden sm:inline">再確認</span>
  </span>
</template>
