<script setup lang="ts">
import { computed, ref } from 'vue'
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

const search = ref('')
const { data, error, status, refresh } = await useFetch<unknown>('/api/works', {
  key: 'public-work-catalogue'
})

const catalogue = computed(() => catalogueSchema.safeParse(data.value))
const works = computed(() => catalogue.value.success ? catalogue.value.data.works : [])
const filteredWorks = computed(() => {
  const needle = search.value.trim().toLocaleLowerCase()
  if (!needle) return works.value
  return works.value.filter(work => work.title.toLocaleLowerCase().includes(needle))
})
const invalidPayload = computed(() => status.value === 'success' && !catalogue.value.success)
const catalogueSearchUi = {
  label: 'text-caption font-semibold tracking-[0.09em] text-mist-600 uppercase',
  container: 'mt-0'
}
const catalogueMessageClass = 'flex min-h-56 flex-col items-start justify-center gap-2 border-b border-mist-300 text-mist-800 [&>strong]:text-[1.35rem] [&>strong]:text-mist-950'
const catalogueValueClass = 'mt-[0.2rem] text-sm font-normal tracking-normal text-mist-950'

const unitName = (unitType: 'episode' | 'chapter') => unitType === 'episode' ? '集' : '章'

useSeoMeta({
  title: '人物关系档案',
  description: '按阅读进度探索电视剧和小说中的人物关系。'
})
</script>

<template>
  <main class="text-mist-950">
    <header
      class="grid grid-cols-[minmax(0,1fr)_minmax(14rem,21rem)] items-end gap-8 pb-8 pt-[clamp(2.5rem,8vw,6.5rem)] max-[44rem]:grid-cols-1"
    >
      <div>
        <p class="text-caption font-semibold uppercase tracking-[0.09em] text-mist-600">
          公开作品目录 · Published works
        </p>
        <h1
          class="mt-[0.7rem] max-w-[16ch] text-[clamp(2rem,5vw,4.6rem)]/[1.08] font-semibold tracking-[-0.04em]"
        >
          从你读到的地方，看清人物关系
        </h1>
      </div>
      <UFormField
        class="grid gap-2"
        label="按作品名查找"
        :ui="catalogueSearchUi"
      >
        <UInput
          id="work-search"
          v-model="search"
          icon="i-lucide-search"
          placeholder="输入作品名称"
          autocomplete="off"
        />
      </UFormField>
    </header>

    <section class="border-t border-mist-950" aria-labelledby="catalogue-title">
      <div
        class="flex justify-between border-b border-mist-300 py-3 text-caption font-semibold uppercase tracking-[0.09em] text-mist-600"
      >
        <h2 id="catalogue-title">关系档案索引</h2>
        <span v-if="works.length">{{ filteredWorks.length }} / {{ works.length }}</span>
      </div>

      <div
        v-if="status === 'pending'"
        :class="catalogueMessageClass"
        aria-live="polite"
      >
        <UIcon name="i-lucide-loader-circle" class="animate-spin motion-reduce:animate-none" />
        正在读取公开作品目录…
      </div>

      <div
        v-else-if="error || invalidPayload"
        :class="catalogueMessageClass"
        role="alert"
      >
        <strong>作品目录暂时无法读取</strong>
        <span>{{ invalidPayload ? '服务返回的数据格式不正确。' : '请检查网络后重试。' }}</span>
        <UButton color="neutral" variant="outline" size="sm" @click="refresh()">
          重新读取
        </UButton>
      </div>

      <div
        v-else-if="works.length === 0"
        :class="catalogueMessageClass"
      >
        <strong>还没有公开作品</strong>
        <span>作品发布后会出现在这里。</span>
      </div>

      <div
        v-else-if="filteredWorks.length === 0"
        :class="catalogueMessageClass"
      >
        <strong>没有找到“{{ search }}”</strong>
        <span>换一个作品名试试。</span>
        <UButton color="neutral" variant="ghost" size="sm" @click="search = ''">
          清除搜索
        </UButton>
      </div>

      <ol v-else>
        <li v-for="work in filteredWorks" :key="work.id" class="border-b border-mist-300">
          <NuxtLink
            :to="`/works/${encodeURIComponent(work.slug)}`"
            class="grid grid-cols-[minmax(12rem,1.5fr)_minmax(15rem,1fr)_auto] items-center gap-6 px-1 py-[1.35rem] text-caption font-medium tracking-[0.04em] text-mist-600 transition-[padding,background-color] duration-160 ease-out hover:bg-mist-100 hover:px-3 focus-visible:bg-mist-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-celadon-600 motion-reduce:transition-none max-[44rem]:grid-cols-[1fr_auto]"
          >
            <div class="grid gap-[0.2rem]">
              <h3 class="text-[clamp(1.25rem,2.3vw,1.8rem)] font-semibold tracking-normal text-mist-950">
                {{ work.title }}
              </h3>
              <small>
                {{ work.unitType === 'episode' ? '电视剧 / 剧集' : '小说 / 章节' }}
              </small>
            </div>
            <dl
              class="grid grid-cols-[repeat(2,minmax(5rem,1fr))] gap-4 max-[44rem]:col-span-full max-[44rem]:row-start-2"
            >
              <div>
                <dt>篇幅</dt>
                <dd :class="catalogueValueClass">{{ work.totalUnits }} {{ unitName(work.unitType) }}</dd>
              </div>
              <div>
                <dt>图谱版本</dt>
                <dd :class="catalogueValueClass">v{{ work.revision.version }}</dd>
              </div>
            </dl>
            <span>打开档案 →</span>
          </NuxtLink>
        </li>
      </ol>
    </section>
  </main>
</template>
