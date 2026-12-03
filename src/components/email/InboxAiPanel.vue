<template>
  <section class="ai">
    <div class="ai__head">
      <h3>{{ t('email.inbox.aiTitle') }}</h3>
      <el-button size="small" :loading="loading" @click="emit('analyze')">
        {{ analysis ? t('email.inbox.reanalyze') : t('email.inbox.analyze') }}
      </el-button>
    </div>
    <p class="ai__note">{{ t('email.inbox.aiOnly') }}</p>
    <div v-if="analysis" class="ai__body">
      <p><b>{{ t('email.inbox.summary') }}:</b> {{ analysis.summary }}</p>
      <p><b>{{ t('email.inbox.intent') }}:</b> {{ analysis.intent }}</p>
      <p><b>{{ t('email.inbox.sentiment') }}:</b> {{ analysis.sentiment }}</p>
      <p><b>{{ t('email.inbox.rfqDetected') }}:</b> {{ analysis.rfqDetected ? t('email.inbox.yes') : t('email.inbox.no') }}</p>
      <p v-if="analysis.productRequirements && Object.keys(analysis.productRequirements).length">
        <b>{{ t('email.inbox.productRequirements') }}:</b>
        {{ Object.entries(analysis.productRequirements).map(([k, v]) => `${k}: ${v}`).join(' · ') }}
      </p>
      <p><b>{{ t('email.inbox.unsubscribeIntent') }}:</b> {{ analysis.unsubscribeIntent || t('email.inbox.no') }}</p>
      <p><b>{{ t('email.inbox.recommended') }}:</b> {{ analysis.recommendedResponse }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
/** Rule-based reply analysis panel (T13); suggestions are never applied automatically. */
import { useI18n } from 'vue-i18n'
import type { InboxAnalysis } from '@/types'

defineProps<{ analysis: InboxAnalysis | null; loading: boolean }>()
const emit = defineEmits<{ analyze: [] }>()
const { t } = useI18n()
</script>

<style scoped>
.ai {
  border: 1px solid var(--pcb-border);
  border-radius: var(--radius-sm);
  padding: 12px;
}
.ai__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.ai__head h3 {
  margin: 0;
  font-size: 13px;
}
.ai__note {
  margin: 4px 0 8px;
  font-size: 11.5px;
  color: var(--text-3);
}
.ai__body p {
  margin: 3px 0;
  font-size: 12.5px;
}
</style>
