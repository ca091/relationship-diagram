<script setup lang="ts">
import type { ImportPreviewDTO } from '~/features/admin/content'

const props = defineProps<{
  baseVersion: number | null
  diff: ImportPreviewDTO['diff']
}>()

const groups = computed(() => ([
  ['阵营', props.diff.factions],
  ['人物', props.diff.characters],
  ['关系', props.diff.relationships],
  ['来源', props.diff.sources],
  ['证据', props.diff.evidence]
] as const).filter(([, group]) => (
  group.added.length + group.updated.length + group.removed.length > 0
)))

const hasChanges = computed(() => props.diff.work.changed
  || groups.value.length > 0
  || props.diff.layouts.factionChanged
  || props.diff.layouts.freeChanged)
</script>

<template>
  <section class="revision-diff" aria-labelledby="revision-diff-title">
    <header>
      <p>{{ baseVersion ? `相对 v${baseVersion}` : '首个版本' }}</p>
      <h2 id="revision-diff-title">版本差异</h2>
    </header>
    <p v-if="!hasChanges" class="empty">内容与基础版本一致。</p>
    <div v-else class="diff-groups">
      <p v-if="diff.work.changed"><strong>作品资料</strong> 已修改</p>
      <article v-for="[label, group] in groups" :key="label">
        <h3>{{ label }}</h3>
        <p v-if="group.added.length"><b>新增</b> {{ group.added.join('、') }}</p>
        <p v-if="group.updated.length"><b>修改</b> {{ group.updated.join('、') }}</p>
        <p v-if="group.removed.length"><b>删除</b> {{ group.removed.join('、') }}</p>
      </article>
      <p v-if="diff.layouts.factionChanged"><strong>阵营布局</strong> 已修改</p>
      <p v-if="diff.layouts.freeChanged"><strong>自由布局</strong> 已修改</p>
    </div>
  </section>
</template>

<style scoped>
.revision-diff { border: 1px solid #cbd5e1; background: #fff; }
.revision-diff header { padding: 1rem; border-bottom: 1px solid #cbd5e1; }
.revision-diff header p,
.revision-diff h2 { margin: 0; }
.revision-diff header p { color: #2563eb; font: 700 .65rem/1.2 ui-monospace, monospace; text-transform: uppercase; }
.revision-diff h2 { margin-top: .25rem; font: 600 1.3rem/1.2 Songti SC, STSong, serif; }
.diff-groups,
.empty { margin: 0; padding: 1rem; }
.diff-groups { display: grid; gap: .8rem; }
.diff-groups article { padding-left: .8rem; border-left: 2px solid #2563eb; }
.diff-groups h3,
.diff-groups p { margin: 0; }
.diff-groups p + p { margin-top: .25rem; }
.diff-groups b { color: #2563eb; }
.empty { color: #64748b; }
</style>
