import { createRouter, createWebHistory, type Router } from 'vue-router'
import { routes } from './routes'
import { installGuards } from './guards'

export { routes } from './routes'

/** Router with the full route table and guards (T04). Tests can create their own with another history. */
export function createAppRouter(history = createWebHistory(import.meta.env.BASE_URL)): Router {
  const router = createRouter({
    history,
    routes,
    scrollBehavior: (_to, _from, saved) => saved ?? { top: 0 }
  })
  installGuards(router)
  return router
}

const router = createAppRouter()

export default router
