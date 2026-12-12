<script setup lang="ts">
import OfflineToast from "./components/OfflineToast.vue";

const toTop = () => window.scrollTo({ top: 0 });
</script>

<template>
  <!-- 換頁：舊頁淡出後才捲回頂端，避免舊頁在淡出時跳動；同一頁只換 query（開關疊層）不重播 -->
  <RouterView v-slot="{ Component, route }">
    <Transition name="mf-page" mode="out-in" @before-enter="toTop">
      <component :is="Component" :key="route.path" />
    </Transition>
  </RouterView>
  <OfflineToast />
</template>
