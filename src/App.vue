<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { Maximize, Minimize, X, Camera, Images, QrCode, ShieldCheck, LoaderCircle } from 'lucide-vue-next'
import { useSessionStore } from './stores/session'
import { useAccess } from './composables/useAccess'
import { BOOTH_CONFIG } from './configs/booth'

const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const access = useAccess()
const helpOpen = ref(false)
const privacyOpen = ref(false)
const fullScreen = ref(false)
const fullscreenError = ref('')
const modalOpen = computed(() => access.visible.value || helpOpen.value || privacyOpen.value)
let previousFocus: HTMLElement | null = null
const stepIndex = computed(() => ({ frames: 0, camera: 1, select: 2, preview: 3, complete: 4 }[String(route.name)] ?? -1))
const steps = ['프레임 선택', '사진 촬영', '사진 선택', '꾸미기', '완성']
let idleTimer: ReturnType<typeof setTimeout> | undefined
function resetIdle() {
  clearTimeout(idleTimer)
  if (stepIndex.value >= 0 && (session.consent || session.photos.length)) idleTimer = setTimeout(() => { session.reset(); access.close(); void router.replace('/') }, BOOTH_CONFIG.resetAfterSeconds * 1000)
}
async function toggleFullScreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
    fullscreenError.value = ''
  } catch { fullscreenError.value = '이 브라우저에서는 전체 화면을 사용할 수 없습니다.' }
}
function updateFullscreen() { fullScreen.value = !!document.fullscreenElement }
function escape(event: KeyboardEvent) {
  if (event.key === 'Escape') { helpOpen.value = false; privacyOpen.value = false; access.close() }
  if (event.key !== 'Tab' || !modalOpen.value) return
  const controls = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"] button:not(:disabled), [role="dialog"] input:not(:disabled), [role="dialog"] a[href]'))
  const first = controls[0]
  const last = controls.at(-1)
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
}
watch(modalOpen, async open => {
  if (open) {
    previousFocus = document.activeElement as HTMLElement | null
    document.body.style.overflow = 'hidden'
    await nextTick()
    document.querySelector<HTMLElement>('[role="dialog"] button:not(:disabled)')?.focus()
  } else {
    document.body.style.overflow = ''
    previousFocus?.focus()
  }
})
watch(() => route.path, resetIdle)
onMounted(() => {
  for (const event of ['pointerdown', 'keydown', 'touchstart']) window.addEventListener(event, resetIdle, { passive: true })
  document.addEventListener('fullscreenchange', updateFullscreen)
  window.addEventListener('keydown', escape)
})
onUnmounted(() => {
  clearTimeout(idleTimer)
  for (const event of ['pointerdown', 'keydown', 'touchstart']) window.removeEventListener(event, resetIdle)
  document.removeEventListener('fullscreenchange', updateFullscreen)
  window.removeEventListener('keydown', escape)
})
</script>

