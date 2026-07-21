<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import type { ImportPreviewDTO } from '~/features/admin/content'
import ImportIssues from './ImportIssues.vue'

const props = defineProps<{
  preview: ImportPreviewDTO | null
  pending: boolean
}>()

const emit = defineEmits<{
  preview: [rawJson: string]
  commit: [payload: {
    rawJson: string
    contentVersion: number
    previewHash: string
  }]
}>()

const rawJson = ref('')
const localError = ref('')
const removalsConfirmed = ref(false)
const acknowledgedWarningIds = ref<string[]>([])

const collections = computed(() => props.preview
  ? [
      ['阵营', props.preview.diff.factions],
      ['人物', props.preview.diff.characters],
      ['关系', props.preview.diff.relationships],
      ['来源', props.preview.diff.sources],
      ['证据', props.preview.diff.evidence]
    ] as const
  : [])
const removalCount = computed(() => collections.value.reduce(
  (total, [, diff]) => total + diff.removed.length,
  0
))
const warnings = computed(() => props.preview?.issues.filter(issue => issue.severity === 'warning') ?? [])
const hasBlockingIssues = computed(() => props.preview?.issues.some(issue => issue.severity === 'blocking') ?? false)
const allWarningsAcknowledged = computed(() => warnings.value.every(
  issue => acknowledgedWarningIds.value.includes(issue.id)
))
const canCommit = computed(() => Boolean(
  props.preview
  && rawJson.value
  && !props.pending
  && !hasBlockingIssues.value
  && (removalCount.value === 0 || removalsConfirmed.value)
  && allWarningsAcknowledged.value
))

watch(() => props.preview?.previewHash, () => {
  removalsConfirmed.value = false
  acknowledgedWarningIds.value = []
})

function requestPreview() {
  localError.value = ''
  if (new TextEncoder().encode(rawJson.value).byteLength > 1024 * 1024) {
    localError.value = 'JSON 文件不得超过 1 MiB。'
    return
  }
  if (!rawJson.value.trim()) {
    localError.value = '请粘贴 JSON 内容。'
    return
  }
  emit('preview', rawJson.value)
}

function commitPreview() {
  if (!canCommit.value || !props.preview) return
  emit('commit', {
    rawJson: rawJson.value,
    contentVersion: props.preview.contentVersion,
    previewHash: props.preview.previewHash
  })
}

async function readFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  if (file.size > 1024 * 1024) {
    localError.value = 'JSON 文件不得超过 1 MiB。'
    input.value = ''
    return
  }
  rawJson.value = await file.text()
  localError.value = ''
}
</script>

<template>
  <section class="import-panel" aria-labelledby="import-title">
    <header>
      <div>
        <p>目标快照 · JSON</p>
        <h2 id="import-title">导入版本内容</h2>
      </div>
      <label class="file-button">
        <UIcon name="i-lucide-file-json" aria-hidden="true" />
        选择 JSON
        <input type="file" accept="application/json,.json" @change="readFile">
      </label>
    </header>

    <label for="import-json">粘贴完整目标快照</label>
    <textarea
      id="import-json"
      v-model="rawJson"
      rows="12"
      spellcheck="false"
      placeholder="{ &quot;schemaVersion&quot;: 1, … }"
    />
    <p v-if="localError" class="inline-error" role="alert">{{ localError }}</p>

    <div class="import-actions">
      <button data-import-preview type="button" :disabled="pending" @click="requestPreview">
        {{ pending ? '正在检查' : '预览变更' }}
      </button>
      <small>预览不会写入数据库</small>
    </div>

    <div v-if="preview" class="preview-sheet">
      <h3>替换清单</h3>
      <dl class="diff-grid">
        <div v-for="[label, diff] in collections" :key="label">
          <dt>{{ label }}</dt>
          <dd>
            <span>新增 {{ diff.added.length }}</span>
            <span>修改 {{ diff.updated.length }}</span>
            <span :class="{ danger: diff.removed.length }">删除 {{ diff.removed.length }}</span>
          </dd>
        </div>
      </dl>

      <ImportIssues :issues="preview.issues" />

      <label v-if="removalCount" class="confirmation">
        <input v-model="removalsConfirmed" type="checkbox">
        我已确认将删除 {{ removalCount }} 条现有记录
      </label>
      <label v-for="warning in warnings" :key="warning.id" class="confirmation">
        <input v-model="acknowledgedWarningIds" type="checkbox" :value="warning.id">
        我已阅读：{{ warning.message }}
      </label>

      <button
        data-import-commit
        class="commit-button"
        type="button"
        :disabled="!canCommit"
        @click="commitPreview"
      >
        确认写入草稿
      </button>
    </div>
  </section>
</template>

<style scoped>
.import-panel {
  display: grid;
  gap: 1rem;
}

.import-panel > header {
  display: flex;
  align-items: end;
  justify-content: space-between;
  gap: 1rem;
}

.import-panel p,
.import-panel h2,
.import-panel h3 { margin: 0; }

.import-panel header p,
.import-panel > label,
.import-actions small {
  color: #64748b;
  font: 600 .68rem/1.3 ui-monospace, SFMono-Regular, Menlo, monospace;
  letter-spacing: .06em;
  text-transform: uppercase;
}

.import-panel h2 {
  margin-top: .35rem;
  font: 600 1.65rem/1.2 Songti SC, STSong, serif;
}

.file-button,
.import-actions button,
.commit-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: .4rem;
  min-height: 40px;
  padding: .55rem .85rem;
  border: 1px solid #172033;
  color: #172033;
  background: #fff;
  cursor: pointer;
  font: 700 .8rem/1.2 inherit;
}

.file-button input { display: none; }

textarea {
  width: 100%;
  box-sizing: border-box;
  resize: vertical;
  padding: 1rem;
  border: 1px solid #94a3b8;
  border-radius: 0;
  color: #172033;
  background: #f8fafc;
  font: .78rem/1.65 ui-monospace, SFMono-Regular, Menlo, monospace;
}

textarea:focus-visible,
button:focus-visible,
.file-button:focus-within {
  outline: 3px solid #93c5fd;
  outline-offset: 2px;
}

.import-actions {
  display: flex;
  align-items: center;
  gap: .8rem;
}

.import-actions button,
.commit-button {
  border-color: #2563eb;
  color: #fff;
  background: #2563eb;
}

button:disabled { cursor: not-allowed; opacity: .45; }
.inline-error { color: #be123c; font-size: .85rem; }

.preview-sheet {
  display: grid;
  gap: 1rem;
  padding: 1rem;
  border: 1px solid #cbd5e1;
  background: #fff;
}

.preview-sheet h3 { font: 600 1.1rem/1.2 Songti SC, STSong, serif; }

.diff-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(8.5rem, 1fr));
  gap: 1px;
  margin: 0;
  background: #cbd5e1;
}

.diff-grid div { padding: .7rem; background: #f8fafc; }
.diff-grid dt { color: #475569; font-size: .72rem; }
.diff-grid dd { display: grid; gap: .2rem; margin: .35rem 0 0; font-size: .78rem; }
.danger { color: #be123c; font-weight: 700; }

.confirmation { display: flex; gap: .55rem; color: #334155; font-size: .85rem; }
.commit-button { width: 100%; }
</style>
