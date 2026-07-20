<script setup lang="ts">
useHead({
  htmlAttrs: { lang: 'zh-CN' },
  bodyAttrs: { class: 'archive-body' }
})
</script>

<template>
  <UApp>
    <NuxtRouteAnnouncer />
    <div class="archive-shell">
      <header class="archive-masthead">
        <NuxtLink to="/" class="archive-masthead__brand" aria-label="人物关系档案首页">
          <span>人物关系档案</span>
          <small>Story relationship dossier</small>
        </NuxtLink>
        <span class="archive-masthead__note">按阅读进度，安全查看故事关系</span>
      </header>
      <NuxtPage />
    </div>
  </UApp>
</template>

<style scoped>
.archive-shell {
  width: min(100% - 2rem, 92rem);
  margin: 0 auto;
  padding: 1.2rem 0 3rem;
}

.archive-masthead {
  display: flex;
  min-height: 3.5rem;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  border-top: 3px solid #172033;
  border-bottom: 1px solid #cbd5e1;
}

.archive-masthead__brand {
  display: flex;
  align-items: baseline;
  gap: 0.7rem;
  color: #172033;
  text-decoration: none;
}

.archive-masthead__brand span {
  font-family: Songti SC, STSong, Noto Serif CJK SC, Source Han Serif SC, serif;
  font-size: 1.05rem;
  font-weight: 700;
  letter-spacing: 0.08em;
}

.archive-masthead__brand small,
.archive-masthead__note {
  color: #64748b;
  font: 500 0.65rem/1.2 ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

@media (max-width: 34rem) {
  .archive-shell {
    width: min(100% - 1rem, 92rem);
    padding-top: 0.5rem;
  }

  .archive-masthead__brand small,
  .archive-masthead__note {
    display: none;
  }
}
</style>
