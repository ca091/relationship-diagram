<script setup lang="ts">
import { computed } from 'vue'
import WorkCatalogue from '../components/WorkCatalogue.vue'
import { z } from 'zod'

const catalogueSchema = z.object({
  schemaVersion: z.literal(1),
  works: z.array(z.object({
    id: z.string().min(1),
    slug: z.string().min(1),
    title: z.string().min(1),
    unitType: z.enum(['episode', 'chapter']),
    totalUnits: z.number().int().positive(),
    revision: z.object({
      id: z.string().min(1),
      version: z.number().int().positive()
    })
  }))
})

const { data, error, status, refresh } = await useFetch<unknown>('/api/works', {
  key: 'public-work-catalogue'
})
const catalogue = computed(() => catalogueSchema.safeParse(data.value))
const works = computed(() => catalogue.value.success ? catalogue.value.data.works.map(work => ({
  key: work.id,
  title: work.title,
  subtitle: work.unitType === 'episode' ? '电视剧 / 剧集' : '小说 / 章节',
  to: `/works/${encodeURIComponent(work.slug)}`,
  details: [
    { label: '篇幅', value: `${work.totalUnits} ${work.unitType === 'episode' ? '集' : '章'}` },
    { label: '图谱版本', value: `v${work.revision.version}` }
  ]
})) : [])
const errorMessage = computed(() => {
  if (status.value === 'success' && !catalogue.value.success) return '服务返回的数据格式不正确。'
  return error.value ? '请检查网络后重试。' : undefined
})

useSeoMeta({
  title: '人物关系档案',
  description: '按阅读进度探索电视剧和小说中的人物关系。'
})
</script>

<template>
  <WorkCatalogue
    kind="graph" :works="works" :pending="status === 'pending'" :error-message="errorMessage"
    @retry="refresh()"
  />
</template>
