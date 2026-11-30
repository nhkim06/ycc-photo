import { createRouter, createWebHistory } from 'vue-router'
import { useSessionStore } from './stores/session'
import WelcomeView from './views/WelcomeView.vue'
import FramesView from './views/FramesView.vue'
import CameraView from './views/CameraView.vue'
import SelectView from './views/SelectView.vue'
import PreviewView from './views/PreviewView.vue'
import CompleteView from './views/CompleteView.vue'
import DownloadView from './views/DownloadView.vue'

// Load the complete booth with the initial page. A kiosk can stay open across a
// deployment; fetching an old hashed route chunk after capture would lose navigation.

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'welcome', component: WelcomeView },
    { path: '/frames', name: 'frames', component: FramesView },
    { path: '/camera', name: 'camera', component: CameraView, meta: { session: true } },
    { path: '/select', name: 'select', component: SelectView, meta: { photos: true } },
    { path: '/preview', name: 'preview', component: PreviewView, meta: { selected: true } },
    { path: '/complete', name: 'complete', component: CompleteView, meta: { result: true } },
    { path: '/download/:token', name: 'download', component: DownloadView },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior: () => ({ top: 0 }),
})
router.beforeEach(to => {
  const session = useSessionStore()
  if (to.meta.session && !session.started) return '/'
  if (to.meta.photos && !session.photos.length) return '/'
  if (to.meta.selected && !session.selectionComplete) return session.photos.length ? '/select' : '/'
  if (to.meta.result && !session.resultBlob) return '/'
})
router.afterEach((to, from) => {
  if (to.name === 'welcome' && from.name && from.name !== 'welcome') useSessionStore().reset()
})
