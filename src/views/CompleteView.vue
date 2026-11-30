<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import QRCode from 'qrcode'
import { Download, LoaderCircle, QrCode, RefreshCw, ShieldCheck, Home } from 'lucide-vue-next'
import { useSessionStore } from '../stores/session'
import { getRuntimeConfig, uploadPhoto, downloadBlob, formatExpiry, ApiError } from '../services/api'
import StepHeading from '../components/StepHeading.vue'
const session = useSessionStore()
const router = useRouter()
const uploading = ref(false)
const error = ref('')
const localOnly = ref(false)
const qr = ref('')
const downloadLink = ref('')
const controller = new AbortController()
async function makeQr() {
  if (!session.uploaded) return
  downloadLink.value = new URL(`/download/${session.uploaded.token}`, window.location.origin).href
  qr.value = await QRCode.toDataURL(downloadLink.value, { width: 288, margin: 3, errorCorrectionLevel: 'M', color: { dark: '#122149', light: '#ffffff' } })
}
async function upload() {
  if (uploading.value || !session.resultBlob) return
  error.value = ''
  uploading.value = true
  try {
    if (!session.uploaded) {
      const config = await getRuntimeConfig()
      if (controller.signal.aborted) return
      if (!config.storageReady) { localOnly.value = true; return }
      const uploaded = await uploadPhoto(session.resultBlob, session.uploadId, controller.signal)
      if (controller.signal.aborted) return
      session.uploaded = uploaded
    }
    await makeQr()
  } catch (e) {
    if (controller.signal.aborted) return
    error.value = e instanceof ApiError && e.status === 401 ? '행사 인증이 만료됐어요. 사진을 PC에 먼저 저장한 후 처음 화면에서 입장 코드를 다시 입력해 주세요.' : e instanceof Error ? e.message : '업로드하지 못했어요. 다시 시도해 주세요.'
  } finally { uploading.value = false }
}
function finish() { session.reset(); void router.replace('/') }
onMounted(upload)
onUnmounted(() => controller.abort())
</script>

<template>
  <main class="step-page complete-page">
    <StepHeading eyebrow="STEP 05" title="우리의 네 컷, 완성!" description="사진을 PC에 저장하거나 QR로 휴대폰에 받아요." />
    <div class="complete-layout">
      <div class="result-stage"><div class="result-paper"><img v-if="session.resultUrl" :src="session.resultUrl" alt="완성된 YCC 인생네컷" /></div></div>
      <div class="download-panel">
        <div v-if="uploading" class="qr-loading"><LoaderCircle class="spin" :size="36" /><h2>사진을 보내고 있어요</h2></div>
        <template v-else-if="qr && session.uploaded">
          <h2>QR로 휴대폰에 저장</h2>
          <a :href="downloadLink" class="qr-code" target="_blank" rel="noopener" aria-label="사진 다운로드 페이지 열기"><img :src="qr" alt="휴대폰 다운로드용 QR코드" /></a>
          <p class="expiry"><ShieldCheck :size="15" /> {{ formatExpiry(session.uploaded.expiresAt) }}까지 다운로드</p>
          <p class="retention-note">업로드한 사진은 24시간 후 자동 삭제돼요.</p>
        </template>
        <template v-else-if="localOnly">
          <h2>네 컷이 예쁘게 완성됐어요</h2>
          <div class="inline-notice local-notice"><QrCode :size="23" /><p>QR 공유는 저장 서버 연결 후 사용할 수 있어요.<br />지금은 PC에 사진을 저장해 주세요.</p></div>
        </template>
        <template v-else>
          <h2>사진은 안전하게 준비됐어요</h2>
          <p class="error-message" role="alert">{{ error }}</p>
          <button class="button button-secondary" @click="upload"><RefreshCw :size="18" /> 업로드 다시 시도</button>
        </template>
        <button class="button button-primary full-width" @click="session.resultBlob && downloadBlob(session.resultBlob)"><Download :size="19" /> 고화질 사진 PC에 저장</button>
        <button class="button button-ghost full-width" :disabled="uploading" @click="finish"><Home :size="17" /> 완료하고 처음으로</button>
        <p class="reset-note">완료하면 이 기기의 촬영 정보가 지워져요.</p>
      </div>
    </div>
  </main>
</template>
