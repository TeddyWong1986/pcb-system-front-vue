import { defineConfig } from 'vitest/config'
import { loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'

// J02: in development the app talks to the Java API on :8080 through the Vite dev server, so the
// browser sees one origin — required because the refresh cookie is `Path=/api/v1/auth` with
// `SameSite=Strict`, and write requests need an `Origin` header matching the API (D-M1-27).
// Set VITE_USE_MOCK=false to exercise the real backend.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const proxyTarget = env.VITE_PROXY_TARGET || 'http://127.0.0.1:8080'

  return {
    plugins: [vue()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url))
      }
    },
    server: {
      host: '127.0.0.1',
      port: 5173,
      open: false,
      // `changeOrigin: false` keeps `Host: 127.0.0.1:5173`, so the API's same-origin check sees the
      // browser's real Origin instead of a rewritten one.
      proxy: {
        '/api': { target: proxyTarget, changeOrigin: false }
      }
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
  }
})
