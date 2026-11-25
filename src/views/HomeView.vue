<template>
  <main class="home">
    <h1 class="home__app">{{ t('common.appName') }}</h1>
    <section class="home__card">
      <h2>{{ t('common.placeholder.title') }}</h2>
      <p>{{ t('common.placeholder.description') }}</p>
    </section>
  </main>
</template>

<script setup lang="ts">
// T00: temporary placeholder page. T04 replaces it with the full layout + routes.
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
</script>

<style scoped>
.home {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-4, 16px);
  padding: 24px;
  background: var(--bg-page, #f5f7fa);
}

.home__app {
  margin: 0;
  font-size: 24px;
  font-weight: 600;
  color: var(--text-primary, #1f2937);
}

.home__card {
  max-width: 560px;
  padding: 24px;
  border: 1px solid var(--border-color, #e5e7eb);
  border-radius: 8px;
  background: #fff;
}

.home__card h2 {
  margin: 0 0 8px;
  font-size: 16px;
  color: var(--text-secondary, #4b5563);
}

.home__card p {
  margin: 0;
  color: var(--text-muted, #6b7280);
  line-height: 1.6;
}
</style>
