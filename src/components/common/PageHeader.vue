<template>
  <header class="page-header">
    <div class="page-header__text">
      <h1 class="page-header__title">{{ title }}</h1>
      <p v-if="subtitle || $slots.subtitle" class="page-header__sub">
        <slot name="subtitle">{{ subtitle }}</slot>
      </p>
    </div>
    <div v-if="$slots.actions" class="page-header__actions">
      <slot name="actions" />
    </div>
  </header>
</template>

<script setup lang="ts">
/** Page title + subtitle + actions (prototype app.js `pageHeader`). */
defineProps<{
  title: string
  subtitle?: string
}>()
</script>

<style scoped>
.page-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: var(--sp-4);
  flex-wrap: wrap;
}
.page-header__text {
  min-width: 0;
}
.page-header__title {
  font-size: 18px;
  font-weight: 600;
  margin: 0;
}
.page-header__sub {
  color: var(--pcb-text-secondary);
  font-size: 13px;
  margin: 4px 0 0;
  overflow-wrap: anywhere;
}
.page-header__actions {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
}
</style>
