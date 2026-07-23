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
  label: 'font-mono text-[0.68rem]/[1.2] font-semibold tracking-[0.09em] text-[#64748b] uppercase',
  container: 'mt-0'
}

const unitName = (unitType: 'episode' | 'chapter') => unitType === 'episode' ? '集' : '章'

useSeoMeta({
  title: '人物关系档案',
  description: '按阅读进度探索电视剧和小说中的人物关系。'
})
</script>

<template>
  <main class="catalogue-page">
    <header class="catalogue-heading">
      <div>
        <p>公开作品目录 · Published works</p>
        <h1>从你读到的地方，看清人物关系</h1>
      </div>
      <UFormField
        class="catalogue-search"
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

    <section class="catalogue-index" aria-labelledby="catalogue-title">
      <div class="catalogue-index__label">
        <h2 id="catalogue-title">关系档案索引</h2>
        <span v-if="works.length">{{ filteredWorks.length }} / {{ works.length }}</span>
      </div>

      <div v-if="status === 'pending'" class="catalogue-message" aria-live="polite">
        <UIcon name="i-lucide-loader-circle" class="catalogue-message__spinner" />
        正在读取公开作品目录…
      </div>

      <div v-else-if="error || invalidPayload" class="catalogue-message" role="alert">
        <strong>作品目录暂时无法读取</strong>
        <span>{{ invalidPayload ? '服务返回的数据格式不正确。' : '请检查网络后重试。' }}</span>
        <UButton color="neutral" variant="outline" size="sm" @click="refresh()">
          重新读取
        </UButton>
      </div>

      <div v-else-if="works.length === 0" class="catalogue-message">
        <strong>还没有公开作品</strong>
        <span>作品发布后会出现在这里。</span>
      </div>

      <div v-else-if="filteredWorks.length === 0" class="catalogue-message">
        <strong>没有找到“{{ search }}”</strong>
        <span>换一个作品名试试。</span>
        <UButton color="neutral" variant="ghost" size="sm" @click="search = ''">
          清除搜索
        </UButton>
      </div>

      <ol v-else class="catalogue-list">
        <li v-for="work in filteredWorks" :key="work.id">
          <NuxtLink :to="`/works/${encodeURIComponent(work.slug)}`">
            <div class="catalogue-list__title">
              <span>{{ work.title }}</span>
              <small>{{ work.unitType === 'episode' ? '电视剧 / 剧集' : '小说 / 章节' }}</small>
            </div>
            <dl>
              <div>
                <dt>篇幅</dt>
                <dd>{{ work.totalUnits }} {{ unitName(work.unitType) }}</dd>
              </div>
              <div>
                <dt>图谱版本</dt>
                <dd>v{{ work.revision.version }}</dd>
              </div>
            </dl>
            <span class="catalogue-list__open">打开档案 →</span>
          </NuxtLink>
        </li>
      </ol>
    </section>
  </main>
</template>

<style scoped>
.catalogue-page {
  color: #172033;
}

.catalogue-heading {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(14rem, 21rem);
  gap: 2rem;
  align-items: end;
  padding: clamp(2.5rem, 8vw, 6.5rem) 0 2rem;
}

.catalogue-heading p,
.catalogue-index__label {
  color: #64748b;
  font: 600 0.68rem/1.2 ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  letter-spacing: 0.09em;
  text-transform: uppercase;
}

.catalogue-heading h1 {
  max-width: 16ch;
  margin-top: 0.7rem;
  font-family: Songti SC, STSong, Noto Serif CJK SC, Source Han Serif SC, serif;
  font-size: clamp(2rem, 5vw, 4.6rem);
  font-weight: 600;
  line-height: 1.08;
  letter-spacing: -0.04em;
}

.catalogue-search {
  display: grid;
  gap: 0.5rem;
}

.catalogue-index {
  border-top: 1px solid #172033;
}

.catalogue-index__label {
  display: flex;
  justify-content: space-between;
  padding: 0.75rem 0;
  border-bottom: 1px solid #cbd5e1;
}

.catalogue-index__label h2 {
  font: inherit;
}

.catalogue-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.catalogue-list li {
  border-bottom: 1px solid #cbd5e1;
}

.catalogue-list a {
  display: grid;
  grid-template-columns: minmax(12rem, 1.5fr) minmax(15rem, 1fr) auto;
  gap: 1.5rem;
  align-items: center;
  padding: 1.35rem 0.25rem;
  color: inherit;
  text-decoration: none;
  transition: padding 160ms ease, background-color 160ms ease;
}

.catalogue-list a:hover,
.catalogue-list a:focus-visible {
  padding-right: 0.75rem;
  padding-left: 0.75rem;
  background: #eef3fb;
  outline: 2px solid #2563eb;
  outline-offset: -2px;
}

.catalogue-list__title {
  display: grid;
  gap: 0.2rem;
}

.catalogue-list__title span {
  font-family: Songti SC, STSong, Noto Serif CJK SC, Source Han Serif SC, serif;
  font-size: clamp(1.25rem, 2.3vw, 1.8rem);
  font-weight: 600;
}

.catalogue-list__title small,
.catalogue-list dt,
.catalogue-list__open {
  color: #64748b;
  font: 500 0.68rem/1.2 ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  letter-spacing: 0.04em;
}

.catalogue-list dl {
  display: grid;
  grid-template-columns: repeat(2, minmax(5rem, 1fr));
  gap: 1rem;
}

.catalogue-list dd {
  margin: 0.2rem 0 0;
  font-size: 0.9rem;
}

.catalogue-message {
  display: flex;
  min-height: 14rem;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 0.5rem;
  border-bottom: 1px solid #cbd5e1;
  color: #334155;
}

.catalogue-message strong {
  color: #172033;
  font-family: Songti SC, STSong, Noto Serif CJK SC, Source Han Serif SC, serif;
  font-size: 1.35rem;
}

.catalogue-message__spinner {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

@media (max-width: 44rem) {
  .catalogue-heading {
    grid-template-columns: 1fr;
  }

  .catalogue-list a {
    grid-template-columns: 1fr auto;
  }

  .catalogue-list dl {
    grid-column: 1 / -1;
    grid-row: 2;
  }
}

@media (prefers-reduced-motion: reduce) {
  .catalogue-list a { transition: none; }
  .catalogue-message__spinner { animation: none; }
}
</style>
