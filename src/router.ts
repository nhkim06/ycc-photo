import { createRouter, createWebHistory } from 'vue-router'
import { useSessionStore } from './stores/session'
import WelcomeView from './views/WelcomeView.vue'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'welcome', component: WelcomeView },
    { path: '/frames', name: 'frames', component: () => import('./views/FramesView.vue') },
    { path: '/camera', name: 'camera', component: () => import('./views/CameraView.vue'), meta: { session: true } },
    { path: '/select', name: 'select', component: () => import('./views/SelectView.vue'), meta: { photos: true } },
    { path: '/preview', name: 'preview', component: () => import('./views/PreviewView.vue'), meta: { selected: true } },
    { path: '/complete', name: 'complete', component: () => import('./views/CompleteView.vue'), meta: { result: true } },
    { path: '/download/:token', name: 'download', component: () => import('./views/DownloadView.vue') },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior: () => ({ top: 0 }),
})
router.beforeEach(to => {
  const session = useSessionStore()
  if (to.meta.session && !session.consent) return '/'
  if (to.meta.photos && !session.photos.length) return '/'
  if (to.meta.selected && !session.selectionComplete) return session.photos.length ? '/select' : '/'
  if (to.meta.result && !session.resultBlob) return '/'
})
router.afterEach((to, from) => {
  if (to.name === 'welcome' && from.name && from.name !== 'welcome') useSessionStore().reset()
})
