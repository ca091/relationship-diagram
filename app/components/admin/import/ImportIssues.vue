<script setup lang="ts">
import type { PublishIssueDTO } from '~/features/admin/content'

defineProps<{ issues: PublishIssueDTO[] }>()
</script>

<template>
  <ul v-if="issues.length" class="import-issues">
    <li v-for="issue in issues" :key="issue.id" :data-severity="issue.severity">
      <UIcon
        :name="issue.severity === 'blocking' ? 'i-lucide-circle-x' : 'i-lucide-triangle-alert'"
        aria-hidden="true"
      />
      <span>
        <strong>{{ issue.severity === 'blocking' ? '阻断' : '提醒' }}</strong>
        {{ issue.message }}
      </span>
    </li>
  </ul>
</template>

<style scoped>
.import-issues {
  display: grid;
  gap: .55rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.import-issues li {
  display: flex;
  align-items: flex-start;
  gap: .55rem;
  padding: .7rem .8rem;
  border-left: 3px solid #d97706;
  color: #78350f;
  background: #fffbeb;
  font-size: .85rem;
  line-height: 1.5;
}

.import-issues li[data-severity="blocking"] {
  border-color: #be123c;
  color: #881337;
  background: #fff1f2;
}

.import-issues strong { margin-right: .35rem; }
</style>
