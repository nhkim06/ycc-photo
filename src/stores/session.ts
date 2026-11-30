import { computed, ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'

export type PhotoFilter = 'original' | 'mono' | 'vintage'
export interface UploadedPhoto {
  token: string
  expiresAt: string
}

// getRandomValues is available in older browsers and on HTTP LAN previews too.
function newUploadId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6]! & 0x0f) | 0x40
  bytes[8] = (bytes[8]! & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export const useSessionStore = defineStore('session', () => {
  const frameId = ref('classic-blue')
  const photos = ref<string[]>([])
  const selectedIndices = ref<number[]>([])
  const filter = ref<PhotoFilter>('original')
  const started = ref(false)
  const resultBlob = shallowRef<Blob | null>(null)
  const resultUrl = ref<string | null>(null)
  const uploaded = ref<UploadedPhoto | null>(null)
  const uploadId = ref(newUploadId())
  const selectedPhotos = computed(() => selectedIndices.value.map((index) => photos.value[index]!).filter(Boolean))
  const selectionComplete = computed(() => selectedPhotos.value.length === 4)

  function invalidateResult() {
    if (resultUrl.value) URL.revokeObjectURL(resultUrl.value)
    resultBlob.value = null
    resultUrl.value = null
    uploaded.value = null
    uploadId.value = newUploadId()
  }

  function setPhotos(nextPhotos: string[]) {
    invalidateResult()
    photos.value = [...nextPhotos]
    selectedIndices.value = []
  }

  function togglePhoto(index: number) {
    if (!Number.isInteger(index) || index < 0 || index >= photos.value.length) return
    const position = selectedIndices.value.indexOf(index)
    if (position >= 0) {
      selectedIndices.value.splice(position, 1)
    } else if (selectedIndices.value.length < 4) {
      selectedIndices.value.push(index)
    } else {
      return
    }
    invalidateResult()
  }

  function movePhoto(position: number, delta: number) {
    const destination = position + delta
    if (!Number.isInteger(position) || !Number.isInteger(delta) || position < 0 || destination < 0 || position >= selectedIndices.value.length || destination >= selectedIndices.value.length) return
    const next = [...selectedIndices.value]
    ;[next[position], next[destination]] = [next[destination]!, next[position]!]
    selectedIndices.value = next
    invalidateResult()
  }

  function setFrame(id: string) {
    if (frameId.value === id) return
    frameId.value = id
    invalidateResult()
  }

  function setFilter(nextFilter: PhotoFilter) {
    if (filter.value === nextFilter) return
    filter.value = nextFilter
    invalidateResult()
  }

  function setResult(blob: Blob) {
    invalidateResult()
    resultBlob.value = blob
    resultUrl.value = URL.createObjectURL(blob)
  }

  function reset() {
    invalidateResult()
    frameId.value = 'classic-blue'
    photos.value = []
    selectedIndices.value = []
    filter.value = 'original'
    started.value = false
  }

  return { frameId, photos, selectedIndices, filter, started, resultBlob, resultUrl, uploaded, uploadId, selectedPhotos, selectionComplete, setPhotos, togglePhoto, movePhoto, setFrame, setFilter, setResult, reset }
})
