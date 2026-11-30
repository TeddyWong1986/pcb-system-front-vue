<template>
  <section class="not-found" aria-labelledby="not-found-title">
    <header class="page-header">
      <h1 id="not-found-title" class="page-title">{{ t('menu.page.notFound') }}</h1>
      <p class="page-sub">
        {{ t('common.notFound.routePrefix') }} <span class="mono">{{ route.path }}</span> {{ t('common.notFound.routeSuffix') }}
      </p>
    </header>
    <div class="pcb-card not-found__card">
      <div class="not-found__code" aria-hidden="true">404</div>
      <p>{{ t('common.notFound.hint') }}</p>
      <el-button type="primary" @click="router.push('/dashboard')">{{ t('common.notFound.goHome') }}</el-button>
    </div>
  </section>
</template>

<script setup lang="ts">
/** 404 inside the shell (prototype app.js `NotFound`). */
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
</script>

<style scoped>
.page-header {
  margin-bottom: var(--sp-4);
}
.page-title {
  font-size: 18px;
  font-weight: 600;
  margin: 0;
}
.page-sub {
  color: var(--pcb-text-secondary);
  font-size: 13px;
  margin: 4px 0 0;
  overflow-wrap: anywhere;
}
.not-found__card {
  padding: 40px var(--sp-5);
  text-align: center;
  color: var(--pcb-text-secondary);
}
.not-found__code {
  font-size: 40px;
  font-weight: 600;
  color: var(--pcb-text);
}
</style>
