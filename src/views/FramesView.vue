<script setup lang="ts">
import { computed } from 'vue'
import { Check, Camera, ChevronLeft, Sparkles } from 'lucide-vue-next'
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
  { id: 'classic', category: 'classic', name: '클래식', label: 'THE ORIGINAL', description: '가장 우리다운, 심플한 네 컷', tag: `${classicFrames.length} COLORS`, frame: selectedFrame.value.category === 'classic' ? selectedFrame.value : getFrame('classic-blue') },
  ...FRAMES.filter(frame => frame.category !== 'classic').map(frame => ({ id: frame.id, category: frame.category, name: frame.name, label: frame.englishName, description: frame.description, tag: ({ computer: 'YCC PICK', christmas: 'SEASONAL', chaos: 'JUST FUN' } as Record<string, string>)[frame.category] || 'NEW FRAME', frame })),
])
function next() { if (session.consent) void router.push('/camera'); else void access.open('/camera') }
</script>

<template>
  <section class="step-page frame-page"><StepHeading eyebrow="CHOOSE YOUR MOOD" title="오늘의 우리에게 어울리는 프레임은?" description="마음에 드는 프레임을 골라주세요. 사진을 찍은 후에도 바꿀 수 있어요." />
    <div class="frame-grid"><button v-for="card in cards" :key="card.id" class="frame-card" :class="{ selected: card.category === 'classic' ? selectedFrame.category === 'classic' : selectedFrame.id === card.id }" :aria-pressed="card.category === 'classic' ? selectedFrame.category === 'classic' : selectedFrame.id === card.id" @click="session.setFrame(card.frame.id)"><div class="frame-card-art" :class="`art-${card.category}`"><span class="frame-tag">{{ card.tag }}</span><span class="frame-check"><Check :size="17" /></span><FramePreview :frame="card.frame" /></div><div class="frame-card-copy"><small>{{ card.label }}</small><h2>{{ card.name }}<Sparkles v-if="card.category === 'chaos'" :size="17" /></h2><p>{{ card.description }}</p></div></button></div>
    <div class="frame-bottom"><div class="color-selector"><span>클래식 컬러</span><div class="color-swatches"><button v-for="frame in classicFrames" :key="frame.id" :aria-label="`${frame.name} 선택`" :aria-pressed="session.frameId === frame.id" :title="frame.name" :style="{ background: frame.color, color: frame.textColor }" :class="{ chosen: session.frameId === frame.id }" @click="session.setFrame(frame.id)"><Check v-if="session.frameId === frame.id" :size="18" /></button></div><span class="color-name">{{ selectedFrame.category === 'classic' ? selectedFrame.name : '검정 · 회색 · 흰색 · 파랑 · 핑크' }}</span></div><span class="print-note">2×2 LAYOUT <span>·</span> 4×6 INCH <span>·</span> 300 DPI</span></div>
    <div class="page-actions"><button class="button button-secondary" @click="router.push('/')"><ChevronLeft :size="18" /> 처음으로</button><span class="selected-caption"><Check :size="16" /> {{ selectedFrame.name }} 선택 완료</span><button class="button button-primary" @click="next"><Camera :size="20" /> 이 프레임으로 촬영하기</button></div>
  </section>
</template>
