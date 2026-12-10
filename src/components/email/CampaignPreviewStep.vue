<template>
  <div class="step">
    <div class="step__row">
      <span>{{ t('email.wizard.template') }}</span>
      <el-select :model-value="templateId ?? undefined" class="step__select" filterable @update:model-value="(v: number) => emit('update:templateId', v)">
        <el-option v-for="tpl in templates" :key="tpl.id" :label="`${tpl.templateName} v${tpl.version}`" :value="tpl.id" />
      </el-select>
    </div>
    <div class="step__nav">
      <el-button size="small" @click="emit('prev')">{{ t('email.wizard.prev') }}</el-button>
      <span>{{ t('email.wizard.recipientPosition', { n: index + 1, total: total || 1 }) }}</span>
      <el-button size="small" @click="emit('next')">{{ t('email.wizard.nextRecipient') }}</el-button>
    </div>
    <p v-if="!templateId" class="step__hint">{{ t('email.wizard.selectTemplate') }}</p>
    <LoadingState v-else-if="loading" :rows="3" />
    <div v-else-if="preview" class="step__preview">
      <p class="step__subject">{{ preview.subject }}</p>
      <p class="step__muted">{{ t('email.wizard.preview') }} → {{ preview.to ?? t('email.wizard.unverified') }}</p>
      <pre class="step__body">{{ preview.body }}</pre>
      <el-alert
        v-if="preview.missing.length"
        type="warning"
        :closable="false"
        show-icon
        :title="t('email.wizard.missing', { list: preview.missing.join(', ') })"
      />
      <p v-else class="step__ok">{{ t('email.wizard.allResolved') }}</p>
    </div>
    <p class="step__hint">{{ t('email.wizard.frozenNote') }}</p>
  </div>
</template>

<script setup lang="ts">
/** Campaign wizard step 3: per-recipient rendered preview (variables frozen at approval). */
import { useI18n } from 'vue-i18n'
import LoadingState from '@/components/common/LoadingState.vue'
import type { EmailPreviewResult, EmailTemplateView } from '@/types'

defineProps<{
  templateId: number | string | null
  templates: EmailTemplateView[]
  preview: EmailPreviewResult | null
  index: number
  total: number
  loading: boolean
}>()
const emit = defineEmits<{
  'update:templateId': [value: number | string]
  prev: []
  next: []
}>()
const { t } = useI18n()
</script>

<style scoped>
.step {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.step__row {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
}
.step__select {
  width: 320px;
}
.step__nav {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  font-size: 13px;
}
.step__hint {
  font-size: 12.5px;
  color: var(--text-3);
  margin: 0;
}
.step__preview {
  border: 1px solid var(--pcb-border);
  border-radius: var(--radius);
  padding: 14px;
  background: #fff;
}
.step__subject {
  font-weight: 600;
  margin: 0 0 4px;
}
.step__muted {
  font-size: 12px;
  color: var(--text-3);
  margin: 0 0 10px;
}
.step__body {
  white-space: pre-wrap;
  font-family: inherit;
  margin: 0 0 12px;
  font-size: 13px;
  line-height: 1.6;
}
.step__ok {
  margin: 0;
  color: #047857;
  font-size: 12.5px;
}
</style>
