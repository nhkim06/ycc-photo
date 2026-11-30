import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { useCapture } from '../src/composables/useCapture'
import { useSessionStore } from '../src/stores/session'
import { BOOTH_CONFIG } from '../src/configs/booth'

describe('capture sequencing', () => {
  let scope: ReturnType<typeof effectScope>

  beforeEach(() => {
    vi.useFakeTimers()
    scope = effectScope()
  })

  afterEach(() => {
    scope.stop()
    vi.useRealTimers()
  })

  it('waits for every full countdown, captures in order, and completes exactly once', async () => {
    const take = vi.fn(() => `photo-${take.mock.calls.length}`)
    const complete = vi.fn()
    const capture = scope.run(() => useCapture(take, complete))!
    const running = capture.start()
    expect(capture.countdown.value).toBe(BOOTH_CONFIG.countdownSeconds)
    await vi.advanceTimersByTimeAsync(BOOTH_CONFIG.countdownSeconds * 1000 - 1)
    expect(take).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(take).toHaveBeenCalledTimes(1)
    expect(capture.flash.value).toBe(true)
    await vi.runAllTimersAsync()
    await running
    expect(take).toHaveBeenCalledTimes(BOOTH_CONFIG.captureCount)
    expect(complete).toHaveBeenCalledExactlyOnceWith(
      Array.from({ length: BOOTH_CONFIG.captureCount }, (_, index) => `photo-${index + 1}`),
    )
    expect(capture.isCapturing.value).toBe(false)
    expect(capture.countdown.value).toBe(0)
    expect(capture.flash.value).toBe(false)
  })

  it('shortens only the current countdown and ignores duplicate skips during the flash', async () => {
    const take = vi.fn(() => 'photo')
    const capture = scope.run(() => useCapture(take, vi.fn()))!
    const running = capture.start()
    await vi.advanceTimersByTimeAsync(2000)
    capture.skipCountdown()
    capture.skipCountdown()
    await vi.advanceTimersByTimeAsync(0)
    expect(take).toHaveBeenCalledTimes(1)
    capture.skipCountdown()
    await vi.advanceTimersByTimeAsync(340)
    expect(capture.countdown.value).toBe(BOOTH_CONFIG.countdownSeconds)
    await vi.advanceTimersByTimeAsync(BOOTH_CONFIG.countdownSeconds * 1000 - 1)
    expect(take).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(take).toHaveBeenCalledTimes(2)
    capture.cancel()
    await running
    expect(vi.getTimerCount()).toBe(0)
  })

  it('ignores a shortcut after cancellation and starts a fresh full countdown', async () => {
    const take = vi.fn(() => 'photo')
    const capture = scope.run(() => useCapture(take, vi.fn()))!
    const oldRun = capture.start()
    capture.skipCountdown()
    capture.cancel()
    capture.skipCountdown()
    await oldRun
    const newRun = capture.start()
    await vi.advanceTimersByTimeAsync(BOOTH_CONFIG.countdownSeconds * 1000 - 1)
    expect(take).not.toHaveBeenCalled()
    capture.cancel()
    await newRun
    expect(vi.getTimerCount()).toBe(0)
  })

  it('cancels a pending countdown without capturing or completing', async () => {
    const take = vi.fn(() => 'photo')
    const complete = vi.fn()
    const capture = scope.run(() => useCapture(take, complete))!
    const running = capture.start()
    await vi.advanceTimersByTimeAsync(1500)
    capture.cancel()
    await running
    await vi.runAllTimersAsync()
    expect(take).not.toHaveBeenCalled()
    expect(complete).not.toHaveBeenCalled()
    expect(capture.isCapturing.value).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('cannot restart an old run after cancellation and a new start', async () => {
    const take = vi.fn(() => 'new photo')
    const complete = vi.fn()
    const capture = scope.run(() => useCapture(take, complete))!
    const oldRun = capture.start()
    capture.cancel()
    const newRun = capture.start()
    await vi.runAllTimersAsync()
    await Promise.all([oldRun, newRun])
    expect(take).toHaveBeenCalledTimes(BOOTH_CONFIG.captureCount)
    expect(complete).toHaveBeenCalledTimes(1)
  })

  it('stops on camera failure and allows a fresh retry', async () => {
    const take = vi.fn(() => { throw new Error('카메라 연결이 끊어졌어요.') })
    const complete = vi.fn()
    const capture = scope.run(() => useCapture(take, complete))!
    const running = capture.start()
    await vi.runAllTimersAsync()
    await running
    expect(capture.error.value).toBe('카메라 연결이 끊어졌어요.')
    expect(capture.isCapturing.value).toBe(false)
    expect(complete).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('session privacy and photo order', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('accepts four valid photos and preserves editable placement order', () => {
    const session = useSessionStore()
    session.setPhotos(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'])
    for (const index of [4, 1, 6, 0, 3, -1, 999]) session.togglePhoto(index)
    expect(session.selectedPhotos).toEqual(['e', 'b', 'g', 'a'])
    expect(session.selectionComplete).toBe(true)
    session.movePhoto(2, -1)
    expect(session.selectedPhotos).toEqual(['e', 'g', 'b', 'a'])
    session.togglePhoto(6)
    expect(session.selectedPhotos).toEqual(['e', 'b', 'a'])
    expect(session.selectionComplete).toBe(false)
  })

  it('releases the result URL on an edit and clears private state on reset', () => {
    const session = useSessionStore()
    const revoke = vi.spyOn(URL, 'revokeObjectURL')
    expect(session.started).toBe(false)
    session.started = true
    session.setPhotos(['a', 'b', 'c', 'd'])
    for (const index of [0, 1, 2, 3]) session.togglePhoto(index)
    session.setResult(new Blob(['pixels'], { type: 'image/png' }))
    const firstUrl = session.resultUrl
    const firstUploadId = session.uploadId
    session.uploaded = { token: 'private-token', expiresAt: '2026-12-01T00:00:00Z' }
    session.setFilter('mono')
    expect(revoke).toHaveBeenCalledWith(firstUrl)
    expect(session.resultBlob).toBeNull()
    expect(session.resultUrl).toBeNull()
    expect(session.uploaded).toBeNull()
    expect(session.uploadId).not.toBe(firstUploadId)
    session.reset()
    expect(session.photos).toEqual([])
    expect(session.selectedIndices).toEqual([])
    expect(session.started).toBe(false)
    expect(session.filter).toBe('original')
    expect(session.frameId).toBe('classic-blue')
    revoke.mockRestore()
  })
})
