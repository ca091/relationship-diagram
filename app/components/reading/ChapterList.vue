<script setup lang="ts">
import type { ReadingManifest } from '../../features/reading/reading.schema'

defineProps<{ chapters: ReadingManifest['chapters'], selectedId: string, disabled?: boolean }>()
const emit = defineEmits<{ select: [id: string] }>()
</script>

<template>
  <nav aria-label="章节目录" class="h-full overflow-y-auto overscroll-contain px-2 py-3">
    <ol class="space-y-1">
      <li v-for="chapter in chapters" :key="chapter.id">
        <UButton
          :disabled="disabled"
          :data-chapter-id="chapter.id"
          :aria-current="chapter.id === selectedId ? 'page' : undefined"
          color="neutral"
          variant="ghost"
          class="w-full justify-start gap-3 rounded-md px-3 py-3 text-left"
          :class="chapter.id === selectedId ? 'bg-celadon-100 text-celadon-800' : 'text-mist-700'"
          @click="emit('select', chapter.id)"
        >
          <span class="min-w-6 shrink-0 text-xs text-mist-500">{{ chapter.graphUnit }}</span>
          <span class="min-w-0 flex-1 leading-relaxed">{{ chapter.title }}</span>
          <UIcon v-if="!chapter.file" name="i-lucide-file-question" class="shrink-0 text-mist-500" aria-label="原文缺失" />
        </UButton>
      </li>
    </ol>
  </nav>
</template>
