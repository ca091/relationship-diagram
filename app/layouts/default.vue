<template>
  <div class="archive-shell mx-auto w-[min(92rem,calc(100%_-_2rem))] py-5 pb-12 max-[34rem]:w-[min(92rem,calc(100%_-_1rem))] max-[34rem]:pt-2">
    <header class="archive-masthead flex min-h-14 items-center justify-between gap-4 border-y border-mist-300 border-t-[3px] border-t-mist-900">
      <NuxtLink
        to="/"
        class="flex items-baseline gap-3 text-mist-900 no-underline"
        aria-label="人物关系档案首页"
      >
        <span class="font-serif text-lg font-bold tracking-[0.08em]">人物关系档案</span>
        <small class="font-mono text-caption uppercase tracking-[0.06em] text-mist-500 max-[34rem]:hidden">
          Story relationship dossier
        </small>
      </NuxtLink>
      <span class="font-mono text-caption uppercase tracking-[0.06em] text-mist-500 max-[34rem]:hidden">
        按阅读进度，安全查看故事关系
      </span>
    </header>
    <slot />
  </div>
</template>
