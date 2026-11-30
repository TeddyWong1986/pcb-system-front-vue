<template>
  <nav class="crumbs" :aria-label="t('common.layout.breadcrumb')">
    <ol>
      <li>
        <RouterLink to="/dashboard" class="crumbs__home" :aria-label="t('common.layout.home')" :title="t('common.layout.home')">
          <LayoutDashboard :size="14" aria-hidden="true" />
        </RouterLink>
      </li>
      <li v-for="(c, i) in crumbs" :key="`${c.titleKey}-${i}`">
        <span class="crumbs__sep" aria-hidden="true">/</span>
        <RouterLink v-if="c.to" :to="c.to">{{ t(c.titleKey) }}</RouterLink>
        <span v-else :class="{ crumbs__cur: i === crumbs.length - 1 }" :aria-current="i === crumbs.length - 1 ? 'page' : undefined"
          >{{ t(c.titleKey) }}<template v-if="c.suffix">{{ ' ' }}{{ c.suffix }}</template></span
        >
      </li>
    </ol>
  </nav>
</template>

<script setup lang="ts">
/**
 * Breadcrumb from route meta (prototype app.js `updateShell`): Dashboard icon / group / page;
 * detail pages add their list page as a link and "#id". Pass `path` / `titleKey` to override the
 * current route (gallery, tests).
 */
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { LayoutDashboard } from 'lucide-vue-next'
import { resolveBreadcrumb } from '@/router/menu'

const props = defineProps<{
  path?: string
  titleKey?: string
}>()

const { t } = useI18n()
const route = useRoute()
const crumbs = computed(() => resolveBreadcrumb(props.path ?? route.path, props.titleKey ?? route.meta.titleKey))
</script>

<style scoped>
.crumbs {
  min-width: 0;
  font-size: 13px;
  color: var(--pcb-text-secondary);
}
.crumbs ol {
  display: flex;
  align-items: center;
  gap: 6px;
  list-style: none;
  margin: 0;
  padding: 0;
  white-space: nowrap;
  overflow: hidden;
}
.crumbs li {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.crumbs li:last-child {
  overflow: hidden;
}
.crumbs a {
  color: var(--pcb-text-secondary);
}
.crumbs__home {
  display: inline-flex;
}
.crumbs__sep {
  color: var(--pcb-text-muted);
}
.crumbs__cur {
  color: var(--pcb-text);
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
}

@media (max-width: 767px) {
  /* Narrow screens: only the current page stays */
  .crumbs li:not(:last-child),
  .crumbs__sep {
    display: none;
  }
}
</style>
