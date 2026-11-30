import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import { useCamera } from '../src/composables/useCamera'

describe('camera lifecycle', () => {
  let scope: ReturnType<typeof effectScope>

  beforeEach(() => {
    scope = effectScope()
    vi.stubGlobal('window', { isSecureContext: true, setTimeout, clearTimeout })
    vi.stubGlobal('HTMLMediaElement', { HAVE_CURRENT_DATA: 2 })
  })

  afterEach(() => {
    scope.stop()
    vi.unstubAllGlobals()
  })

  it('guides users after permission denial and leaves no connecting state', async () => {
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn().mockRejectedValue(new DOMException('denied', 'NotAllowedError')) } })
    const camera = scope.run(() => useCamera())!
    await camera.connect()
    expect(camera.error.value).toContain('카메라 사용 권한')
    expect(camera.isConnecting.value).toBe(false)
    expect(camera.isReady.value).toBe(false)
  })

  it('stops a stream returned after the camera page has unmounted', async () => {
    let allow!: (stream: unknown) => void
    const stop = vi.fn()
    vi.stubGlobal('navigator', {
      mediaDevices: { getUserMedia: vi.fn(() => new Promise((resolve) => { allow = resolve })) },
    })
    const camera = scope.run(() => useCamera())!
    const connecting = camera.connect()
    scope.stop()
    allow({ getTracks: () => [{ stop }] })
    await connecting
    expect(stop).toHaveBeenCalledTimes(1)
    expect(camera.isReady.value).toBe(false)
    expect(camera.isConnecting.value).toBe(false)
  })

  it('releases an active webcam and clears the video on disposal', async () => {
    const track = { stop: vi.fn(), onended: null as null | (() => void) }
    const stream = { active: true, getTracks: () => [track], getVideoTracks: () => [track] }
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn().mockResolvedValue(stream) } })
    const video = { play: vi.fn().mockResolvedValue(undefined), pause: vi.fn(), srcObject: null, muted: false, playsInline: false, readyState: 2 }
    const camera = scope.run(() => useCamera())!
    camera.videoRef.value = video as unknown as HTMLVideoElement
    await camera.connect()
    expect(camera.isReady.value).toBe(true)
    expect(video.srcObject).toBe(stream)
    scope.stop()
    expect(track.stop).toHaveBeenCalledTimes(1)
    expect(video.srcObject).toBeNull()
    expect(camera.isReady.value).toBe(false)
  })

  it('reports a disconnected track and releases all camera resources', async () => {
    const track = { stop: vi.fn(), onended: null as null | (() => void) }
    vi.stubGlobal('navigator', {
      mediaDevices: { getUserMedia: vi.fn().mockResolvedValue({ active: true, getTracks: () => [track], getVideoTracks: () => [track] }) },
    })
    const camera = scope.run(() => useCamera())!
    camera.videoRef.value = { play: vi.fn().mockResolvedValue(undefined), pause: vi.fn(), readyState: 2 } as unknown as HTMLVideoElement
    await camera.connect()
    track.onended?.()
    expect(camera.isReady.value).toBe(false)
    expect(camera.error.value).toContain('연결이 끊어졌어요')
    expect(track.stop).toHaveBeenCalledTimes(1)
  })
})
