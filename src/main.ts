import { createApp } from 'vue'
import { createPinia } from 'pinia'
import ElementPlus from 'element-plus'
import 'element-plus/dist/index.css'
import App from './App.vue'
import router from './router'
import i18n from './i18n'
import { setUnauthorizedHandler } from './api/http'
import { useAuthStore } from './stores/auth'
import { LOGIN_PATH } from './router/routes'
import './styles/index.css'

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(router)
app.use(i18n)
app.use(ElementPlus)

// 401 from the API (J05): the refresh cookie is gone or the session was revoked → drop the in-memory
// token and the display cache, then sign in again while keeping the page as the post-login target.
// Session restoration on a cold load is the router guard's job (`stores/auth.restore`), not this hook.
setUnauthorizedHandler(() => {
  useAuthStore(pinia).clear()
  const current = router.currentRoute.value
  if (current.path !== LOGIN_PATH) void router.push({ path: LOGIN_PATH, query: { redirect: current.fullPath } })
})

app.mount('#app')
