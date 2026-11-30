import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useSessionStore } from '../stores/session'
import { authenticate, getRuntimeConfig, type RuntimeConfig } from '../services/api'

const visible = ref(false)
const busy = ref(false)
const error = ref('')
const password = ref('')
const config = ref<RuntimeConfig | null>(null)
const destination = ref('/frames')
let operation = 0

export function useAccess() {
  const router = useRouter()
  const session = useSessionStore()
  async function open(target = '/frames') {
    if (busy.value) return
    const current = ++operation
    destination.value = target
    error.value = ''
    password.value = ''
    config.value = null
    busy.value = true
    try {
      const runtime = await getRuntimeConfig()
      if (current !== operation) return
      config.value = runtime
      if (runtime.requiresAuth && !runtime.authenticated) {
        visible.value = true
      } else {
        session.started = true
        visible.value = false
        await router.push(target)
      }
    } catch (e) {
      if (current !== operation) return
      error.value = e instanceof Error ? e.message : '서버 연결을 확인해 주세요.'
      visible.value = true
    } finally { if (current === operation) busy.value = false }
  }
  async function proceed() {
    if (!password.value || busy.value) return
    const current = ++operation
    busy.value = true
    error.value = ''
    try {
      await authenticate(password.value)
      if (current !== operation) return
      session.started = true
      visible.value = false
      password.value = ''
      await router.push(destination.value)
    } catch (e) { if (current === operation) error.value = e instanceof Error ? e.message : '인증에 실패했습니다.' }
    finally { if (current === operation) busy.value = false }
  }
  function close() { operation++; visible.value = false; password.value = ''; error.value = ''; config.value = null; busy.value = false }
  function retry() { return open(destination.value) }
  return { visible, busy, error, password, config, open, proceed, close, retry }
}
