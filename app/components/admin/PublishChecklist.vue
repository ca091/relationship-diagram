<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import type { RevisionStatus, RevisionValidationDTO } from '~/features/admin/content'
import ImportIssues from './import/ImportIssues.vue'

const props = defineProps<{
  revisionStatus: RevisionStatus
  revisionVersion: number
  contentVersion: number
  validation: RevisionValidationDTO | null
  pending: boolean
}>()

const emit = defineEmits<{
  validate: []
  'submit-review': []
  publish: [payload: { acknowledgedWarningIds: string[] }]
}>()

const acknowledgedWarningIds = ref<string[]>([])
const fresh = computed(() => props.validation?.contentVersion === props.contentVersion)
const blockingIssues = computed(() => props.validation?.issues.filter(issue => issue.severity === 'blocking') ?? [])
const warnings = computed(() => props.validation?.issues.filter(issue => issue.severity === 'warning') ?? [])
const canReview = computed(() => (
  props.revisionStatus === 'draft'
  && fresh.value
  && blockingIssues.value.length === 0
  && !props.pending
))
const warningsAcknowledged = computed(() => warnings.value.every(
  issue => acknowledgedWarningIds.value.includes(issue.id)
))
const canPublish = computed(() => (
  props.revisionStatus === 'review'
  && fresh.value
  && blockingIssues.value.length === 0
  && warningsAcknowledged.value
  && !props.pending
))

watch(() => props.validation?.contentVersion, () => {
  acknowledgedWarningIds.value = []
})
</script>

<template>
  <section class="publish-checklist" aria-labelledby="publish-title">
    <header>
      <p>发布检查 · Release gate</p>
      <h2 id="publish-title">发布 v{{ revisionVersion }}</h2>
    </header>

    <div v-if="!validation || !fresh" class="check-state">
      <UIcon name="i-lucide-scan-search" aria-hidden="true" />
      <span>运行校验，确认当前草稿可以进入审核。</span>
    </div>
    <div v-else class="check-state" :data-ready="blockingIssues.length === 0">
      <UIcon :name="blockingIssues.length ? 'i-lucide-circle-x' : 'i-lucide-circle-check'" aria-hidden="true" />
      <span>{{ blockingIssues.length ? `${blockingIssues.length} 个阻断项` : '当前内容无阻断项' }}</span>
    </div>

    <ImportIssues v-if="validation" :issues="validation.issues" />

    <label v-for="warning in warnings" :key="warning.id" class="warning-check">
      <input v-model="acknowledgedWarningIds" type="checkbox" :value="warning.id">
      发布前确认：{{ warning.message }}
    </label>

    <div class="publish-actions">
      <button type="button" :disabled="pending" @click="emit('validate')">重新校验</button>
      <button
        data-submit-review
        type="button"
        :disabled="!canReview"
        @click="emit('submit-review')"
      >
        提交审核
      </button>
      <button
        data-publish
        class="primary"
        type="button"
        :disabled="!canPublish"
        @click="emit('publish', { acknowledgedWarningIds })"
      >
        发布 v{{ revisionVersion }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.publish-checklist { display: grid; gap: 1rem; }
.publish-checklist p,
.publish-checklist h2 { margin: 0; }
.publish-checklist header p {
  color: #64748b;
  font: 600 .68rem/1.3 ui-monospace, SFMono-Regular, Menlo, monospace;
  letter-spacing: .06em;
  text-transform: uppercase;
}
.publish-checklist h2 {
  margin-top: .35rem;
  font: 600 1.65rem/1.2 Songti SC, STSong, serif;
}
.check-state {
  display: flex;
  align-items: center;
  gap: .55rem;
  padding: .75rem;
  border-left: 3px solid #64748b;
  background: #f1f5f9;
  font-size: .85rem;
}
.check-state[data-ready="true"] { border-color: #047857; color: #065f46; background: #ecfdf5; }
.warning-check { display: flex; gap: .55rem; font-size: .85rem; }
.publish-actions { display: grid; grid-template-columns: repeat(3, 1fr); gap: .6rem; }
.publish-actions button {
  min-height: 42px;
  border: 1px solid #172033;
  color: #172033;
  background: #fff;
  cursor: pointer;
  font-weight: 700;
}
.publish-actions .primary { border-color: #2563eb; color: #fff; background: #2563eb; }
.publish-actions button:disabled { cursor: not-allowed; opacity: .42; }
.publish-actions button:focus-visible { outline: 3px solid #93c5fd; outline-offset: 2px; }
@media (max-width: 38rem) { .publish-actions { grid-template-columns: 1fr; } }
</style>
