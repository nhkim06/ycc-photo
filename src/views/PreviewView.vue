<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ChevronLeft, Check, LoaderCircle, Sparkles, Download, RefreshCw } from 'lucide-vue-next'
import { useSessionStore } from '../stores/session'
import { FRAMES, getFrame } from '../configs/frames'
import { composePhoto } from '../composables/useComposer'
import { downloadBlob } from '../services/api'
import StepHeading from '../components/StepHeading.vue'
const session = useSessionStore()
const router = useRouter()
const composing = ref(false)
const error = ref('')
const frame = computed(() => getFrame(session.frameId))
const filters = [{ id: 'original', name: '오리지널', sample: 'Aa', color: '#d4e4fa' }, { id: 'mono', name: '흑백', sample: 'Aa', color: '#d5d5d5' }, { id: 'vintage', name: '빈티지', sample: 'Aa', color: '#e5d6b4' }] as const
let revision = 0
let destroyed = false
async function compose() {
  const current = ++revision
  composing.value = true
  error.value = ''
  try {
    const blob = await composePhoto({ photos: session.selectedPhotos, frame: frame.value, filter: session.filter })
    if (!destroyed && current === revision) session.setResult(blob)
  } catch (e) { if (current === revision) error.value = e instanceof Error ? e.message : '사진을 완성하지 못했어요. 다시 시도해 주세요.' }
  finally { if (current === revision) composing.value = false }
}
watch(() => [session.frameId, session.filter, session.selectedIndices.join(',')], compose)
onMounted(compose)
onUnmounted(() => { destroyed = true; revision++ })
</script>

<template><section class="step-page"><StepHeading eyebrow="MAKE IT YOURS" title="우리만의 네 컷, 거의 다 됐어요!" description="프레임과 필터로 마지막 한 끗. 이 미리보기 그대로 저장돼요." /><div class="preview-layout"><div class="result-stage"><div class="result-paper"><img v-if="session.resultUrl" :src="session.resultUrl" alt="최종 인생네컷 미리보기" /><div v-else class="result-loading"><LoaderCircle class="spin" :size="32" /><p>추억을 모으고 있어요</p></div><div v-if="composing && session.resultUrl" class="composing-overlay"><LoaderCircle class="spin" :size="30" /></div></div><span class="paper-caption">A LITTLE MOMENT, A FOREVER MEMORY.</span></div><aside class="edit-panel"><div class="edit-section"><p class="eyebrow">01 / FRAME</p><h2>프레임 바꾸기</h2><div class="mini-frame-options"><button v-for="option in FRAMES" :key="option.id" :aria-pressed="session.frameId === option.id" :class="{ active: session.frameId === option.id }" @click="session.setFrame(option.id)"><span :style="{ background: option.color }"><Check v-if="session.frameId === option.id" :size="14" :style="{ color: option.textColor }" /></span>{{ option.name }}</button></div></div><div class="edit-section"><p class="eyebrow">02 / FILTER</p><h2>오늘의 색감</h2><div class="filter-options"><button v-for="filter in filters" :key="filter.id" :aria-pressed="session.filter === filter.id" :class="{ active: session.filter === filter.id }" @click="session.setFilter(filter.id)"><span :style="{ background: filter.color }">{{ filter.sample }}</span>{{ filter.name }}</button></div></div><div class="print-info"><Sparkles :size="20" /><div><strong>화면에서도, 인화해도 선명하게</strong><p>1200×1800px · 4×6인치 · 300 DPI<br />사진관에서 비율 유지로 인화해 주세요.</p></div></div><p v-if="error" class="error-message" role="alert">{{ error }}<button class="text-link" @click="compose"><RefreshCw :size="16" /> 다시 만들기</button></p><button class="button button-primary full-width" :disabled="composing || !session.resultBlob || !!error" @click="router.push('/complete')"><LoaderCircle v-if="composing" class="spin" :size="19" /><Check v-else :size="19" /> {{ composing ? '사진을 만들고 있어요' : '이대로 완성하기' }}</button><button class="button button-ghost full-width" :disabled="composing || !session.resultBlob" @click="session.resultBlob && downloadBlob(session.resultBlob)"><Download :size="17" /> 먼저 PC에 저장하기</button></aside></div><div class="page-actions"><button class="button button-secondary" @click="router.push('/select')"><ChevronLeft :size="17" /> 사진 다시 고르기</button><span class="muted">확정한 사진 한 장만 서버에 저장돼요.</span></div></section></template>
