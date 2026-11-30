<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import QRCode from 'qrcode'
import { Check, Download, LoaderCircle, QrCode, RefreshCw, ShieldCheck, PartyPopper, Home } from 'lucide-vue-next'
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

<template><section class="step-page complete-page"><StepHeading eyebrow="MEMORY SAVED. SMILE AGAIN!" title="오늘의 우리, 네 컷에 저장 완료!" description="지금 이 순간이 오래도록 좋은 추억이 되길 바라요." /><div class="complete-layout"><div class="result-stage"><div class="result-paper"><img v-if="session.resultUrl" :src="session.resultUrl" alt="완성된 YCC 인생네컷" /></div><span class="paper-caption"><PartyPopper :size="16" /> GOOD TIMES WITH YCC</span></div><div class="download-panel"><template v-if="uploading"><div class="qr-loading"><LoaderCircle class="spin" :size="42" /><h2>추억을 안전하게 보내고 있어요</h2><p>잠시만 기다려 주세요.</p></div></template><template v-else-if="qr && session.uploaded"><div class="success-label"><Check :size="15" /> 사진 업로드 완료</div><h2>내 폰에 쏙, QR로 저장</h2><p class="muted">QR코드를 스캔하여 소중한 추억을 저장하세요!</p><a :href="downloadLink" class="qr-code" target="_blank" rel="noopener" aria-label="사진 다운로드 페이지 열기"><img :src="qr" alt="휴대폰 다운로드용 QR코드" /></a><p class="expiry"><ShieldCheck :size="15" /> {{ formatExpiry(session.uploaded.expiresAt) }}까지 다운로드</p><p class="retention-note">사진은 업로드 후 24시간 동안 다운로드할 수 있으며,<br />이후 자동으로 삭제됩니다.</p></template><template v-else-if="localOnly"><div class="local-save-icon"><Download :size="35" /></div><h2>네 컷이 예쁘게 완성됐어요</h2><p class="muted">아래 버튼으로 고화질 사진을 PC에 저장하세요.</p><div class="inline-notice local-notice"><QrCode :size="23" /><p>QR 공유는 저장 서버 연결 후 사용할 수 있어요.<br />현재는 PC 다운로드로 추억을 간직해 주세요.</p></div></template><template v-else><div class="local-save-icon"><RefreshCw :size="32" /></div><h2>사진은 안전하게 준비됐어요</h2><p class="error-message" role="alert">{{ error }}</p><button class="button button-secondary" @click="upload"><RefreshCw :size="18" /> 업로드 다시 시도</button></template><button class="button button-primary full-width" @click="session.resultBlob && downloadBlob(session.resultBlob)"><Download :size="19" /> 고화질 사진 PC에 저장</button><button class="button button-ghost full-width" :disabled="uploading" @click="finish"><Home :size="17" /> 완료하고 처음으로</button><p class="reset-note">완료하면 이 기기의 촬영 정보가 모두 지워져요.</p></div></div></section></template>
