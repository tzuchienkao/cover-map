import { createRouter, createWebHistory } from "vue-router";
import { QueryKey, RoutePath } from "./constants/routes";
import { useCoverStore } from "./stores/cover";
import CollectionView from "./views/CollectionView.vue";

export const router = createRouter({
  // 直接開 /add 等網址時，Cloudflare Pages 會回 index.html（前提是沒有 404.html）。
  // 舊的 /#/add 連結由 index.html 的開頁程式與下面的 beforeEach 轉成 /add
  history: createWebHistory(),
  routes: [
    {
      path: RoutePath.Landing,
      name: "landing",
      component: () => import("./views/LandingView.vue"),
      beforeEnter: (to) => {
        // 已經有自己的資料就直接打開圖鑑；query 要留著，utm_* 才不會在統計前消失
        if (!useCoverStore().mineIsEmpty.value) return { name: "collection", query: to.query };
      },
    },
    // P-3 編輯（?edit=<blockId>）與 P-5 我的資料（?data=1）是圖鑑上的疊層
    { path: RoutePath.Collection, name: "collection", component: CollectionView },
    { path: RoutePath.AddPolicy, name: "add", component: () => import("./views/AddPolicyView.vue") },
    { path: "/:pathMatch(.*)*", redirect: RoutePath.Landing },
  ],
  // 換頁捲回頂端改在 App.vue 的頁面過渡裡做（舊頁淡出後才捲）
  scrollBehavior: () => false,
});

router.beforeEach((to) => {
  // 網站已經開著時貼上舊的 /#/collection 連結：不會重新載入，在這裡轉
  if (/^#\/(?!\/)/.test(to.hash)) return { ...router.resolve(to.hash.slice(1)), replace: true };
  const store = useCoverStore();
  if (to.name === "collection") {
    if (QueryKey.Demo in to.query) store.enterDemo();
    else store.leaveDemo();
  }
});
