<template>
  <div class="gallery">
    <PageHeader :title="t('menu.page.componentGallery')" :subtitle="t('common.gallery.intro')" />
    <GalleryBasics />
    <GalleryData />
    <GalleryOverlays />
    <GalleryCharts />
  </div>
</template>

<script setup lang="ts">
/**
 * Component gallery (dev builds only, /dev/components) — replaces the prototype's #/design-system
 * page (VUE-IMPLEMENTATION-TASKS T05). Shows every shared component in all its states with local
 * [DEMO] data, independent of the mock adapter.
 */
import { useI18n } from 'vue-i18n'
import PageHeader from '@/components/common/PageHeader.vue'
import GalleryBasics from './gallery/GalleryBasics.vue'
import GalleryCharts from './gallery/GalleryCharts.vue'
import GalleryData from './gallery/GalleryData.vue'
import GalleryOverlays from './gallery/GalleryOverlays.vue'

const { t } = useI18n()
</script>

<style scoped>
.gallery {
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
  min-width: 0;
}
</style>
