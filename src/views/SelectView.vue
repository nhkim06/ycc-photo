<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { ArrowDown, ArrowUp, Check, RefreshCw, Sparkles, X } from 'lucide-vue-next'
import StepHeading from '../components/StepHeading.vue'
import FramePreview from '../components/FramePreview.vue'
import { useSessionStore } from '../stores/session'
import { getFrame } from '../configs/frames'

const router = useRouter()
const session = useSessionStore()
const frame = computed(() => getFrame(session.frameId))
const positions = ['왼쪽 위', '오른쪽 위', '왼쪽 아래', '오른쪽 아래']

function reshoot() {
  session.setPhotos([])
  void router.push('/camera')
}

function next() {
  if (session.selectionComplete) void router.push('/preview')
}
</script>

<template>
  <main class="step-page selection-page">
    <StepHeading eyebrow="STEP 03 / PICK YOUR FAVORITES" title="버릴 컷 없이 귀엽지만, 네 컷만!" description="마음에 드는 사진을 골라 주세요. 고른 순서대로 프레임에 담겨요." />
    <div class="selection-layout">
      <section class="selection-main" aria-label="촬영한 사진에서 네 장 선택">
        <div class="selection-toolbar"><p class="eyebrow">YOUR LITTLE MOMENTS</p><span class="selection-count" aria-live="polite"><strong>{{ session.selectedIndices.length }}</strong> / 4 선택</span></div>
        <div class="photo-grid">
          <button v-for="(photo, index) in session.photos" :key="index" class="photo-choice" :class="{ selected: session.selectedIndices.includes(index), unavailable: session.selectionComplete && !session.selectedIndices.includes(index) }" :aria-pressed="session.selectedIndices.includes(index)" :aria-label="`사진 ${index + 1}${session.selectedIndices.includes(index) ? `, 선택 순서 ${session.selectedIndices.indexOf(index) + 1}, 선택 취소` : ', 선택'}`" :disabled="session.selectionComplete && !session.selectedIndices.includes(index)" @click="session.togglePhoto(index)">
            <img :src="photo" :alt="`촬영한 사진 ${index + 1}`" />
            <span class="photo-number">{{ String(index + 1).padStart(2, '0') }}</span>
            <span v-if="session.selectedIndices.includes(index)" class="selection-order">{{ session.selectedIndices.indexOf(index) + 1 }}</span>
            <span v-else class="photo-choice-circle" aria-hidden="true"></span>
            <span v-if="session.selectedIndices.includes(index)" class="photo-selected-label"><Check :size="14" />선택됨</span>
          </button>
        </div>
        <div class="page-actions"><button class="button button-secondary" @click="reshoot"><RefreshCw :size="17" />다시 촬영하기</button><p class="muted">선택한 사진을 다시 누르면 선택이 취소돼요.</p></div>
      </section>

      <aside class="selection-sidebar">
        <span class="eyebrow">YOUR FOUR CUTS</span>
        <div class="selection-frame"><FramePreview :frame="frame" :photos="session.selectedPhotos" :sample="false" /></div>
        <div class="selected-photo-list" aria-label="선택한 사진의 배치 순서">
          <div v-for="(photoIndex, position) in session.selectedIndices" :key="photoIndex" class="selected-photo-row">
            <span class="selected-row-number">{{ position + 1 }}</span><img :src="session.photos[photoIndex]" :alt="`선택한 사진 ${photoIndex + 1}`" /><span>{{ positions[position] }}</span>
            <button class="icon-button" :disabled="position === 0" :aria-label="`사진 ${photoIndex + 1} 앞 순서로 이동`" @click="session.movePhoto(position, -1)"><ArrowUp :size="15" /></button>
            <button class="icon-button" :disabled="position === session.selectedIndices.length - 1" :aria-label="`사진 ${photoIndex + 1} 뒤 순서로 이동`" @click="session.movePhoto(position, 1)"><ArrowDown :size="15" /></button>
            <button class="icon-button" :aria-label="`사진 ${photoIndex + 1} 선택 취소`" @click="session.togglePhoto(photoIndex)"><X :size="15" /></button>
          </div>
        </div>
        <p v-if="!session.selectionComplete" class="selection-hint muted">{{ 4 - session.selectedIndices.length }}장을 더 고르면 다음으로 갈 수 있어요.</p>
        <p v-else class="selection-ready"><Check :size="17" />우리의 네 컷, 준비 완료!</p>
        <button class="button button-primary" :disabled="!session.selectionComplete" @click="next"><Sparkles :size="18" />네 컷 꾸미기</button>
      </aside>
    </div>
  </main>
</template>
