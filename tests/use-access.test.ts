import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

const mocks = vi.hoisted(() => ({ push: vi.fn(), config: vi.fn(), authenticate: vi.fn() }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: mocks.push }) }))
vi.mock('../src/services/api', () => ({ getRuntimeConfig: mocks.config, authenticate: mocks.authenticate }))

import { useAccess } from '../src/composables/useAccess'
import { useSessionStore } from '../src/stores/session'

describe('camera access without the removed consent screen', () => {
  let access: ReturnType<typeof useAccess>
  beforeEach(() => {
    setActivePinia(createPinia())
    access = useAccess()
    access.close()
    vi.clearAllMocks()
    mocks.push.mockResolvedValue(undefined)
    mocks.authenticate.mockResolvedValue({ authenticated: true })
  })

  it('opens the camera directly in local mode without any dialog or authentication', async () => {
    mocks.config.mockResolvedValue({ storageReady: false, requiresAuth: false, authenticated: false })
    await access.open('/camera')
    expect(access.visible.value).toBe(false)
    expect(useSessionStore().started).toBe(true)
    expect(mocks.authenticate).not.toHaveBeenCalled()
    expect(mocks.push).toHaveBeenCalledExactlyOnceWith('/camera')
  })

  it('opens the camera directly when the kiosk is already authenticated', async () => {
    mocks.config.mockResolvedValue({ storageReady: true, requiresAuth: true, authenticated: true })
    await access.open('/camera')
    expect(access.visible.value).toBe(false)
    expect(mocks.authenticate).not.toHaveBeenCalled()
    expect(mocks.push).toHaveBeenCalledExactlyOnceWith('/camera')
  })

  it('still requires a valid event code before starting an unauthenticated kiosk', async () => {
    mocks.config.mockResolvedValue({ storageReady: true, requiresAuth: true, authenticated: false })
    await access.open('/camera')
    expect(access.visible.value).toBe(true)
    expect(useSessionStore().started).toBe(false)
    expect(mocks.push).not.toHaveBeenCalled()
    await access.proceed()
    expect(mocks.authenticate).not.toHaveBeenCalled()
    access.password.value = 'test-event-code'
    await access.proceed()
    expect(mocks.authenticate).toHaveBeenCalledExactlyOnceWith('test-event-code')
    expect(useSessionStore().started).toBe(true)
    expect(access.visible.value).toBe(false)
    expect(access.password.value).toBe('')
    expect(mocks.push).toHaveBeenCalledExactlyOnceWith('/camera')
  })

  it('keeps the camera closed after a rejected event code', async () => {
    mocks.config.mockResolvedValue({ storageReady: true, requiresAuth: true, authenticated: false })
    mocks.authenticate.mockRejectedValueOnce(new Error('Invalid event code'))
    await access.open('/camera')
    access.password.value = 'incorrect-test-code'
    await access.proceed()
    expect(access.visible.value).toBe(true)
    expect(access.error.value).toBe('Invalid event code')
    expect(useSessionStore().started).toBe(false)
    expect(mocks.push).not.toHaveBeenCalled()
  })

  it('retries a configuration failure without starting the camera prematurely', async () => {
    mocks.config.mockRejectedValueOnce(new Error('Connection unavailable'))
    await access.open('/camera')
    expect(access.visible.value).toBe(true)
    expect(access.error.value).toBe('Connection unavailable')
    expect(useSessionStore().started).toBe(false)
    expect(mocks.push).not.toHaveBeenCalled()
    mocks.config.mockResolvedValue({ storageReady: false, requiresAuth: false, authenticated: false })
    await access.retry()
    expect(access.error.value).toBe('')
    expect(access.visible.value).toBe(false)
    expect(mocks.push).toHaveBeenCalledExactlyOnceWith('/camera')
  })

  it('does not navigate when authentication completes after the dialog is closed', async () => {
    mocks.config.mockResolvedValue({ storageReady: true, requiresAuth: true, authenticated: false })
    await access.open('/camera')
    let resolveAuth!: (value: { authenticated: boolean }) => void
    mocks.authenticate.mockReturnValueOnce(new Promise(resolve => { resolveAuth = resolve }))
    access.password.value = 'test-event-code'
    const pending = access.proceed()
    access.close()
    resolveAuth({ authenticated: true })
    await pending
    expect(access.visible.value).toBe(false)
    expect(access.password.value).toBe('')
    expect(useSessionStore().started).toBe(false)
    expect(mocks.push).not.toHaveBeenCalled()
  })
})
