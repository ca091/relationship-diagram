<script setup lang="ts">
useHead({
  htmlAttrs: { lang: 'zh-CN' },
  bodyAttrs: { class: 'archive-body' }
})
</script>

<template>
  <UApp>
    <NuxtRouteAnnouncer />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
