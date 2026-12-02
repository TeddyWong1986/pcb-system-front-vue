<template>
  <div class="crm-tab">
    <LoadingState v-if="loading" :rows="5" />
    <ErrorState v-else-if="error" :error="error" @retry="retry" />
    <template v-else-if="data">
      <div class="small muted">
        {{ t('crm.sources.primary', { source: data.primary.label }) }}
      </div>

      <el-alert v-if="data.seedOnly && !data.records.length" type="warning" :closable="false" show-icon>
        <span class="small">{{ t('crm.sources.seedOnly') }}</span>
      </el-alert>

      <div v-else-if="data.records.length" class="crm-scroll">
        <table class="crm-table">
          <thead>
            <tr>
              <th scope="col">{{ t('crm.sources.colSource') }}</th>
              <th scope="col">{{ t('crm.sources.colRecord') }}</th>
              <th scope="col">{{ t('crm.sources.colUrl') }}</th>
              <th scope="col">{{ t('crm.sources.colCollected') }}</th>
              <th scope="col">{{ t('crm.sources.colLicense') }}</th>
              <th scope="col">{{ t('crm.sources.colLink') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(s, i) in data.records" :key="`${s.rawId ?? s.mergedCompanyId ?? 'src'}-${i}`">
              <td class="nw">
                <StatusTag :value="s.sourceType" :label="t(`common.enums.sourceType.${s.sourceType}`)" tone="outline" />
                <div class="small muted">{{ s.provider ?? '—' }}</div>
              </td>
              <td class="nw">
                <RouterLink v-if="s.rawId" class="link mono" :to="`/data-center/raw?raw=${s.rawId}`">{{ s.rawId }}</RouterLink>
                <RouterLink v-else-if="s.mergedCompanyId" class="link" :to="`/crm/companies/${s.mergedCompanyId}`">
                  #{{ s.mergedCompanyId }}
                </RouterLink>
                <span v-else class="muted">—</span>
                <div class="small muted mono">{{ s.providerRecordId ?? '—' }}</div>
              </td>
              <td>
                <a
                  v-if="s.sourceUrl"
                  class="link mono small ellipsis"
                  :href="s.sourceUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                  :title="s.sourceUrl"
                >{{ s.sourceUrl }}</a>
                <span v-else class="muted">—</span>
              </td>
              <td class="nw small">{{ fmtDateTime(s.collectedAt) }}</td>
              <td class="small">{{ s.licenseBasis ?? '—' }}</td>
              <td class="small">{{ s.link }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
/**
 * Data Sources tab of the company detail (T10; prototype `PANE['data-sources']`).
 * Every source keeps its own URL, record ID, collection time and licence basis; a demo seed record
 * has no raw record and says so instead of inventing one.
 */
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import LoadingState from '@/components/common/LoadingState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import { useAsync } from '@/composables/useAsync'
import { companiesApi } from '@/api/modules/companies'
import { fmtDateTime } from '@/utils/format'
import type { CompanyDetail } from '@/types'

const props = defineProps<{ company: CompanyDetail }>()
const { t } = useI18n()

const { data, error, loading, retry } = useAsync(() => companiesApi.listSources(props.company.id), {
  immediate: true,
  args: []
})
</script>
