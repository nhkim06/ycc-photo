<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ChevronLeft, Check, LoaderCircle, RefreshCw } from 'lucide-vue-next'
import { useSessionStore } from '../stores/session'
import { FRAMES, getFrame } from '../configs/frames'
import { composePhoto } from '../composables/useComposer'
import StepHeading from '../components/StepHeading.vue'
const session = useSessionStore()
const router = useRouter()
const composing = ref(false)
const error = ref('')
const frame = computed(() => getFrame(session.frameId))
const classicFrames = FRAMES.filter(option => option.category === 'classic')
const themeFrames = FRAMES.filter(option => option.category !== 'classic')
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

<template>
  <main class="step-page preview-page">
    <StepHeading eyebrow="STEP 04" title="네 컷을 완성해요" description="프레임과 필터를 고르면 미리보기 그대로 저장돼요." />
    <div class="preview-layout">
      <div class="result-stage">
        <div class="result-paper">
          <img v-if="session.resultUrl" :src="session.resultUrl" alt="최종 인생네컷 미리보기" />
          <div v-else class="result-loading"><LoaderCircle class="spin" :size="32" /><p>사진을 만들고 있어요</p></div>
          <div v-if="composing && session.resultUrl" class="composing-overlay"><LoaderCircle class="spin" :size="30" /></div>
        </div>
      </div>
      <aside class="edit-panel">
        <div class="edit-section">
          <h2>클래식 프레임</h2>
          <div class="mini-frame-options classic-frame-options" role="group" aria-label="클래식 컬러">
            <button v-for="option in classicFrames" :key="option.id" :aria-pressed="session.frameId === option.id" :class="{ active: session.frameId === option.id }" @click="session.setFrame(option.id)"><span :style="{ background: option.color }"><Check v-if="session.frameId === option.id" :size="14" :style="{ color: option.textColor }" /></span>{{ option.name }}</button>
          </div>
        </div>
        <div class="edit-section theme-frame-section">
          <h2>테마 프레임</h2>
          <div class="mini-frame-options theme-frame-options" role="group" aria-label="테마 프레임">
            <button v-for="option in themeFrames" :key="option.id" :aria-pressed="session.frameId === option.id" :class="{ active: session.frameId === option.id }" @click="session.setFrame(option.id)"><span :style="{ background: option.color }"><Check v-if="session.frameId === option.id" :size="14" :style="{ color: option.textColor }" /></span>{{ option.name }}</button>
          </div>
        </div>
        <div class="edit-section">
          <h2>필터</h2>
          <div class="filter-options">
            <button v-for="filter in filters" :key="filter.id" :aria-pressed="session.filter === filter.id" :class="{ active: session.filter === filter.id }" @click="session.setFilter(filter.id)"><span :style="{ background: filter.color }">{{ filter.sample }}</span>{{ filter.name }}</button>
          </div>
        </div>
        <p v-if="error" class="error-message" role="alert">{{ error }}<button class="text-link" @click="compose"><RefreshCw :size="16" /> 다시 만들기</button></p>
        <button class="button button-primary full-width" :disabled="composing || !session.resultBlob || !!error" @click="router.push('/complete')"><LoaderCircle v-if="composing" class="spin" :size="19" /><Check v-else :size="19" /> {{ composing ? '사진을 만들고 있어요' : '이대로 완성하기' }}</button>
        <button class="button button-secondary full-width" @click="router.push('/select')"><ChevronLeft :size="17" /> 사진 다시 고르기</button>
      </aside>
    </div>
  </main>
</template>
