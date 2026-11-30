<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { Camera, CameraOff, Check, CircleHelp, LoaderCircle, RefreshCw, Square } from 'lucide-vue-next'
import StepHeading from '../components/StepHeading.vue'
import FramePreview from '../components/FramePreview.vue'
import { useCamera } from '../composables/useCamera'
import { useCapture } from '../composables/useCapture'
import { useSessionStore } from '../stores/session'
import { BOOTH_CONFIG } from '../configs/booth'
import { getFrame } from '../configs/frames'

const router = useRouter()
const session = useSessionStore()
const { videoRef, isReady, isConnecting, error: cameraError, connect, stop, capture } = useCamera()
const { isCapturing, countdown, capturedCount, flash, photos, error: captureError, start, cancel } = useCapture(capture, (capturedPhotos) => {
  session.setPhotos(capturedPhotos)
  stop()
  void router.push('/select')
})
const frame = computed(() => getFrame(session.frameId))
const error = computed(() => cameraError.value ?? captureError.value)
const currentShot = computed(() => Math.min(capturedCount.value + 1, BOOTH_CONFIG.captureCount))

function back() {
  cancel()
  stop()
  void router.push('/frames')
}

async function reconnect() {
  cancel()
  await connect()
}

onMounted(() => { void connect() })
</script>

<template>
  <main class="step-page camera-page">
    <StepHeading eyebrow="STEP 02 / CAMERA" title="준비됐나요? 우리답게 찍어요." :description="`${BOOTH_CONFIG.countdownSeconds}초마다 한 컷, 총 ${BOOTH_CONFIG.captureCount}장을 찍어요. 그중 마음에 드는 네 컷을 골라 주세요.`" />

    <div class="camera-layout">
      <section class="camera-main" aria-label="사진 촬영">
        <div class="camera-window">
          <div class="window-bar">
            <div class="window-dots" aria-hidden="true"><i></i><i></i><i></i></div>
            <span>ycc_camera.exe</span>
            <span class="camera-live" :class="{ connected: isReady }">{{ isReady ? 'LIVE' : 'CONNECTING' }}</span>
          </div>
          <div class="camera-feed" :aria-busy="isConnecting">
            <video ref="videoRef" v-show="isReady" class="camera-video" autoplay muted playsinline aria-label="좌우 반전된 실시간 카메라 화면"></video>
            <div v-if="!isReady" class="camera-placeholder">
              <LoaderCircle v-if="isConnecting" class="spin" :size="42" />
              <CameraOff v-else-if="error" :size="42" />
              <Camera v-else :size="42" />
              <h2>{{ isConnecting ? '카메라를 연결하고 있어요' : '카메라를 확인해 주세요' }}</h2>
              <p>{{ isConnecting ? '브라우저에 권한 요청이 나타나면 허용을 눌러 주세요.' : '웹캠 연결과 브라우저의 카메라 권한을 확인해 주세요.' }}</p>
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
            <span><Camera :size="16" /> MIRROR MODE</span>
            <span>{{ isCapturing ? '가장 나다운 표정을 보여 주세요!' : '화면에 보이는 그대로 좌우 반전되어 저장돼요' }}</span>
          </div>
        </div>

        <div class="capture-thumbnails" aria-label="촬영 진행 상황">
          <div v-for="index in BOOTH_CONFIG.captureCount" :key="index" class="capture-thumb" :class="{ captured: photos[index - 1], active: isCapturing && index === currentShot }">
            <img v-if="photos[index - 1]" :src="photos[index - 1]" :alt="`촬영한 사진 ${index}`" />
            <span v-else>{{ String(index).padStart(2, '0') }}</span>
            <Check v-if="photos[index - 1]" class="capture-check" :size="14" aria-hidden="true" />
          </div>
        </div>
        <p class="muted camera-privacy">촬영 원본은 이 브라우저에만 머물러요. 완성한 네 컷만 동의 후 저장해요.</p>
      </section>

      <aside class="camera-sidebar">
        <div class="camera-sidebar-title"><span class="eyebrow">READY, SET, SMILE!</span><h2>찰칵, 오늘의 우리</h2><p>친구와 조금 더 가까이,<br />가장 편한 표정이면 충분해요.</p></div>
        <div class="camera-frame-summary">
          <div class="camera-frame-mini"><FramePreview :frame="frame" /></div>
          <div><span class="eyebrow">MY FRAME</span><h3>{{ frame.category === 'classic' ? `클래식 · ${frame.name}` : frame.name }}</h3><span class="muted">2 × 2 · 4 × 6 inch</span></div>
        </div>
        <div class="shot-progress" aria-live="polite"><strong>{{ String(capturedCount).padStart(2, '0') }}</strong><span>/ {{ String(BOOTH_CONFIG.captureCount).padStart(2, '0') }} SHOTS</span></div>
        <div class="camera-tip"><CircleHelp :size="18" /><p>촬영을 시작하면 자동으로 진행돼요.<br />카운트다운에 맞춰 포즈를 바꿔 보세요.</p></div>
        <p v-if="error" class="error-message" role="alert">{{ error }}</p>
        <button v-if="error && !isConnecting" class="button button-secondary" @click="reconnect"><RefreshCw :size="18" />카메라 다시 연결</button>
        <button v-if="!isCapturing" class="button button-primary capture-button" :disabled="!isReady || isConnecting" @click="start"><Camera :size="21" />{{ isConnecting ? '카메라 연결 중' : '촬영 시작' }}</button>
        <button v-else class="button button-secondary" @click="cancel"><Square :size="18" />촬영 취소</button>
        <button class="text-button" @click="back">프레임 다시 고르기</button>
      </aside>
    </div>
  </main>
</template>
