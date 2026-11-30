import { onScopeDispose, ref } from 'vue'
import { BOOTH_CONFIG } from '../configs/booth'

/** Cancelable sequential capture. Raw photos stay in this browser's memory. */
export function useCapture(capture: () => string, onComplete: (photos: string[]) => void) {
  const isCapturing = ref(false)
  const countdown = ref(0)
  const capturedCount = ref(0)
  const flash = ref(false)
  const photos = ref<string[]>([])
  const error = ref<string | null>(null)
  let generation = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let releaseWait: (() => void) | undefined
  let audio: AudioContext | null = null
  let skipRequested = false

  function skipCountdown() {
    if (!isCapturing.value || countdown.value <= 0 || !releaseWait) return
    skipRequested = true
    countdown.value = 0
    clearTimeout(timer)
    timer = undefined
    const resolve = releaseWait
    releaseWait = undefined
    resolve()
  }

  function wait(milliseconds: number) {
    return new Promise<void>((resolve) => {
      releaseWait = resolve
      timer = setTimeout(() => {
        timer = undefined
        releaseWait = undefined
        resolve()
      }, milliseconds)
    })
  }

  function cancel() {
    generation += 1
    if (timer !== undefined) clearTimeout(timer)
    timer = undefined
    releaseWait?.()
    releaseWait = undefined
    isCapturing.value = false
    countdown.value = 0
    capturedCount.value = 0
    flash.value = false
    photos.value = []
    skipRequested = false
  }

  function shutter() {
    if (!audio || audio.state !== 'running') return
    try {
      const oscillator = audio.createOscillator()
      const gain = audio.createGain()
      oscillator.type = 'triangle'
      oscillator.frequency.setValueAtTime(920, audio.currentTime)
      oscillator.frequency.exponentialRampToValueAtTime(240, audio.currentTime + 0.07)
      gain.gain.setValueAtTime(0.055, audio.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.09)
      oscillator.connect(gain)
      gain.connect(audio.destination)
      oscillator.start()
      oscillator.stop(audio.currentTime + 0.1)
      oscillator.onended = () => {
        oscillator.disconnect()
        gain.disconnect()
      }
    } catch {
      // Sound is supplementary; an unavailable audio device cannot stop capture.
    }
  }

  async function start(): Promise<void> {
    if (isCapturing.value) return
    const currentGeneration = ++generation
    photos.value = []
    capturedCount.value = 0
    error.value = null
    isCapturing.value = true
    try {
      if (typeof AudioContext !== 'undefined') {
        audio ??= new AudioContext()
        void audio.resume().catch(() => {})
      }
    } catch {
      // Browsers can disallow audio while continuing to permit camera access.
    }
    try {
      for (let index = 0; index < BOOTH_CONFIG.captureCount; index += 1) {
        skipRequested = false
        for (let second = BOOTH_CONFIG.countdownSeconds; second > 0; second -= 1) {
          countdown.value = second
          await wait(1000)
          if (generation !== currentGeneration) return
          if (skipRequested) break
        }
        countdown.value = 0
        const image = capture()
        photos.value.push(image)
        capturedCount.value = photos.value.length
        flash.value = true
        shutter()
        await wait(160)
        if (generation !== currentGeneration) return
        flash.value = false
        await wait(180)
        if (generation !== currentGeneration) return
      }
      isCapturing.value = false
      onComplete([...photos.value])
    } catch (cause) {
      if (generation === currentGeneration) {
        error.value = cause instanceof Error ? cause.message : '촬영 중 문제가 생겼어요. 카메라를 확인한 뒤 다시 촬영해 주세요.'
      }
    } finally {
      if (generation === currentGeneration) {
        isCapturing.value = false
        countdown.value = 0
        flash.value = false
      }
    }
  }

  onScopeDispose(() => {
    cancel()
    void audio?.close().catch(() => {})
    audio = null
  })
  return { isCapturing, countdown, capturedCount, flash, photos, error, start, cancel, skipCountdown }
}
