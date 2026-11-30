<script setup lang="ts">
import { computed } from 'vue'
import { Check, Camera, LoaderCircle } from 'lucide-vue-next'
import { useRouter } from 'vue-router'
import { FRAMES, getFrame } from '../configs/frames'
import { useSessionStore } from '../stores/session'
import { useAccess } from '../composables/useAccess'
import FramePreview from '../components/FramePreview.vue'
import StepHeading from '../components/StepHeading.vue'
const session = useSessionStore()
const router = useRouter()
const access = useAccess()
const selectedFrame = computed(() => getFrame(session.frameId))
const classicFrames = FRAMES.filter(frame => frame.category === 'classic')
const cards = computed(() => [
  { id: 'classic', category: 'classic', name: '클래식', frame: selectedFrame.value.category === 'classic' ? selectedFrame.value : getFrame('classic-blue') },
  ...FRAMES.filter(frame => frame.category !== 'classic').map(frame => ({ id: frame.id, category: frame.category, name: frame.name, frame })),
])
function next() { void access.open('/camera') }
</script>

<template>
  <section class="step-page frame-page">
    <StepHeading title="프레임을 골라주세요" description="사진을 찍은 후에도 바꿀 수 있어요." />
    <div class="frame-grid">
      <button v-for="card in cards" :key="card.id" class="frame-card" :class="{ selected: card.category === 'classic' ? selectedFrame.category === 'classic' : selectedFrame.id === card.id }" :aria-pressed="card.category === 'classic' ? selectedFrame.category === 'classic' : selectedFrame.id === card.id" @click="session.setFrame(card.frame.id)">
        <div class="frame-card-art" :class="`art-${card.category}`">
          <span class="frame-check"><Check :size="17" /></span>
          <FramePreview :frame="card.frame" />
        </div>
        <h2>{{ card.name }}</h2>
      </button>
    </div>
    <div class="color-selector-space">
    <div v-if="selectedFrame.category === 'classic'" class="color-selector">
      <span>클래식 컬러</span>
      <div class="color-swatches"><button v-for="frame in classicFrames" :key="frame.id" :aria-label="`${frame.name} 선택`" :aria-pressed="session.frameId === frame.id" :title="frame.name" :style="{ background: frame.color, color: frame.textColor }" :class="{ chosen: session.frameId === frame.id }" @click="session.setFrame(frame.id)"><Check v-if="session.frameId === frame.id" :size="18" /></button></div>
    </div>
    </div>
    <div class="page-actions">
      <button class="button button-secondary" @click="router.push('/')">처음으로</button>
      <button class="button button-primary" :disabled="access.busy.value" @click="next"><LoaderCircle v-if="access.busy.value" class="spin" :size="20" /><Camera v-else :size="20" /> 이 프레임으로 촬영하기</button>
    </div>
  </section>
</template>
