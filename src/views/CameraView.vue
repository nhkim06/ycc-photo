<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Camera, CameraOff, Check, LoaderCircle, RefreshCw } from 'lucide-vue-next'
import StepHeading from '../components/StepHeading.vue'
import { useCamera } from '../composables/useCamera'
import { useCapture } from '../composables/useCapture'
import { useSessionStore } from '../stores/session'
import { BOOTH_CONFIG } from '../configs/booth'

const router = useRouter()
const session = useSessionStore()
const captureComplete = ref(false)
const openingSelection = ref(false)
const navigationError = ref('')
const { videoRef, isReady, isConnecting, error: cameraError, connect, stop, capture } = useCamera()
const { isCapturing, countdown, capturedCount, flash, photos, error: captureError, start, cancel, skipCountdown } = useCapture(capture, (capturedPhotos) => {
  session.setPhotos(capturedPhotos)
  captureComplete.value = true
  stop()
  void openSelection()
})
const error = computed(() => navigationError.value || cameraError.value || captureError.value)
const currentShot = computed(() => Math.min(capturedCount.value + 1, BOOTH_CONFIG.captureCount))

async function openSelection() {
  if (openingSelection.value || !session.photos.length) return
  openingSelection.value = true
  navigationError.value = ''
  try {
    const failure = await router.push('/select')
    if (failure) throw new Error('Navigation did not complete')
  } catch {
    navigationError.value = '사진 선택 화면을 열지 못했어요. 촬영한 사진은 유지돼요. 다시 시도해 주세요.'
  } finally { openingSelection.value = false }
}

function back() {
  cancel()
  stop()
  void router.push('/frames')
}

async function reconnect() {
  cancel()
  await connectAndStart()
}

async function connectAndStart() {
  await connect()
  if (isReady.value && !captureComplete.value) void start()
}

function handleSpace(event: KeyboardEvent) {
  if (event.code !== 'Space' || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return
  if (!isReady.value || !isCapturing.value || countdown.value <= 0) return
  if (document.querySelector('[role="dialog"]')) return
  if (event.target instanceof Element && event.target.closest('button, a, input, textarea, select, [contenteditable]')) return
  event.preventDefault()
  if (!event.repeat) skipCountdown()
}

onMounted(() => {
  window.addEventListener('keydown', handleSpace)
  void connectAndStart()
})
onUnmounted(() => window.removeEventListener('keydown', handleSpace))
</script>

<template>
  <main class="step-page camera-page">
    <StepHeading eyebrow="STEP 02" title="우리답게 찍어요" :description="`카메라가 연결되면 ${BOOTH_CONFIG.countdownSeconds}초 후 자동으로 촬영해요. 총 ${BOOTH_CONFIG.captureCount}장을 찍어요.`" />

    <div class="camera-layout">
      <section class="camera-main" aria-label="사진 촬영">
        <div class="camera-window">
          <div class="camera-feed" :aria-busy="isConnecting">
            <video ref="videoRef" v-show="isReady" class="camera-video" autoplay muted playsinline aria-label="좌우 반전된 실시간 카메라 화면"></video>
            <div v-if="!isReady" class="camera-placeholder">
              <Check v-if="captureComplete" :size="42" />
              <LoaderCircle v-else-if="isConnecting" class="spin" :size="42" />
              <CameraOff v-else-if="error" :size="42" />
              <Camera v-else :size="42" />
              <h2>{{ captureComplete ? `${BOOTH_CONFIG.captureCount}장 촬영 완료` : isConnecting ? '카메라를 연결하고 있어요' : '카메라를 확인해 주세요' }}</h2>
              <p>{{ captureComplete ? '촬영한 사진으로 다음 단계를 준비하고 있어요.' : isConnecting ? '브라우저에 권한 요청이 나타나면 허용을 눌러 주세요.' : '웹캠 연결과 브라우저의 카메라 권한을 확인해 주세요.' }}</p>
            </div>
            <div v-if="isReady" class="camera-corner top-left" aria-hidden="true"></div>
            <div v-if="isReady" class="camera-corner top-right" aria-hidden="true"></div>
            <div v-if="isReady" class="camera-corner bottom-left" aria-hidden="true"></div>
            <div v-if="isReady" class="camera-corner bottom-right" aria-hidden="true"></div>
            <div v-if="isCapturing && countdown > 0" class="camera-countdown" aria-live="off">{{ countdown }}</div>
            <div v-if="isCapturing" class="camera-shot-label">{{ currentShot }} / {{ BOOTH_CONFIG.captureCount }} 컷</div>
            <div v-if="flash" class="camera-flash" aria-hidden="true"></div>
          </div>
          <div class="camera-bottom-bar">
            <span><Camera :size="16" /> {{ isCapturing ? '카운트다운에 맞춰 포즈를 바꿔 보세요' : '보이는 그대로 좌우 반전되어 저장돼요' }}</span>
          </div>
        </div>

        <div class="capture-thumbnails" aria-label="촬영 진행 상황">
          <div v-for="index in BOOTH_CONFIG.captureCount" :key="index" class="capture-thumb" :class="{ captured: photos[index - 1], active: isCapturing && index === currentShot }">
            <img v-if="photos[index - 1]" :src="photos[index - 1]" :alt="`촬영한 사진 ${index}`" />
            <span v-else>{{ String(index).padStart(2, '0') }}</span>
            <Check v-if="photos[index - 1]" class="capture-check" :size="14" aria-hidden="true" />
          </div>
        </div>
        <p class="muted camera-privacy">촬영 원본은 이 브라우저에만, 완성한 네 컷만 서버에 저장해요.</p>
      </section>

      <aside class="camera-sidebar">
        <div class="shot-progress" aria-live="polite"><strong>{{ capturedCount }}</strong><span>/ {{ BOOTH_CONFIG.captureCount }} 촬영</span></div>
        <p v-if="isCapturing" class="muted camera-shortcut">스페이스바를 누르면 바로 촬영해요.</p>
        <p v-if="error" class="error-message" role="alert">{{ error }}</p>
        <button v-if="error && !captureComplete && !isConnecting" class="button button-secondary" @click="reconnect"><RefreshCw :size="18" />카메라 다시 연결</button>
        <button v-if="captureComplete" class="button button-primary capture-button" :disabled="openingSelection" @click="openSelection"><LoaderCircle v-if="openingSelection" class="spin" :size="21" /><RefreshCw v-else :size="21" />{{ openingSelection ? '사진 선택 화면 여는 중' : '사진 선택으로 이동' }}</button>
        <button v-else-if="!isCapturing" class="button button-primary capture-button" :disabled="!isReady || isConnecting" @click="start"><Camera :size="21" />{{ isConnecting ? '카메라 연결 중' : '촬영 시작' }}</button>
        <button class="text-button" @click="back">프레임 다시 고르기</button>
      </aside>
    </div>
  </main>
</template>
