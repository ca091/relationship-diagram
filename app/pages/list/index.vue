<script setup lang="ts">
import { computed } from 'vue'
import WorkCatalogue from '../../components/WorkCatalogue.vue'
import { readingCatalogueSchema } from '../../features/reading/reading.schema'

const { data, error, status, refresh } = await useFetch<unknown>('/api/reading', {
  key: 'reading-catalogue', cache: 'no-store',
  getCachedData: (key, app) => app.isHydrating ? app.payload.data[key] : undefined
})
const catalogue = computed(() => readingCatalogueSchema.safeParse(data.value))
const works = computed(() => catalogue.value.success ? catalogue.value.data.works.map(work => ({
  key: work.slug,
  title: work.title,
  subtitle: '章节阅读',
  to: `/list/${encodeURIComponent(work.slug)}`,
  details: [
    { label: '篇幅', value: `${work.chapterCount} 章` },
    { label: '正文版本', value: work.editionTitle }
  ]
})) : [])
const errorMessage = computed(() => {
  if (status.value === 'success' && !catalogue.value.success) return '服务返回的数据格式不正确。'
  return error.value ? '请检查网络后重试。' : undefined
})
useSeoMeta({ title: '阅读书目 · 人物关系档案', description: '阅读章节原文，查看本章开始前的人物关系。' })
</script>

<template>
  <WorkCatalogue
    kind="reading" :works="works" :pending="status === 'pending'" :error-message="errorMessage"
    @retry="refresh()"
  />
</template>
