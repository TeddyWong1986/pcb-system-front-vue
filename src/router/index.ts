import { createRouter, createWebHistory } from 'vue-router'

// T00: minimal router scaffold so the app boots. T04 replaces this with the
// full route table (41 routes + 404) from ui/docs/UI-PAGE-MAP.md.
const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'home',
      component: () => import('@/views/HomeView.vue')
    }
  ]
})

export default router
