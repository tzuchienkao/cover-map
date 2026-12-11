import { createRouter, createWebHashHistory } from "vue-router";
import { useCoverStore } from "./stores/cover";
import CollectionView from "./views/CollectionView.vue";

export const router = createRouter({
  // hash 模式：靜態部署不需設定伺服器
  history: createWebHashHistory(),
  routes: [
    {
      path: "/",
      name: "landing",
      component: () => import("./views/LandingView.vue"),
      beforeEnter: () => {
        // 已經有自己的資料就直接打開圖鑑
        if (!useCoverStore().mineIsEmpty.value) return { name: "collection" };
      },
    },
    // P-3 編輯（?edit=<blockId>）與 P-5 我的資料（?data=1）是圖鑑上的疊層
    { path: "/collection", name: "collection", component: CollectionView },
    { path: "/add", name: "add", component: () => import("./views/AddPolicyView.vue") },
    { path: "/:pathMatch(.*)*", redirect: "/" },
  ],
  scrollBehavior: (to, from) => (to.path === from.path ? false : { top: 0 }),
});

router.beforeEach((to) => {
  const store = useCoverStore();
  if (to.name === "collection") {
    if ("demo" in to.query) store.enterDemo();
    else store.leaveDemo();
  }
});
