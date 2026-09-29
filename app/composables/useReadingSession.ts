import { computed, type Ref } from 'vue'
import { readingChapterResponseSchema, readingDirectorySchema, type ReadingDirectory } from '../features/reading/reading.schema'

/** URL selection only. Reuse SSR data for hydration, never for revisiting a chapter. */
export async function useReadingSession(slug: Ref<string>, requestedChapter: Ref<string>) {
  const key = computed(() => `reading:${slug.value}:${requestedChapter.value || 'first'}`)
  const result = await useAsyncData(key, async (_app, { signal }) => {
    const requestKey = key.value
    const workSlug = slug.value
    const readDirectory = async () => {
      const directory = readingDirectorySchema.parse(await $fetch<unknown>(`/api/reading/${encodeURIComponent(workSlug)}`, { signal, cache: 'no-store' }))
      if (directory.manifest.work.slug !== workSlug) throw new Error('Reading directory belongs to another work')
      return directory
    }
    let directory: ReadingDirectory | undefined
    let id = requestedChapter.value
    if (!id) {
      directory = await readDirectory()
      id = directory.manifest.chapters[0]!.id
    }
    try {
      const response = readingChapterResponseSchema.parse(await $fetch<unknown>(`/api/reading/${encodeURIComponent(workSlug)}/chapters/${encodeURIComponent(id)}`, { signal, cache: 'no-store' }))
      if (response.manifest.work.slug !== workSlug || response.chapter.id !== id) throw new Error('Chapter response does not match request')
      return { requestKey, directory: { schemaVersion: response.schemaVersion, manifest: response.manifest, link: response.link }, response, selectedId: id, chapterError: null }
    } catch (error) {
      if (signal.aborted) throw error
      const statusCode = typeof error === 'object' && error !== null && 'statusCode' in error ? error.statusCode : undefined
      return { requestKey, directory: directory ?? await readDirectory(), response: null, selectedId: id, chapterError: statusCode === 404 ? '没有找到指定章节，请从目录选择。' : '本章原文暂时无法读取，请重试。' }
    }
  }, {
    getCachedData: (requestKey, app) => app.isHydrating ? app.payload.data[requestKey] : undefined,
    deep: false
  })

  const session = computed(() => result.data.value?.requestKey === key.value ? result.data.value : undefined)
  return { ...result, session }
}
