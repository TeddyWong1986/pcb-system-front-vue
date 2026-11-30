<template>
  <el-popover
    v-model:visible="visible"
    trigger="click"
    placement="bottom-end"
    :width="340"
    popper-class="header-pop"
    @show="onShow"
  >
    <template #reference>
      <button
        type="button"
        class="icon-btn"
        :aria-label="store.count ? t('common.layout.notificationsWithCount', { count: store.count }) : t('common.layout.notifications')"
        :title="t('common.layout.notifications')"
        aria-haspopup="dialog"
        :aria-expanded="visible"
      >
        <Bell :size="18" aria-hidden="true" />
        <span v-if="store.count" class="badge-dot" aria-hidden="true">{{ store.count }}</span>
      </button>
    </template>

    <div class="notif" role="dialog" :aria-label="t('common.layout.notifications')">
      <div class="notif__title">{{ t('common.layout.notifications') }}<template v-if="mockMode"> · {{ t('common.layout.searchDemo') }}</template></div>
      <div v-if="store.loading && !store.loaded" class="notif__state" role="status">
        <el-skeleton :rows="2" animated />
      </div>
      <div v-else-if="store.error" class="notif__state notif__state--error" role="alert">
        <span>{{ t('common.layout.notificationsError') }}: {{ store.error.message }}</span>
        <el-button size="small" @click="store.load()">{{ t('common.layout.retry') }}</el-button>
      </div>
      <div v-else-if="store.items.length === 0" class="notif__state">{{ t('common.layout.notificationsEmpty') }}</div>
      <ul v-else class="notif__list">
        <li v-for="n in store.items" :key="n.id">
          <button type="button" class="notif__item" @click="go(n.route)">
            <span class="notif__dot" :class="`notif__dot--${n.tone}`" aria-hidden="true" />
            <span class="notif__text">
              {{ t(`common.layout.notification.${n.kind}`, { count: n.count }) }}
              <small>{{ t(`common.layout.notificationSub.${n.kind}`) }}</small>
            </span>
          </button>
        </li>
      </ul>
    </div>
  </el-popover>
</template>

<script setup lang="ts">
/** Header notifications (prototype app.js `[data-notif]` + `refreshBadge`). */
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { Bell } from 'lucide-vue-next'
import { useNotificationsStore } from '@/stores/notifications'

const { t } = useI18n()
const router = useRouter()
const store = useNotificationsStore()
const visible = ref(false)
const mockMode = import.meta.env.VITE_USE_MOCK === 'true'

function onShow(): void {
  void store.load()
}

function go(route: string): void {
  visible.value = false
  void router.push(route)
}

onMounted(() => {
  void store.load()
})
</script>

<style scoped>
.badge-dot {
  position: absolute;
  top: 3px;
  right: 3px;
  min-width: 16px;
  height: 16px;
  border-radius: 8px;
  background: var(--pcb-danger);
  color: #fff;
  font-size: 10px;
  line-height: 16px;
  text-align: center;
  padding: 0 4px;
}
.notif__title {
  font-size: 11px;
  color: var(--pcb-text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.05em;
  padding: 2px 4px 8px;
}
.notif__state {
  padding: 4px;
  font-size: 13px;
  color: var(--pcb-text-secondary);
}
.notif__state--error {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  color: var(--pcb-danger);
}
.notif__list {
  list-style: none;
  margin: 0;
  padding: 0;
}
.notif__item {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  width: 100%;
  padding: 8px 6px;
  border: 0;
  background: none;
  border-radius: var(--radius-sm);
  cursor: pointer;
  text-align: left;
  font-size: 13.5px;
}
.notif__item:hover {
  background: var(--pcb-bg);
}
.notif__text small {
  display: block;
  font-size: 12.5px;
  color: var(--pcb-text-secondary);
}
.notif__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  margin-top: 6px;
  flex: none;
}
.notif__dot--warning {
  background: var(--pcb-warning);
}
.notif__dot--danger {
  background: var(--pcb-danger);
}
.notif__dot--info {
  background: var(--pcb-info);
}
</style>
