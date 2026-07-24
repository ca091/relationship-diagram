<script setup lang="ts">
useHead({
  htmlAttrs: { lang: 'zh-CN' },
  bodyAttrs: { class: 'archive-body' },
  link: [
    { rel: 'icon', href: '/favicon.ico', sizes: '32x32' },
    { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' }
  ],
  meta: [
    { name: 'theme-color', content: '#12201b' }
  ]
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
