import { createApp } from "vue";
import "./style.css";
import { analytics } from "./analytics";
import App from "./App.vue";
import { router } from "./router";

// 要在 use(router) 之前掛上，第一頁才會算到
analytics.init();
router.afterEach((to, _from, failure) => {
  if (!failure) analytics.trackPage(to);
});

createApp(App).use(router).mount("#app");