<template>
  <div class="site-shell" :class="{ 'download-shell': route.name === 'download' }">
    <header class="site-header">
      <RouterLink to="/" class="brand" aria-label="YCC PHOTO CLUB 홈"><img src="/mascot.png" alt="YCC 마스코트" /><span><strong>YCC <span class="brand-light">PHOTO CLUB</span><span class="brand-dot">✳</span></strong><small>YONSEI COMPUTER CLUB</small></span></RouterLink>
      <nav aria-label="메인 메뉴"><RouterLink to="/frames" class="nav-link">프레임 둘러보기</RouterLink><button class="nav-link" @click="helpOpen = true">이용 안내</button><span class="nav-divider"></span><button class="fullscreen-button" :aria-label="fullScreen ? '전체 화면 종료' : '전체 화면'" @click="toggleFullScreen"><Minimize v-if="fullScreen" :size="17" /><Maximize v-else :size="17" /><span>{{ fullScreen ? '전체 화면 종료' : '전체 화면' }}</span></button></nav>
    </header>
    <div v-if="fullscreenError" class="inline-notice" role="status">{{ fullscreenError }}</div>
    <div v-if="stepIndex >= 0" class="progress-strip"><ol><li v-for="(step, index) in steps" :key="step" :class="{ active: index === stepIndex, done: index < stepIndex }" :aria-current="index === stepIndex ? 'step' : undefined"><span>{{ index < stepIndex ? '✓' : String(index + 1).padStart(2, '0') }}</span><b>{{ step }}</b></li></ol></div>
    <main id="main-content"><RouterView v-slot="{ Component }"><Transition name="page" mode="out-in"><component :is="Component" /></Transition></RouterView></main>
    <footer class="site-footer"><span>© {{ new Date().getFullYear() }} YONSEI COMPUTER CLUB</span><span class="footer-note">오늘의 우리, 오래오래.</span><button @click="privacyOpen = true"><ShieldCheck :size="14" /> 사진 보관 및 개인정보 안내</button></footer>

    <div v-if="access.visible.value" class="modal-backdrop" @click.self="access.close"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="consent-title"><button class="modal-close icon-button" aria-label="닫기" @click="access.close"><X /></button><div class="modal-icon"><Camera :size="28" /></div><p class="eyebrow">BEFORE WE BEGIN</p><h2 id="consent-title">추억을 남기기 전에</h2><p class="muted">안심하고 촬영할 수 있도록 확인해 주세요.</p><div class="privacy-points"><p><ShieldCheck :size="20" /><span>촬영 원본은 이 브라우저에만 보관해요.</span></p><p><Images :size="20" /><span>확정한 네 컷 한 장만 업로드해요.</span></p><p><QrCode :size="20" /><span>업로드된 사진은 24시간 후 자동 삭제돼요.</span></p></div><p v-if="access.config.value?.localPreview" class="inline-notice">로컬 촬영 모드예요. 이미지 저장을 사용할 수 있고, QR 공유는 서버 연결 후 사용할 수 있어요.</p><form @submit.prevent="access.proceed"><label v-if="access.config.value?.requiresAuth && !access.config.value.authenticated" class="field-label">행사 입장 코드<input v-model="access.password.value" type="password" autocomplete="current-password" placeholder="운영자에게 받은 코드를 입력하세요" required /></label><label class="consent-check"><input v-model="access.consent.value" type="checkbox" /><span>촬영 및 최종 사진의 24시간 보관에 동의합니다.</span></label><p v-if="access.error.value" class="error-message" role="alert">{{ access.error.value }}</p><button class="button button-primary full-width" :disabled="!access.consent.value || access.busy.value" type="submit"><LoaderCircle v-if="access.busy.value" class="spin" :size="20" />{{ access.busy.value ? '확인하고 있어요' : '동의하고 시작하기' }}</button></form></section></div>
    <div v-if="helpOpen || privacyOpen" class="modal-backdrop" @click.self="helpOpen = false; privacyOpen = false"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="info-title"><button class="modal-close icon-button" aria-label="닫기" @click="helpOpen = false; privacyOpen = false"><X /></button><p class="eyebrow">YCC PHOTO CLUB</p><h2 id="info-title">{{ helpOpen ? '네 컷으로 남기는 오늘' : '사진은 안전하게, 추억은 오래.' }}</h2><template v-if="helpOpen"><ol class="help-list"><li><span>01</span><div><strong>마음에 드는 프레임을 골라요</strong><p>기본 컬러부터 개성 있는 테마까지.</p></div></li><li><span>02</span><div><strong>5초마다, 총 8번의 찰칵</strong><p>친구들과 카메라를 보고 포즈를 취해요.</p></div></li><li><span>03</span><div><strong>가장 좋아하는 네 장을 선택해요</strong><p>순서와 필터를 바꿔 나답게 완성해요.</p></div></li><li><span>04</span><div><strong>QR로 휴대폰에 저장해요</strong><p>4×6인치 인화용 고화질 PNG도 다운로드!</p></div></li></ol></template><div v-else class="privacy-copy"><p>촬영 원본과 선택 정보는 브라우저 메모리에서만 처리하며, 최종 확정한 합성 이미지 한 장만 서버에 저장합니다.</p><p>서버에 저장된 사진은 업로드 완료 시각부터 24시간 동안 고유한 다운로드 링크로 접근할 수 있습니다. 24시간이 지나면 접근이 차단되고, 정상적인 삭제 스케줄 기준 최대 5분 이내에 실제 파일도 삭제됩니다.</p><p>완료 버튼을 누르거나 {{ BOOTH_CONFIG.resetAfterSeconds }}초 동안 조작이 없으면 촬영 정보가 초기화됩니다. QR 링크를 다른 사람에게 공유하면 해당 사진을 볼 수 있으니 소중히 보관해 주세요.</p></div><button class="button button-primary full-width" @click="helpOpen = false; privacyOpen = false">확인했어요</button></section></div>
  </div>
</template>
