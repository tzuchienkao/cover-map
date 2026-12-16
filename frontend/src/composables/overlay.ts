// 疊層（P-3、P-5）用 query 控制：開啟時 push，可用瀏覽器上一頁關閉。
import { computed, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { OverlayValue } from "../constants/routes";

export function useOverlay(key: string) {
  const route = useRoute();
  const router = useRouter();
  const value = computed(() => {
    const v = route.query[key];
    return typeof v === "string" ? v : null;
  });

  // 關閉中（router.back() 還沒完成、或疊層正在淡出）時再按 Esc／點背景不要再退一頁
  let closing = false;
  watch(value, () => (closing = false));

  function open(v: string = OverlayValue.Open) {
    router.push({ query: { ...route.query, [key]: v } });
  }

  function close() {
    if (closing || value.value === null) return;
    closing = true;
    const back = window.history.state?.back as string | null | undefined;
    const { [key]: _drop, ...rest } = route.query;
    // 從同一頁開啟的就回上一頁，否則（直接開網址）改成移除 query
    if (back && back.split("?")[0] === route.path && !back.includes(`${key}=`)) router.back();
    else router.replace({ query: rest });
  }

  return { value, open, close };
}
