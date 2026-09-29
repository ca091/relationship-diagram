// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  css: ['~/assets/css/main.css'],

  typescript: {
    nodeTsConfig: {
      compilerOptions: { types: ['node'] },
      include: [
        '../playwright.config.ts',
        '../drizzle.config.ts'
      ]
    }
  },

  icon: {
    clientBundle: {
      scan: true,
      sizeLimitKb: 256
    },
    serverBundle: {
      collections: ['lucide']
    }
  },

  modules: [
    '@nuxt/eslint',
    '@nuxt/ui'
  ]
})
