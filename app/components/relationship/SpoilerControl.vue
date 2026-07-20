<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  mode: 'progress' | 'full'
  unit: number
  totalUnits: number
  unitType: 'episode' | 'chapter'
  confirmationPending: boolean
}>()

const emit = defineEmits<{
  'update:unit': [unit: number]
  'request-full': []
  'confirm-full': []
  'cancel-full': []
  'return-progress': []
}>()

const unitName = computed(() => props.unitType === 'episode' ? '集' : '章')
const docketLabel = computed(() => (
  props.mode === 'full' ? '完整作品' : `第 ${props.unit} ${unitName.value}`
))

const updateUnit = (value: number | number[] | undefined) => {
  const next = Array.isArray(value) ? value[0] : value
  if (typeof next === 'number' && Number.isFinite(next)) {
    emit('update:unit', Math.min(props.totalUnits, Math.max(1, Math.round(next))))
  }
}

const updateRange = (event: Event) => {
  const target = event.currentTarget
  if (target instanceof HTMLInputElement) updateUnit(target.valueAsNumber)
}

const handleModalOpen = (open: boolean) => {
  if (!open && props.confirmationPending) emit('cancel-full')
}
</script>

<template>
  <section
    class="spoiler-docket"
    aria-labelledby="spoiler-boundary-title"
  >
    <div class="spoiler-docket__seal" :class="{ 'spoiler-docket__seal--full': mode === 'full' }">
      <span id="spoiler-boundary-title" class="spoiler-docket__eyebrow">剧透边界</span>
      <strong>{{ docketLabel }}</strong>
      <span>{{ mode === 'full' ? '已显示全部关系' : `只显示读到这里可知的关系` }}</span>
    </div>

    <div v-if="mode === 'progress'" class="spoiler-docket__progress">
      <label for="story-progress">阅读进度</label>
      <input
        id="story-progress"
        class="spoiler-docket__slider"
        type="range"
        :value="unit"
        :min="1"
        :max="totalUnits"
        :step="1"
        aria-label="阅读进度"
        @input="updateRange"
      >
      <UInputNumber
        :model-value="unit"
        :min="1"
        :max="totalUnits"
        :step="1"
        size="sm"
        aria-label="当前进度"
        @update:model-value="updateUnit"
      />
      <span class="spoiler-docket__range">/ {{ totalUnits }} {{ unitName }}</span>
    </div>

    <div class="spoiler-docket__actions">
      <UButton
        v-if="mode === 'progress'"
        data-request-full
        color="error"
        variant="soft"
        size="sm"
        @click="emit('request-full')"
      >
        查看完整关系
      </UButton>
      <UButton
        v-else
        color="neutral"
        variant="outline"
        size="sm"
        @click="emit('return-progress')"
      >
        返回阅读进度
      </UButton>
    </div>

    <UModal
      :open="confirmationPending"
      title="确认显示完整关系？"
      description="这会显示作品后续出现的人物和关系，可能包含关键剧情。"
      :dismissible="true"
      @update:open="handleModalOpen"
    >
      <template #body>
        <p class="spoiler-docket__warning">
          当前安全边界是第 {{ unit }} {{ unitName }}。确认后，关系图将暂时切换为完整作品视图。
        </p>
      </template>
      <template #footer>
        <div class="spoiler-docket__modal-actions">
          <UButton color="neutral" variant="ghost" @click="emit('cancel-full')">
            保持当前进度
          </UButton>
          <UButton data-confirm-full color="error" @click="emit('confirm-full')">
            确认显示全部
          </UButton>
        </div>
      </template>
    </UModal>
  </section>
</template>

<style scoped>
.spoiler-docket {
  display: grid;
  grid-template-columns: minmax(10.5rem, auto) minmax(14rem, 1fr) auto;
  align-items: center;
  border: 1px solid #cbd5e1;
  background: #fff;
  min-height: 5.25rem;
}

.spoiler-docket__seal {
  align-self: stretch;
  display: grid;
  align-content: center;
  gap: 0.15rem;
  padding: 0.8rem 1rem;
  border-right: 1px solid #172033;
  background: #172033;
  color: #fff;
}

.spoiler-docket__seal--full {
  border-color: #db2777;
  background: #db2777;
}

.spoiler-docket__seal strong {
  font: 600 1.15rem/1.2 ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.spoiler-docket__seal span:last-child {
  color: rgb(255 255 255 / 72%);
  font-size: 0.72rem;
}

.spoiler-docket__eyebrow {
  font: 600 0.65rem/1.2 ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  letter-spacing: 0.16em;
}

.spoiler-docket__progress {
  display: grid;
  grid-template-columns: auto minmax(8rem, 1fr) 5rem auto;
  align-items: center;
  gap: 0.75rem;
  padding: 0.8rem 1rem;
}

.spoiler-docket__progress label,
.spoiler-docket__range {
  color: #334155;
  font-size: 0.78rem;
  white-space: nowrap;
}

.spoiler-docket__slider {
  width: 100%;
  height: 1.5rem;
  margin: 0;
  accent-color: #2563eb;
  cursor: pointer;
}

.spoiler-docket__slider:focus-visible {
  border-radius: 0.25rem;
  outline: 3px solid rgb(37 99 235 / 28%);
  outline-offset: 3px;
}

.spoiler-docket__slider:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.spoiler-docket__actions {
  padding: 0.8rem 1rem;
}

.spoiler-docket__warning {
  color: #334155;
  line-height: 1.7;
}

.spoiler-docket__modal-actions {
  display: flex;
  width: 100%;
  justify-content: flex-end;
  gap: 0.75rem;
}

@media (max-width: 46rem) {
  .spoiler-docket {
    grid-template-columns: 1fr auto;
  }

  .spoiler-docket__seal {
    grid-column: 1 / -1;
    border-right: 0;
    border-bottom: 1px solid #172033;
  }

  .spoiler-docket__progress {
    grid-template-columns: 1fr 4.5rem auto;
  }

  .spoiler-docket__progress label {
    grid-column: 1 / -1;
  }
}

@media (max-width: 24rem) {
  .spoiler-docket {
    display: block;
  }

  .spoiler-docket__actions {
    padding-top: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .spoiler-docket *,
  .spoiler-docket *::before,
  .spoiler-docket *::after {
    scroll-behavior: auto !important;
    transition-duration: 0.01ms !important;
  }
}
</style>
