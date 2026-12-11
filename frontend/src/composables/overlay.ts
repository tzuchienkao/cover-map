// 疊層（P-3、P-5）用 query 控制：開啟時 push，可用瀏覽器上一頁關閉。
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

export function useOverlay(key: string) {
  const route = useRoute();
  const router = useRouter();
  const value = computed(() => {
    const v = route.query[key];
    return typeof v === "string" ? v : null;
  });

  function open(v = "1") {
    router.push({ query: { ...route.query, [key]: v } });
  }

  function close() {
    const back = window.history.state?.back as string | null | undefined;
    const { [key]: _drop, ...rest } = route.query;
    // 從同一頁開啟的就回上一頁，否則（直接開網址）改成移除 query
    if (back && back.split("?")[0] === route.path && !back.includes(`${key}=`)) router.back();
    else router.replace({ query: rest });
  }

  return { value, open, close };
}
