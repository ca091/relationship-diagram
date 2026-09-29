<template>
  <div class="archive-shell mx-auto w-[min(92rem,calc(100%-2rem))] max-[34rem]:w-[min(92rem,calc(100%-1rem))] max-[34rem]:pt-2">
    <header class="archive-masthead flex min-h-14 items-center justify-between gap-4">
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
      <nav class="flex shrink-0 gap-4 text-sm" aria-label="主导航">
        <NuxtLink to="/" class="text-mist-600 hover:text-celadon-700">关系档案</NuxtLink>
        <NuxtLink to="/list" class="text-mist-600 hover:text-celadon-700">阅读书目</NuxtLink>
      </nav>
    </header>
    <slot />
  </div>
</template>
