<template>
  <el-drawer
    :model-value="modelValue"
    :title="title"
    :size="drawerSize"
    direction="rtl"
    append-to-body
    :close-on-press-escape="true"
    class="detail-drawer"
    @update:model-value="(v: boolean) => emit('update:modelValue', v)"
    @closed="emit('closed')"
  >
    <slot />
    <template v-if="$slots.footer" #footer>
      <slot name="footer" />
    </template>
  </el-drawer>
</template>

<script setup lang="ts">
/**
 * Right-side detail drawer (prototype `UI.drawer`): title, body, optional footer; Esc / × / mask
 * close. Full width below 560px so it never overflows narrow screens.
 */
import { computed } from 'vue'
import { useAppStore } from '@/stores/app'

const props = withDefaults(
  defineProps<{
    modelValue: boolean
    title: string
    /** Width on wide screens (default 520px). */
    size?: string
  }>(),
  { size: '520px' }
)
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; closed: [] }>()
const app = useAppStore()

const drawerSize = computed(() => (app.viewportWidth < 560 ? '100%' : props.size))
</script>
