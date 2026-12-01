import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    open: false
  },
  build: {
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      output: {
        // T06: function form so the tree-shaken `echarts/core` + `zrender` modules land in one chunk
        // (the object form only matched the full `echarts` entry, which the app never imports).
        manualChunks(id: string): string | undefined {
          if (/[\\/]node_modules[\\/](echarts|zrender)[\\/]/.test(id)) return 'echarts'
          if (/[\\/]node_modules[\\/](element-plus|@element-plus)[\\/]/.test(id)) return 'element-plus'
          return undefined
        }
      }
    }
  },
  // T00: unit-test runner. E2E (Playwright) is added in T20.
  test: {
    environment: 'happy-dom',
    include: ['tests/unit/**/*.spec.ts'],
    // First-time compilation of lazily loaded views (Element Plus, charts) can exceed the 5 s default.
    testTimeout: 30000
  }
})
