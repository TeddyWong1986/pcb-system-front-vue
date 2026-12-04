<template>
  <el-config-provider :locale="elementLocale">
    <router-view />
    <ConfirmDialog />
  </el-config-provider>
</template>

<script setup lang="ts">
import { computed, onMounted, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAppStore } from '@/stores/app'
import enLocale from 'element-plus/es/locale/lang/en'
import zhLocale from 'element-plus/es/locale/lang/zh-cn'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'

const store = useAppStore()
const elementLocale = computed(() => (store.language === 'zh-CN' ? zhLocale : enLocale))
const { t } = useI18n()

// <html lang> follows the UI language (screen readers, hyphenation).
watchEffect(() => {
  document.documentElement.lang = store.language
})

// Element Plus renders the page-size selector of el-pagination without an accessible name.
// Label it from the shared UI copy so every paginated table stays axe-clean.
function labelPaginationSelects(): void {
  const label = t('common.ui.pageSize')
  document.querySelectorAll('.el-pagination .el-select__input').forEach((input) => {
    if (!(input instanceof HTMLInputElement)) return
    if (input.getAttribute('aria-label') || input.getAttribute('aria-labelledby')) return
    input.setAttribute('aria-label', label)
  })
}

onMounted(() => {
  labelPaginationSelects()
  const observer = new MutationObserver(labelPaginationSelects)
  observer.observe(document.body, { childList: true, subtree: true })
})
</script>
