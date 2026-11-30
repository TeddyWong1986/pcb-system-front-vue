<template>
  <div class="blank-layout">
    <DevBanner />
    <main id="main-content" class="blank-layout__main">
      <router-view />
    </main>
  </div>
</template>

<script setup lang="ts">
/** Layout without sidebar / header (sign-in page). The dev banner stays visible in mock mode. */
import DevBanner from './components/DevBanner.vue'
</script>

<style scoped>
.blank-layout {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--pcb-bg);
}
.blank-layout__main {
  flex: 1;
  display: flex;
  min-width: 0;
}
</style>
