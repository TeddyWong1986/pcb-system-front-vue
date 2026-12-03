<template>
  <div class="crm-tab">
    <el-alert type="info" :closable="false" show-icon>
      <span class="small">{{ t('crm.followup.note') }}</span>
    </el-alert>

    <div class="crm-tab__bar">
      <el-button size="small" disabled :title="t('crm.followup.newTaskT14')">
        <Plus :size="14" aria-hidden="true" /> {{ t('crm.followup.newTask') }}
      </el-button>
      <el-button size="small" @click="openCenter">{{ t('crm.followup.openAll') }}</el-button>
    </div>

    <LoadingState v-if="loading" :rows="6" />
    <ErrorState v-else-if="error" :error="error" @retry="retry" />
    <template v-else>
      <h4 class="sub-h">{{ t('crm.followup.openTasks') }} <span class="muted small">{{ open.length }}</span></h4>
      <div v-if="!open.length" class="small muted">{{ t('crm.followup.noneOpen') }}</div>
      <div v-else class="crm-scroll">
        <table class="crm-table">
          <thead>
            <tr>
              <th scope="col">{{ t('crm.followup.colTask') }}</th>
              <th scope="col">{{ t('crm.followup.colContact') }}</th>
              <th scope="col">{{ t('crm.followup.colDue') }}</th>
              <th scope="col">{{ t('crm.followup.colStatus') }}</th>
              <th scope="col">{{ t('crm.followup.colReason') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="task in open" :key="task.id">
              <td>{{ task.type }}</td>
              <td class="small">{{ task.contactName || '—' }}</td>
              <td class="nw">
                {{ fmtDate(task.dueAt) }}
                <div class="small muted">{{ relDay(t, task.dueAt) }}</div>
              </td>
              <td class="nw"><StatusTag :value="displayOf(task)" :options="FOLLOWUP_DISPLAY_OPTIONS" /></td>
              <td class="small muted">—</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h4 class="sub-h">{{ t('crm.followup.closedTasks') }} <span class="muted small">{{ closed.length }}</span></h4>
      <div v-if="!closed.length" class="small muted">{{ t('crm.followup.noneClosed') }}</div>
      <div v-else class="crm-scroll">
        <table class="crm-table">
          <thead>
            <tr>
              <th scope="col">{{ t('crm.followup.colTask') }}</th>
              <th scope="col">{{ t('crm.followup.colContact') }}</th>
              <th scope="col">{{ t('crm.followup.colDue') }}</th>
              <th scope="col">{{ t('crm.followup.colStatus') }}</th>
              <th scope="col">{{ t('crm.followup.colReason') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="task in closed" :key="task.id">
              <td>{{ task.type }}</td>
              <td class="small">{{ task.contactName || '—' }}</td>
              <td class="nw">{{ fmtDate(task.dueAt) }}</td>
              <td class="nw"><StatusTag :value="task.state" :options="FOLLOWUP_STATE_OPTIONS" /></td>
              <td class="small muted">{{ task.stopReason ?? '—' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
/**
 * Follow-up tab of the company detail (T10; prototype `PANE['follow-up']`).
 * Read-only: task actions belong to the Follow-up Center (T14). WON / LOST / DO_NOT_CONTACT and
 * archive already cancelled or paused tasks on the server, which is why they show up as closed.
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { Plus } from 'lucide-vue-next'
import LoadingState from '@/components/common/LoadingState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import { relDay, dayDiff } from './shared'
import { useAsync } from '@/composables/useAsync'
import { companiesApi } from '@/api/modules/companies'
import { FOLLOWUP_DISPLAY_OPTIONS, FOLLOWUP_STATE_OPTIONS } from '@/utils/constants'
import { fmtDate } from '@/utils/format'
import type { CompanyDetail, CompanyFollowupTask, FollowupDisplayState } from '@/types'

const props = defineProps<{ company: CompanyDetail }>()
const { t } = useI18n()
const router = useRouter()

const { data, error, loading, retry } = useAsync(() => companiesApi.listFollowups(props.company.id), {
  immediate: true,
  args: []
})

const open = computed(() => (data.value?.records ?? []).filter((x) => x.state === 'PENDING'))
const closed = computed(() => (data.value?.records ?? []).filter((x) => x.state !== 'PENDING'))

function displayOf(task: CompanyFollowupTask): FollowupDisplayState {
  const d = dayDiff(task.dueAt)
  if (d < 0) return 'OVERDUE'
  return d === 0 ? 'DUE' : 'UPCOMING'
}

function openCenter(): void {
  void router.push('/followup/today')
}
</script>
