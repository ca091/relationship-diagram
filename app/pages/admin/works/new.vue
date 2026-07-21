<script setup lang="ts">
import { z } from 'zod'

definePageMeta({ middleware: 'admin' })

const schema = z.object({
  title: z.string().trim().min(1, '请填写作品名称').max(300),
  slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, '标识仅使用小写字母、数字和连字符'),
  unitType: z.enum(['episode', 'chapter']),
  totalUnits: z.number().int().positive('篇幅必须大于 0').max(100_000)
})
const form = reactive({
  title: '',
  slug: '',
  unitType: 'episode' as 'episode' | 'chapter',
  totalUnits: 1
})
const pending = ref(false)
const errorMessage = ref('')

async function createWork() {
  if (pending.value) return
  const parsed = schema.safeParse(form)
  if (!parsed.success) {
    errorMessage.value = parsed.error.issues[0]?.message ?? '请检查作品信息。'
    return
  }
  pending.value = true
  errorMessage.value = ''
  try {
    const created = await $fetch<{
      workId: string
      revisionId: string
    }>('/api/admin/works', { method: 'POST', body: parsed.data })
    await navigateTo(`/admin/works/${created.workId}/revisions/${created.revisionId}`)
  } catch {
    errorMessage.value = '作品未创建。请检查标识是否已被使用。'
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <main class="new-work-page">
    <header>
      <p>新建档案 · V1</p>
      <h1>建立作品入口</h1>
      <span>这里只创建空草稿。内容将在下一步预览并导入。</span>
    </header>

    <form @submit.prevent="createWork">
      <label>
        <span>作品名称</span>
        <input v-model="form.title" name="title" autocomplete="off" required>
      </label>
      <label>
        <span>公开链接标识</span>
        <input v-model="form.slug" name="slug" placeholder="the-signal" autocomplete="off" required>
        <small>小写字母、数字和连字符，例如 the-signal</small>
      </label>
      <div class="form-row">
        <label>
          <span>内容单位</span>
          <select v-model="form.unitType" name="unitType">
            <option value="episode">剧集</option>
            <option value="chapter">章节</option>
          </select>
        </label>
        <label>
          <span>总篇幅</span>
          <input v-model.number="form.totalUnits" name="totalUnits" type="number" min="1" max="100000" required>
        </label>
      </div>
      <p v-if="errorMessage" class="form-error" role="alert">{{ errorMessage }}</p>
      <div class="form-actions">
        <NuxtLink to="/admin/works">返回作品档案</NuxtLink>
        <button type="submit" :disabled="pending">{{ pending ? '正在建立' : '建立 V1 草稿' }}</button>
      </div>
    </form>
  </main>
</template>

<style scoped>
.new-work-page { width: min(100%, 48rem); margin: 0 auto; padding: clamp(2.5rem, 8vw, 6rem) 0; color: #172033; }
.new-work-page header { padding-bottom: 2rem; border-bottom: 1px solid #172033; }
.new-work-page header p,
.new-work-page h1 { margin: 0; }
.new-work-page header p { color: #64748b; font: 600 .7rem/1.3 ui-monospace, SFMono-Regular, Menlo, monospace; text-transform: uppercase; }
.new-work-page h1 { margin: .6rem 0 .8rem; font: 600 clamp(2.5rem, 7vw, 4.8rem)/1 Songti SC, STSong, serif; }
.new-work-page header span { color: #475569; }
form { display: grid; gap: 1.3rem; padding-top: 2rem; }
label { display: grid; gap: .45rem; font-size: .85rem; font-weight: 700; }
label small { color: #64748b; font-weight: 400; }
input,
select { min-height: 46px; box-sizing: border-box; padding: .65rem .75rem; border: 1px solid #94a3b8; border-radius: 0; color: #172033; background: #fff; font: inherit; }
input:focus-visible,
select:focus-visible,
button:focus-visible,
a:focus-visible { outline: 3px solid #93c5fd; outline-offset: 2px; }
.form-row { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
.form-error { margin: 0; color: #be123c; font-size: .85rem; }
.form-actions { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding-top: 1rem; border-top: 1px solid #cbd5e1; }
.form-actions a { color: #475569; }
.form-actions button { min-height: 44px; padding: 0 1rem; border: 1px solid #2563eb; color: #fff; background: #2563eb; font-weight: 700; }
.form-actions button:disabled { opacity: .5; }
@media (max-width: 34rem) { .form-row { grid-template-columns: 1fr; } }
</style>
