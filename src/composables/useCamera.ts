import { nextTick, onScopeDispose, ref } from 'vue'

function cameraError(error: unknown): string {
  const name = error instanceof DOMException ? error.name : ''
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return '카메라 사용 권한이 필요해요. 주소창의 카메라 권한을 허용한 뒤 다시 연결해 주세요.'
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return '연결된 카메라를 찾을 수 없어요. 웹캠 연결을 확인해 주세요.'
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return '카메라를 사용할 수 없어요. 다른 앱에서 사용 중인지 확인한 뒤 다시 연결해 주세요.'
  }
  if (name === 'OverconstrainedError') {
    return '이 카메라의 설정을 사용할 수 없어요. 다른 카메라를 연결해 주세요.'
  }
  return error instanceof Error && error.message
    ? error.message
    : '카메라 연결에 실패했어요. 웹캠 연결과 브라우저 권한을 확인해 주세요.'
}

/** Owns one camera stream. The view should mirror its video with scaleX(-1). */
export function useCamera() {
  const videoRef = ref<HTMLVideoElement | null>(null)
  const isReady = ref(false)
  const isConnecting = ref(false)
  const error = ref<string | null>(null)
  let stream: MediaStream | null = null
  let connection = 0
  let cancelReadiness: (() => void) | null = null

  function stop() {
    connection += 1
    cancelReadiness?.()
    cancelReadiness = null
    isReady.value = false
    isConnecting.value = false
    if (stream) {
      for (const track of stream.getTracks()) {
        track.onended = null
        track.stop()
      }
      stream = null
    }
    if (videoRef.value) {
      videoRef.value.pause()
      videoRef.value.srcObject = null
    }
  }

  async function connect(): Promise<void> {
    stop()
    error.value = null
    isConnecting.value = true
    const currentConnection = connection

    try {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        throw new Error('카메라는 HTTPS 또는 localhost에서 사용할 수 있어요. 지원되는 최신 브라우저로 접속해 주세요.')
      }
      const nextStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: 'user',
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          frameRate: { ideal: 30 },
        },
      })
      // A permission prompt can resolve after the user has already left the page.
      if (currentConnection !== connection) {
        nextStream.getTracks().forEach((track) => track.stop())
        return
      }
      stream = nextStream
      await nextTick()
      if (currentConnection !== connection) return
      const video = videoRef.value
      if (!video) throw new Error('카메라 화면을 준비하지 못했어요. 다시 연결해 주세요.')
      video.muted = true
      video.playsInline = true
      video.srcObject = stream
      await video.play()
      if (currentConnection !== connection) return
      isReady.value = video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA
      if (!isReady.value) {
        await new Promise<void>((resolve, reject) => {
          const timeout = window.setTimeout(() => {
            cleanup()
            reject(new Error('카메라 화면을 불러오는 데 시간이 오래 걸려요. 다시 연결해 주세요.'))
          }, 10000)
          const cleanup = () => {
            window.clearTimeout(timeout)
            video.removeEventListener('loadeddata', loaded)
            cancelReadiness = null
          }
          const loaded = () => {
            cleanup()
            resolve()
          }
          video.addEventListener('loadeddata', loaded, { once: true })
          cancelReadiness = () => {
            cleanup()
            resolve()
          }
          if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) loaded()
        })
      }
      if (currentConnection !== connection) return
      isReady.value = true
      for (const track of stream.getVideoTracks()) {
        track.onended = () => {
          stop()
          error.value = '카메라 연결이 끊어졌어요. 웹캠을 확인하고 다시 연결해 주세요.'
        }
      }
    } catch (cause) {
      if (currentConnection !== connection) return
      stop()
      error.value = cameraError(cause)
    } finally {
      if (currentConnection === connection) isConnecting.value = false
    }
  }

  function capture(): string {
    const video = videoRef.value
    if (!isReady.value || !video?.videoWidth || !video.videoHeight || !stream?.active) {
      throw new Error('카메라가 연결되지 않았어요. 다시 연결한 뒤 촬영해 주세요.')
    }
    const scale = Math.min(1, 1600 / video.videoWidth)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(video.videoWidth * scale)
    canvas.height = Math.round(video.videoHeight * scale)
    const context = canvas.getContext('2d')
    if (!context) throw new Error('사진을 촬영할 수 없어요. 브라우저를 다시 열어 주세요.')
    context.translate(canvas.width, 0)
    context.scale(-1, 1)
    context.drawImage(video, 0, 0, canvas.width, canvas.height)
    const image = canvas.toDataURL('image/jpeg', 0.94)
    canvas.width = 0
    canvas.height = 0
    return image
  }

  onScopeDispose(stop)
  return { videoRef, isReady, isConnecting, error, connect, stop, capture }
}
