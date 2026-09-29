<script setup lang="ts">
import { computed } from 'vue'

definePageMeta({ layout: 'graph' })
const route = useRoute()
const router = useRouter()
const slug = computed(() => typeof route.params.id === 'string' ? route.params.id : '')
const requestedChapter = computed(() => typeof route.query.chapter === 'string' ? route.query.chapter : '')
const { session, status, error, refresh } = await useReadingSession(slug, requestedChapter)
const notFound = computed(() => error.value?.statusCode === 404)
const selectChapter = (id: string) => router.push({ path: route.path, query: { chapter: id } })

useSeoMeta({ title: () => session.value ? `${session.value.directory.manifest.work.title} · 阅读` : '作品阅读' })
</script>

<template>
  <ReadingWorkspace
    v-if="session && !error"
    :directory="session.directory" :response="session.response" :selected-id="session.selectedId"
    :loading="status === 'pending'" :error-message="session.chapterError"
    @select-chapter="selectChapter" @retry="refresh()"
  />
  <main v-else class="flex h-full flex-col items-center justify-center gap-5 px-6 text-center">
    <template v-if="status === 'pending'">
      <UIcon name="i-lucide-loader-circle" class="size-6 animate-spin motion-reduce:animate-none" />
      <p role="status">正在读取作品…</p>
    </template>
    <template v-else>
      <h1 class="font-serif text-2xl" role="alert">{{ notFound ? '没有找到可阅读的作品' : '作品原文暂时无法读取' }}</h1>
      <p class="text-sm text-mist-600">{{ notFound ? '请返回书目选择其他作品。' : '请稍后重试。' }}</p>
      <UButton v-if="!notFound" label="重新读取" color="neutral" variant="outline" @click="refresh()" />
    </template>
    <UButton to="/list" icon="i-lucide-arrow-left" label="返回阅读书目" color="neutral" variant="link" />
  </main>
</template>
