import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useSessionStore } from '../stores/session'
import { authenticate, getRuntimeConfig, type RuntimeConfig } from '../services/api'

const visible = ref(false)
const busy = ref(false)
const error = ref('')
const consent = ref(false)
const password = ref('')
const config = ref<RuntimeConfig | null>(null)
const destination = ref('/frames')

export function useAccess() {
  const router = useRouter()
  const session = useSessionStore()
  async function open(target = '/frames') {
    destination.value = target
    error.value = ''
    consent.value = session.consent
    password.value = ''
    visible.value = true
    busy.value = true
    try { config.value = await getRuntimeConfig() }
    catch (e) { error.value = e instanceof Error ? e.message : '서버 연결을 확인해 주세요.' }
    finally { busy.value = false }
  }
  async function proceed() {
    if (!consent.value || busy.value) return
    busy.value = true
    error.value = ''
    try {
      if (!config.value) config.value = await getRuntimeConfig()
      if (config.value.requiresAuth && !config.value.authenticated) {
        await authenticate(password.value)
        config.value.authenticated = true
      }
      session.consent = true
      visible.value = false
      password.value = ''
      await router.push(destination.value)
    } catch (e) { error.value = e instanceof Error ? e.message : '인증에 실패했습니다.' }
    finally { busy.value = false }
  }
  function close() { if (!busy.value) { visible.value = false; password.value = '' } }
  return { visible, busy, error, consent, password, config, open, proceed, close }
}
