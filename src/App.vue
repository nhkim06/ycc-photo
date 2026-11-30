<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { Maximize, Minimize, X, ShieldCheck, LoaderCircle, CircleHelp } from 'lucide-vue-next'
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
  if (stepIndex.value >= 0) idleTimer = setTimeout(() => { session.reset(); access.close(); void router.replace('/') }, BOOTH_CONFIG.resetAfterSeconds * 1000)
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
    <header class="site-header" :class="{ 'has-progress': stepIndex >= 0 }">
      <RouterLink to="/" class="brand" aria-label="YCC - Photo Booth 홈"><img src="/mascot.png" alt="YCC 마스코트" /><strong>YCC <span>- Photo Booth</span></strong></RouterLink>
      <nav v-if="stepIndex >= 0" class="header-progress" aria-label="촬영 진행 단계">
        <ol class="progress-steps">
          <li v-for="(step, index) in steps" :key="step" :class="{ active: index === stepIndex, done: index < stepIndex }" :aria-current="index === stepIndex ? 'step' : undefined"><span>{{ index < stepIndex ? '✓' : String(index + 1).padStart(2, '0') }}</span><b>{{ step }}</b></li>
        </ol>
        <p class="compact-progress" role="status"><strong>{{ steps[stepIndex] }}</strong><span>{{ stepIndex + 1 }} / {{ steps.length }}</span></p>
      </nav>
      <nav class="header-actions" aria-label="메인 메뉴"><RouterLink to="/frames" class="nav-link">프레임 둘러보기</RouterLink><button class="nav-link" aria-label="이용 안내" @click="helpOpen = true"><CircleHelp class="help-icon" :size="18" /><span class="nav-label">이용 안내</span></button><span class="nav-divider"></span><button class="fullscreen-button" :aria-label="fullScreen ? '전체 화면 종료' : '전체 화면'" @click="toggleFullScreen"><Minimize v-if="fullScreen" :size="17" /><Maximize v-else :size="17" /><span>{{ fullScreen ? '전체 화면 종료' : '전체 화면' }}</span></button></nav>
    </header>
    <div v-if="fullscreenError" class="inline-notice" role="status">{{ fullscreenError }}</div>
    <main id="main-content"><RouterView v-slot="{ Component }"><Transition name="page" mode="out-in"><component :is="Component" /></Transition></RouterView></main>
    <footer class="site-footer"><span>완성한 사진은 업로드 후 24시간 보관돼요.</span><button @click="privacyOpen = true"><ShieldCheck :size="14" /> 사진 보관 안내</button></footer>

    <div v-if="access.visible.value" class="modal-backdrop" @click.self="access.close">
      <section class="modal" role="dialog" aria-modal="true" aria-labelledby="access-title">
        <button class="modal-close icon-button" aria-label="닫기" @click="access.close"><X /></button>
        <template v-if="access.config.value?.requiresAuth">
          <h2 id="access-title">행사 입장 코드</h2>
          <form @submit.prevent="access.proceed">
            <label class="field-label">행사 입장 코드<input v-model="access.password.value" type="password" autocomplete="current-password" placeholder="운영자에게 받은 코드를 입력하세요" required /></label>
            <p v-if="access.error.value" class="error-message" role="alert">{{ access.error.value }}</p>
            <button class="button button-primary full-width access-submit" :disabled="!access.password.value || access.busy.value" type="submit"><LoaderCircle v-if="access.busy.value" class="spin" :size="20" />{{ access.busy.value ? '확인하고 있어요' : '확인하고 촬영하기' }}</button>
          </form>
        </template>
        <template v-else>
          <h2 id="access-title">서버 연결 확인</h2>
          <p class="error-message" role="alert">{{ access.error.value }}</p>
          <button class="button button-primary full-width" :disabled="access.busy.value" @click="access.retry"><LoaderCircle v-if="access.busy.value" class="spin" :size="20" /> 다시 시도하기</button>
        </template>
      </section>
    </div>
    <div v-if="helpOpen || privacyOpen" class="modal-backdrop" @click.self="helpOpen = false; privacyOpen = false"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="info-title"><button class="modal-close icon-button" aria-label="닫기" @click="helpOpen = false; privacyOpen = false"><X /></button><p class="eyebrow">YCC - Photo Booth</p><h2 id="info-title">{{ helpOpen ? '네 컷으로 남기는 오늘' : '사진은 안전하게, 추억은 오래.' }}</h2><template v-if="helpOpen"><ol class="help-list"><li><span>01</span><div><strong>마음에 드는 프레임을 골라요</strong><p>기본 컬러부터 개성 있는 테마까지.</p></div></li><li><span>02</span><div><strong>{{ BOOTH_CONFIG.countdownSeconds }}초마다, 총 {{ BOOTH_CONFIG.captureCount }}번의 찰칵</strong><p>친구들과 카메라를 보고 포즈를 취해요.</p></div></li><li><span>03</span><div><strong>가장 좋아하는 네 장을 선택해요</strong><p>순서와 필터를 바꿔 나답게 완성해요.</p></div></li><li><span>04</span><div><strong>QR로 휴대폰에 저장해요</strong><p>4×6인치 인화용 고화질 PNG도 다운로드!</p></div></li></ol></template><div v-else class="privacy-copy"><p>촬영 원본과 선택 정보는 브라우저 메모리에서만 처리하며, 최종 확정한 합성 이미지 한 장만 서버에 저장합니다.</p><p>서버에 저장된 사진은 업로드 완료 시각부터 24시간 동안 고유한 다운로드 링크로 접근할 수 있습니다. 24시간이 지나면 접근이 차단되고, 정상적인 삭제 스케줄 기준 최대 5분 이내에 실제 파일도 삭제됩니다.</p><p>완료 버튼을 누르거나 {{ BOOTH_CONFIG.resetAfterSeconds }}초 동안 조작이 없으면 촬영 정보가 초기화됩니다. QR 링크를 다른 사람에게 공유하면 해당 사진을 볼 수 있으니 소중히 보관해 주세요.</p></div><button class="button button-primary full-width" @click="helpOpen = false; privacyOpen = false">확인했어요</button></section></div>
  </div>
</template>
