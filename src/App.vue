<template>
  <el-config-provider :locale="elementLocale">
    <router-view />
    <ConfirmDialog />
  </el-config-provider>
</template>

<script setup lang="ts">
import { computed, watchEffect } from 'vue'
import { useAppStore } from '@/stores/app'
import enLocale from 'element-plus/es/locale/lang/en'
import zhLocale from 'element-plus/es/locale/lang/zh-cn'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'

const store = useAppStore()
const elementLocale = computed(() => (store.language === 'zh-CN' ? zhLocale : enLocale))

// <html lang> follows the UI language (screen readers, hyphenation).
watchEffect(() => {
  document.documentElement.lang = store.language
})
</script>
