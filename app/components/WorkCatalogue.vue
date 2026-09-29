<script setup lang="ts">
import { computed, ref } from 'vue'

const props = defineProps<{
  kind: 'graph' | 'reading'
  works: readonly {
    key: string
    title: string
    subtitle: string
    to: string
    details: readonly { label: string, value: string }[]
  }[]
  pending: boolean
  errorMessage?: string
}>()
const emit = defineEmits<{ retry: [] }>()
const search = ref('')
const filteredWorks = computed(() => {
  const needle = search.value.trim().toLocaleLowerCase()
  return needle ? props.works.filter(work => work.title.toLocaleLowerCase().includes(needle)) : props.works
})
const copy = computed(() => ({
  graph: {
    idPrefix: '',
    caption: '公开作品目录 · Published works', heading: '从你读到的地方，看清人物关系',
    index: '关系档案索引', loading: '正在读取公开作品目录…', error: '作品目录暂时无法读取',
    empty: '还没有公开作品', emptyHint: '作品发布后会出现在这里。', action: '打开档案'
  },
  reading: {
    idPrefix: 'reading-',
    caption: '阅读作品目录 · Reading works', heading: '翻阅原文，随章节看清人物关系',
    index: '阅读书目索引', loading: '正在读取书目…', error: '阅读书目暂时无法读取',
    empty: '暂无可阅读作品', emptyHint: '原文准备好后，作品会出现在这里。', action: '开始阅读'
  }
})[props.kind])
const titleId = computed(() => `${copy.value.idPrefix}catalogue-title`)
const searchUi = {
  label: 'text-caption font-semibold tracking-[0.09em] text-mist-600 uppercase',
  container: 'mt-0'
}
const messageClass = 'flex min-h-56 flex-col items-start justify-center gap-2 border-b border-mist-300 text-mist-800 [&>strong]:text-xl [&>strong]:text-mist-950'
</script>

<template>
  <main class="text-mist-950">
    <header class="grid grid-cols-1 items-end gap-8 py-8 md:grid-cols-[minmax(0,1fr)_auto]">
      <div>
        <p class="text-caption font-semibold uppercase tracking-[0.09em] text-mist-600">{{ copy.caption }}</p>
        <h1 class="mt-3 max-w-[16ch] text-4xl/none font-semibold tracking-[-0.04em] sm:text-5xl lg:text-7xl/[1.08]">
          {{ copy.heading }}
        </h1>
      </div>
      <UFormField class="grid w-full gap-2 md:w-72 lg:w-84" label="按作品名查找" :ui="searchUi">
        <UInput :id="`${copy.idPrefix}work-search`" v-model="search" icon="i-lucide-search" placeholder="输入作品名称" autocomplete="off" />
      </UFormField>
    </header>

    <section class="border-t border-mist-950" :aria-labelledby="titleId">
      <div class="flex justify-between border-b border-mist-300 py-3 text-caption font-semibold uppercase tracking-[0.09em] text-mist-600">
        <h2 :id="titleId">{{ copy.index }}</h2>
        <span v-if="works.length">{{ filteredWorks.length }} / {{ works.length }}</span>
      </div>
      <div v-if="pending" :class="messageClass" aria-live="polite">
        <UIcon name="i-lucide-loader-circle" class="animate-spin motion-reduce:animate-none" />
        {{ copy.loading }}
      </div>
      <div v-else-if="errorMessage" :class="messageClass" role="alert">
        <strong>{{ copy.error }}</strong>
        <span>{{ errorMessage }}</span>
        <UButton color="neutral" variant="outline" size="sm" @click="emit('retry')">重新读取</UButton>
      </div>
      <div v-else-if="works.length === 0" :class="messageClass">
        <strong>{{ copy.empty }}</strong>
        <span>{{ copy.emptyHint }}</span>
        <UButton v-if="kind === 'reading'" to="/" color="neutral" variant="link" size="sm">浏览关系档案</UButton>
      </div>
      <div v-else-if="filteredWorks.length === 0" :class="messageClass">
        <strong>没有找到“{{ search }}”</strong>
        <span>换一个作品名试试。</span>
        <UButton color="neutral" variant="ghost" size="sm" @click="search = ''">清除搜索</UButton>
      </div>

      <ol v-else>
        <li v-for="work in filteredWorks" :key="work.key" class="border-b border-mist-300">
          <NuxtLink
            :to="work.to"
            class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-1 py-4 text-caption font-medium tracking-[0.04em] text-mist-600 transition-[padding,background-color] duration-160 ease-out hover:bg-mist-100 hover:px-3 focus-visible:bg-mist-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-celadon-600 motion-reduce:transition-none md:grid-cols-12"
          >
            <div class="grid gap-1 md:col-span-5">
              <h3 class="text-xl font-semibold tracking-normal text-mist-950 md:text-2xl">{{ work.title }}</h3>
              <small>{{ work.subtitle }}</small>
            </div>
            <dl class="col-span-full row-start-2 grid grid-cols-2 gap-4 md:col-span-5 md:row-auto">
              <div v-for="detail in work.details" :key="detail.label" class="min-w-0">
                <dt>{{ detail.label }}</dt>
                <dd class="mt-1 text-sm font-normal tracking-normal text-mist-950">{{ detail.value }}</dd>
              </div>
            </dl>
            <span class="col-start-2 row-start-1 justify-self-end md:col-span-2 md:col-start-auto md:row-auto">{{ copy.action }} →</span>
          </NuxtLink>
        </li>
      </ol>
    </section>
  </main>
</template>
